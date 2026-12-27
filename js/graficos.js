// Gráficos simples em HTML (sem SVG: assim o olhinho consegue esconder os valores).
// Cores conferidas para contraste e daltonismo: --g1 e --g2 em css/app.css.
import { moeda } from './calc.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const VAZIO = '<div class="sub">Nada neste período.</div>';
const dinheiro = t => `<span class="dinheiro">${t}</span>`;
// Atributos de quem mostra a dica ao tocar, passar o mouse ou focar
const dica = (valor, nome) => `data-valor="${esc(valor)}" data-nome="${esc(nome)}" aria-label="${esc(`${nome}: ${valor}`)}"`;

const tabela = linhas => `<details class="g-tabela"><summary>Ver em tabela</summary><table>${linhas.map(l =>
  `<tr><th scope="row">${esc(l.nome)}</th>${l.extra ? `<td>${esc(l.extra)}</td>` : ''}<td>${moeda(l.valor)}</td></tr>`).join('')}</table></details>`;

// Topo "redondo" do eixo: 1, 2, 2,5 ou 5 × potência de 10
function topo(max) {
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= max);
}
const curto = v => v >= 10000 ? `R$ ${(v / 1000).toLocaleString('pt-BR')} mil` : `R$ ${v.toLocaleString('pt-BR')}`;

/** Colunas no tempo. itens: [{ rotulo, nome, valor, destaque }] */
export function colunas(itens) {
  const max = Math.max(...itens.map(x => x.valor));
  if (!(max > 0)) return VAZIO;
  const alto = topo(max);
  return `<div class="g-colunas">
    <div class="g-eixo" aria-hidden="true">${[1, .5, 0].map(f => `<div style="bottom:${f * 100}%">${dinheiro(curto(alto * f))}</div>`).join('')}</div>
    <div class="g-plano">${itens.map(x => `<button type="button" class="g-col ${x.destaque ? 'destaque' : ''}" ${dica(moeda(x.valor), x.nome)}>
      <i style="height:${Math.max(0, x.valor) / alto * 100}%"></i></button>`).join('')}</div>
    <div class="g-rotulos" aria-hidden="true">${itens.map(x => `<span class="${x.destaque ? 'destaque' : ''}">${esc(x.rotulo)}</span>`).join('')}</div>
  </div>${tabela(itens)}`;
}

/** Barras deitadas, já na ordem certa. itens: [{ nome, valor, extra }] */
export function barras(itens) {
  const max = Math.max(0, ...itens.map(x => x.valor));
  if (!max) return VAZIO;
  return `<div class="g-barras">${itens.map(x => `<div class="g-linha" tabindex="0" ${dica(moeda(x.valor), x.nome + (x.extra ? ` · ${x.extra}` : ''))}>
    <span class="g-nome">${esc(x.nome)}</span><b>${moeda(x.valor)}</b><div class="g-trilho"><i style="width:${Math.max(0, x.valor) / max * 100}%"></i></div></div>`).join('')}</div>`;
}

/** Um total dividido em duas partes. itens: [{ nome, valor }] */
export function partes(itens) {
  const total = itens.reduce((s, x) => s + Math.max(0, x.valor), 0);
  if (!total) return VAZIO;
  const pct = x => Math.round(Math.max(0, x.valor) / total * 100);
  return `<div class="g-partes">${itens.map((x, i) => x.valor > 0 ? `<div class="p${i + 1}" tabindex="0" style="flex-grow:${x.valor}" ${dica(moeda(x.valor), `${x.nome} · ${pct(x)}%`)}></div>` : '').join('')}</div>
    <div class="g-legenda">${itens.map((x, i) => `<div><i class="p${i + 1}"></i>${esc(x.nome)} <b>${moeda(x.valor)}</b> <span class="sub">${pct(x)}%</span></div>`).join('')}</div>`;
}

// Uma dica só para todos os gráficos
export function ligarDicas() {
  const d = document.createElement('div');
  d.id = 'dica'; d.hidden = true;
  d.innerHTML = '<b class="dinheiro"></b><span></span>';
  document.body.appendChild(d);
  let dono = null;
  const mostrar = el => {
    if (el === dono) return;
    dono = el; d.hidden = !el;
    if (!el) return;
    d.firstChild.textContent = el.dataset.valor; d.lastChild.textContent = el.dataset.nome;
    const r = (el.querySelector('i') || el).getBoundingClientRect(), l = d.offsetWidth, a = d.offsetHeight;
    d.style.left = Math.max(8, Math.min(innerWidth - l - 8, r.left + r.width / 2 - l / 2)) + 'px';
    d.style.top = (r.top - a - 8 > 60 ? r.top - a - 8 : r.bottom + 8) + 'px';
  };
  const alvo = e => e.target.closest?.('[data-valor]') || null;
  document.addEventListener('pointerover', e => mostrar(alvo(e)));
  document.addEventListener('focusin', e => mostrar(alvo(e)));
  document.addEventListener('click', e => mostrar(alvo(e)));
  document.addEventListener('focusout', () => mostrar(null));
  window.addEventListener('scroll', () => mostrar(null), { passive: true });
  window.addEventListener('hashchange', () => mostrar(null));
}
