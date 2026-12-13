// Campo de busca com lista (substitui <select> longo): digite para filtrar,
// setas ↑ ↓ para navegar, Enter para escolher, Esc para cancelar.

const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * @param {HTMLElement} raiz  elemento onde o campo é criado
 * @param {object} o
 *   opcoes: [{ id, titulo, sub, direita, busca, codigo }]
 *   valor: id escolhido; rotulo: texto exibido quando não há id (ex.: serviço avulso)
 *   placeholder, aoEscolher(opcao), extras(texto) -> [{ titulo, sub, acao() }]
 */
export function combobox(raiz, o) {
  raiz.classList.add('combo');
  raiz.innerHTML = `<input type="text" class="combo-in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(o.placeholder || '')}">
    <span class="combo-seta" aria-hidden="true">▾</span>
    <div class="combo-lista" role="listbox" hidden></div>`;
  const inp = raiz.querySelector('input');
  const lista = raiz.querySelector('.combo-lista');
  let atual = o.opcoes.find(x => x.id === o.valor) || null;
  let visiveis = [], ativo = 0, digitou = false;

  const rotulo = () => atual ? atual.titulo : (o.rotulo || '');
  inp.value = rotulo();

  function filtrar(txt) {
    const q = semAcento(txt).trim();
    if (!q) return o.opcoes.slice();
    const termos = q.split(/\s+/);
    const achados = o.opcoes.filter(x => { const b = semAcento(x.busca || x.titulo); return termos.every(t => b.includes(t)); });
    // código exato e começo do nome primeiro
    const peso = x => (String(x.codigo ?? '') === q ? 0 : semAcento(x.titulo).startsWith(q) ? 1 : 2);
    return achados.sort((a, b) => peso(a) - peso(b));
  }

  function abrir() {
    const txt = digitou ? inp.value : '';
    visiveis = filtrar(txt).slice(0, 60);
    const extras = o.extras ? o.extras(digitou ? inp.value.trim() : '', visiveis.length) : [];
    visiveis = visiveis.concat(extras.map(e => ({ ...e, extra: true })));
    ativo = Math.max(0, visiveis.findIndex(x => !digitou && atual && x.id === atual.id));
    if (digitou && txt.trim()) ativo = 0;
    lista.innerHTML = visiveis.length ? visiveis.map((x, i) => `
      <div class="combo-op ${x.extra ? 'extra' : ''} ${i === ativo ? 'ativo' : ''} ${atual && x.id === atual.id ? 'escolhido' : ''}" data-i="${i}" role="option">
        <div class="combo-txt"><div class="combo-tit">${esc(x.titulo)}</div>${x.sub ? `<div class="combo-sub">${esc(x.sub)}</div>` : ''}</div>
        ${x.direita ? `<div class="combo-dir">${esc(x.direita)}</div>` : ''}
      </div>`).join('') : '<div class="combo-vazio">Nada encontrado</div>';
    lista.hidden = false;
    raiz.classList.add('aberto');
    lista.querySelector('.ativo')?.scrollIntoView({ block: 'nearest' });
  }
  function fechar(restaurar = true) {
    lista.hidden = true;
    raiz.classList.remove('aberto');
    if (restaurar) inp.value = rotulo();
    digitou = false;
  }
  function escolher(i) {
    const x = visiveis[i];
    if (!x) return;
    if (x.extra) { fechar(); x.acao(); return; }
    atual = x;
    fechar();
    o.aoEscolher(x);
  }
  function mover(d) {
    if (!visiveis.length) return;
    ativo = (ativo + d + visiveis.length) % visiveis.length;
    lista.querySelectorAll('.combo-op').forEach((el, i) => el.classList.toggle('ativo', i === ativo));
    lista.querySelector('.ativo')?.scrollIntoView({ block: 'nearest' });
  }

  inp.addEventListener('focus', () => {
    inp.select();
    // No celular, sobe a tela para a lista não ficar escondida atrás do teclado
    if (matchMedia('(pointer: coarse)').matches) {
      setTimeout(() => { const t = inp.getBoundingClientRect().top; if (t > 140) window.scrollBy({ top: t - 80, behavior: 'smooth' }); }, 250);
    }
    abrir();
  });
  inp.addEventListener('input', () => { digitou = true; abrir(); });
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); lista.hidden ? abrir() : mover(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); mover(-1); }
    else if (e.key === 'Enter') { if (!lista.hidden) { e.preventDefault(); escolher(ativo); } }
    else if (e.key === 'Escape') { fechar(); inp.blur(); }
    else if (e.key === 'Tab' && digitou && !lista.hidden && visiveis[ativo] && !visiveis[ativo].extra) escolher(ativo);
  });
  inp.addEventListener('blur', () => setTimeout(() => { if (!raiz.contains(document.activeElement)) fechar(); }, 150));
  lista.addEventListener('pointerdown', e => e.preventDefault()); // mantém o foco no campo
  lista.addEventListener('click', e => { const op = e.target.closest('.combo-op'); if (op) escolher(Number(op.dataset.i)); });
  raiz.querySelector('.combo-seta').addEventListener('click', () => inp.focus());

  return {
    definir(id) { atual = o.opcoes.find(x => x.id === id) || null; inp.value = rotulo(); },
    focar() { inp.focus(); },
  };
}
