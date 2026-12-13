// "Olhinho": esconde os valores em R$ da tela (para mostrar o app a alguém).
// Os valores continuam normais no PDF; é só a tela que fica borrada.

const CHAVE = 'os-ocultar-valores';
const DINHEIRO = /-?R\$\s?-?[\d.]+,\d{2}/g;
const OLHO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const OLHO_FECHADO = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

// Envolve cada "R$ 1.234,56" que aparece na tela num <span class="dinheiro">
function marcar(raiz) {
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, {
    acceptNode: n => (n.parentElement?.closest('.dinheiro, script, style, textarea, option') || !n.nodeValue.includes('R$'))
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const nos = [];
  while (w.nextNode()) nos.push(w.currentNode);
  for (const n of nos) {
    const txt = n.nodeValue;
    DINHEIRO.lastIndex = 0;
    if (!DINHEIRO.test(txt)) continue;
    const frag = document.createDocumentFragment();
    let i = 0;
    txt.replace(DINHEIRO, (m, pos) => {
      if (pos > i) frag.append(txt.slice(i, pos));
      const s = document.createElement('span'); s.className = 'dinheiro'; s.textContent = m;
      frag.append(s); i = pos + m.length;
    });
    if (i < txt.length) frag.append(txt.slice(i));
    n.replaceWith(frag);
  }
}

export function iniciarPrivacidade(botao) {
  const aplicar = oculto => {
    document.body.classList.toggle('ocultar-valores', oculto);
    botao.innerHTML = oculto ? OLHO_FECHADO : OLHO;
    botao.title = oculto ? 'Mostrar valores' : 'Esconder valores';
    botao.setAttribute('aria-label', botao.title);
    botao.setAttribute('aria-pressed', String(oculto));
  };
  aplicar(localStorage.getItem(CHAVE) === '1');
  botao.onclick = () => {
    const oculto = !document.body.classList.contains('ocultar-valores');
    localStorage.setItem(CHAVE, oculto ? '1' : '0');
    aplicar(oculto);
  };
  // Marca os valores sempre que a tela muda
  let agendado = false;
  const obs = new MutationObserver(() => {
    if (agendado) return;
    agendado = true;
    queueMicrotask(() => { agendado = false; obs.disconnect(); marcar(document.body); obs.observe(document.body, OPC); });
  });
  const OPC = { childList: true, subtree: true, characterData: true };
  marcar(document.body);
  obs.observe(document.body, OPC);
}
