import * as S from './store.js';
import { calcItem, totaisOS, contasResumo, fechamentoMes, devedores, mesMais, mensagemCobranca, MODELO_COBRANCA, linkWhatsApp, historico, itemVazio, camposDoServico, semAcento, moeda, decimal, valorCampo, dataBR, hojeISO, numeroOS, nomeCliente, num } from './calc.js';
import { gerarPDF, nomeArquivo, compartilharOuBaixar, abrirPDF } from './pdf.js';
import * as C from './consulta.js';
import { combobox } from './combo.js';
import * as IA from './ia.js';
import { colunas, barras, partes, ligarDicas } from './graficos.js';
import { iniciarPrivacidade } from './privacidade.js';
import { nativo, compartilharArquivo, textoBase64, procurarAtualizacao, instalarAtualizacao, infoApp, ajustarBarras, abrirEmissor, infoBiometria, definirBiometria, compartilharTexto, lerCopiado } from './nativo.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');
iniciarPrivacidade($('#btn-olho'));
ligarDicas();

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, ms);
}
function titulo(txt, voltar) {
  $('#titulo').textContent = txt;
  document.title = txt + ' — OS';
  const b = $('#btn-voltar');
  b.hidden = !voltar;
  b.onclick = () => { location.hash = voltar; };
}
function abaAtiva(tab) {
  $$('.bottomnav a').forEach(a => a.classList.toggle('ativo', a.dataset.tab === tab));
}
function fab(href) {
  return `<a class="btn fab" href="${href}" aria-label="Novo">+</a>`;
}
const porNome = (a, b) => (a || '').localeCompare(b || '', 'pt-BR', { sensitivity: 'base' });

// ---------- Alterações não salvas ----------
let formAlterado = false;
let hashAtual = location.hash;
window.addEventListener('beforeunload', e => { if (formAlterado) { e.preventDefault(); e.returnValue = ''; } });

// ---------- Rotas ----------
const rotas = [
  [/^#\/ordens$/, telaOrdens],
  [/^#\/ordem\/(.+)$/, telaOrdem],
  [/^#\/clientes$/, telaClientes],
  [/^#\/cliente\/(.+)$/, telaCliente],
  [/^#\/servicos$/, telaServicos],
  [/^#\/servico\/(.+)$/, telaServico],
  [/^#\/resumo$/, telaResumo],
  [/^#\/ia$/, telaIA],
  [/^#\/fechamento$/, telaFechamento],
  [/^#\/cobrar$/, telaCobrancas],
  [/^#\/cobrar\/(.+)$/, telaCobrar],
  [/^#\/ajustes$/, telaAjustes],
];
function rotear() {
  if (!iniciado) return;
  if (formAlterado && location.hash !== hashAtual) {
    if (!confirm('Há alterações não salvas. Sair mesmo assim?')) {
      history.replaceState(null, '', hashAtual);
      return;
    }
  }
  formAlterado = false;
  hashAtual = location.hash;
  for (const [re, fn] of rotas) {
    const m = location.hash.match(re);
    if (m) { window.scrollTo(0, 0); fn(...m.slice(1).map(decodeURIComponent)); return; }
  }
  location.replace('#/ordens');
}
window.addEventListener('hashchange', rotear);

// Re-renderiza listas quando chegam dados da sincronização (não mexe em formulários abertos)
S.aoMudar(dadosMudaram => {
  atualizarIndicador();
  if (!iniciado || semAcesso || !dadosMudaram || formAlterado || ativandoIA) return;
  if (['busca', 'ia-chave'].includes(document.activeElement?.id)) return; // não atrapalha quem está digitando
  if (/^#\/(ordens|clientes|servicos|resumo|fechamento|cobrar|ajustes)$/.test(location.hash)) rotearSemConfirmar();
});
function rotearSemConfirmar() {
  for (const [re, fn] of rotas) {
    const m = location.hash.match(re);
    if (m) { fn(...m.slice(1).map(decodeURIComponent)); return; }
  }
}

// ================= ORDENS =================
const PREF = 'os-preferencias';
const pref = Object.assign({ ordem: 'data-desc', cliente: '', ordemClientes: 'nome', periodo: 'tudo', de: '', ate: '' }, JSON.parse(localStorage.getItem(PREF) || '{}'));
const salvarPref = () => localStorage.setItem(PREF, JSON.stringify(pref));

// Período: devolve [inicio, fim] em AAAA-MM-DD (fim inclusive), ou null para "todo o período"
const PERIODOS = {
  tudo: 'Todo o período', mes: 'Este mês', 'mes-passado': 'Mês passado', '3meses': 'Últimos 3 meses',
  ano: 'Este ano', 'ano-passado': 'Ano passado', perso: 'Escolher datas',
};
function intervalo(p) {
  const h = hojeISO(), a = Number(h.slice(0, 4)), m = Number(h.slice(5, 7));
  const ym = (ano, mes) => { while (mes < 1) { mes += 12; ano--; } return `${ano}-${String(mes).padStart(2, '0')}`; };
  const fimMes = (ano, mes) => { const d = new Date(ano, mes, 0).getDate(); return `${ym(ano, mes)}-${d}`; };
  switch (p) {
    case 'mes': return [`${ym(a, m)}-01`, fimMes(a, m)];
    case 'mes-passado': { const [aa, mm] = ym(a, m - 1).split('-').map(Number); return [`${ym(aa, mm)}-01`, fimMes(aa, mm)]; }
    case '3meses': return [`${ym(a, m - 2)}-01`, fimMes(a, m)];
    case 'ano': return [`${a}-01-01`, `${a}-12-31`];
    case 'ano-passado': return [`${a - 1}-01-01`, `${a - 1}-12-31`];
    case 'perso': return (pref.de || pref.ate) ? [pref.de || '0000-01-01', pref.ate || '9999-12-31'] : null;
    default: return null;
  }
}
let filtroOrdens = { busca: '', status: 'todas', nota: '' };
const telaLarga = matchMedia('(min-width: 900px)');
telaLarga.addEventListener('change', () => { if (!formAlterado && /^#\/(ordens|clientes)$/.test(location.hash)) rotearSemConfirmar(); });

const ORDENS_SORT = {
  'data-desc': ['Mais recentes', (a, b) => (b.data || '').localeCompare(a.data || '') || b.numero - a.numero],
  'data-asc': ['Mais antigas', (a, b) => (a.data || '').localeCompare(b.data || '') || a.numero - b.numero],
  'num-desc': ['Número (maior primeiro)', (a, b) => (Number(b.numero) || 0) - (Number(a.numero) || 0)],
  'num-asc': ['Número (menor primeiro)', (a, b) => (Number(a.numero) || 0) - (Number(b.numero) || 0)],
  'cliente': ['Cliente (A–Z)', (a, b) => porNome(nomeCurto(a), nomeCurto(b)) || (b.data || '').localeCompare(a.data || '')],
  'valor-desc': ['Maior valor', (a, b) => totaisOS(b).total - totaisOS(a).total],
};
// Ao clicar no cabeçalho da tabela (computador)
const COLUNA_SORT = { num: ['num-desc', 'num-asc'], data: ['data-desc', 'data-asc'], cliente: ['cliente', 'cliente'], valor: ['valor-desc', 'valor-desc'] };
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const nomeMes = ym => ym ? `${MESES[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}` : 'Sem data';

function nomeCurto(o) {
  const c = S.obter('clientes', o.clienteId);
  return c ? (c.nomeFantasia || c.razaoSocial) : (o.clienteNome || 'Sem cliente');
}
const tagNF = o => o.notaFiscal ? `<span class="tag-nf" title="Nota fiscal emitida${o.dataNF ? ' em ' + dataBR(o.dataNF) : ''}">NF${o.numeroNF ? ' ' + esc(o.numeroNF) : ''}</span>` : '';
function statusOS(o) {
  if (historico(o)) return ['Histórico', 'st-orcamento', 'historico'];
  return o.pago ? ['Paga', 'st-pronto', 'paga'] : ['A receber', 'st-andamento', 'receber'];
}
function resumoServicos(o) {
  const nomes = [...new Set((o.itens || []).map(i => i.servicoNome).filter(n => n && n !== 'Desconto'))];
  return nomes.join(', ');
}

function telaOrdens() {
  titulo('Ordens de Serviço'); abaAtiva('ordens');
  const clientes = S.listar('clientes').sort((a, b) => porNome(a.nomeFantasia || a.razaoSocial, b.nomeFantasia || b.razaoSocial));
  if (pref.cliente && !clientes.some(c => c.id === pref.cliente)) pref.cliente = '';
  if (!PERIODOS[pref.periodo]) pref.periodo = 'tudo';
  app.innerHTML = `
    <div class="barra"><input type="search" id="busca" placeholder="Buscar por número, cliente ou serviço" value="${esc(filtroOrdens.busca)}"></div>
    <div class="filtros">
      <label class="sel"><span>Ordenar</span><select id="ordem">
        ${Object.entries(ORDENS_SORT).map(([k, [t]]) => `<option value="${k}" ${pref.ordem === k ? 'selected' : ''}>${t}</option>`).join('')}
      </select></label>
      <label class="sel"><span>Período</span><select id="f-per">
        ${Object.entries(PERIODOS).map(([k, t]) => `<option value="${k}" ${pref.periodo === k ? 'selected' : ''}>${t}</option>`).join('')}
      </select></label>
      <label class="sel"><span>Cliente</span><select id="f-cli">
        <option value="">Todos os clientes</option>
        ${clientes.map(c => `<option value="${c.id}" ${pref.cliente === c.id ? 'selected' : ''}>${esc(c.nomeFantasia || c.razaoSocial)}</option>`).join('')}
      </select></label>
    </div>
    <div class="filtros datas" id="datas" ${pref.periodo === 'perso' ? '' : 'hidden'}>
      <label class="sel"><span>De</span><input type="date" id="f-de" value="${esc(pref.de)}"></label>
      <label class="sel"><span>Até</span><input type="date" id="f-ate" value="${esc(pref.ate)}"></label>
    </div>
    <div class="chips">
      ${[['todas', 'Todas'], ['receber', 'A receber'], ['pagas', 'Pagas']].map(([k, t]) =>
        `<button class="chip ${filtroOrdens.status === k ? 'ativo' : ''}" data-st="${k}">${t}</button>`).join('')}
      <span class="chip-sep"></span>
      ${[['com', 'Com nota'], ['sem', 'Sem nota']].map(([k, t]) =>
        `<button class="chip ${filtroOrdens.nota === k ? 'ativo' : ''}" data-nf="${k}">${t}</button>`).join('')}
    </div>
    ${avisoAtualizacao()}
    ${semDados() ? boasVindas() : ''}
    <div class="contagem" id="contagem"></div>
    <div id="lista"></div>
    ${fab('#/ordem/nova')}`;
  ligarBoasVindas();
  ligarAtualizacao();

  const desenhar = () => {
    const b = semAcento(filtroOrdens.busca);
    const per = intervalo(pref.periodo);
    const ordens = S.listar('ordens')
      .filter(o => filtroOrdens.status === 'todas' || (filtroOrdens.status === 'pagas' ? o.pago : !o.pago && !historico(o)))
      .filter(o => !filtroOrdens.nota || (filtroOrdens.nota === 'com') === !!o.notaFiscal)
      .filter(o => !pref.cliente || o.clienteId === pref.cliente)
      .filter(o => !per || ((o.data || '') >= per[0] && (o.data || '') <= per[1]))
      .filter(o => {
        if (!b) return true;
        const c = S.obter('clientes', o.clienteId);
        const texto = [numeroOS(o.numero), o.numero, nomeCliente(c), o.numeroNF ? 'nf ' + o.numeroNF : '', ...(o.itens || []).flatMap(i => [i.servicoNome, i.complemento])].join(' ');
        return semAcento(texto).includes(b);
      })
      .sort(ORDENS_SORT[pref.ordem]?.[1] || ORDENS_SORT['data-desc'][1]);

    const soma = l => l.reduce((s, o) => s + totaisOS(o).total, 0);
    const filtrando = per || pref.cliente || filtroOrdens.status !== 'todas' || filtroOrdens.nota || b;
    $('#contagem').innerHTML = ordens.length || filtrando
      ? `<b>${ordens.length}</b> ${ordens.length === 1 ? 'ordem' : 'ordens'} · <b>${moeda(soma(ordens))}</b>`
        + (per ? ` <span class="per">${per[0] === '0000-01-01' ? 'até' : dataBR(per[0]) + ' a'} ${per[1] === '9999-12-31' ? 'hoje' : dataBR(per[1])}</span>` : '')
        + (filtrando ? ' <button class="limpar" id="limpar">Limpar filtros</button>' : '') : '';
    const lp = $('#limpar');
    if (lp) lp.onclick = () => {
      Object.assign(pref, { periodo: 'tudo', cliente: '', de: '', ate: '' }); salvarPref();
      filtroOrdens = { busca: '', status: 'todas', nota: '' }; telaOrdens();
    };
    if (!ordens.length) {
      $('#lista').innerHTML = `<div class="vazio">Nenhuma ordem de serviço${filtrando ? ' encontrada com esses filtros' : ''}.<br>Toque em <b>+</b> para criar.</div>`;
      return;
    }
    // Agrupa por mês quando ordenado por data
    const porData = pref.ordem.startsWith('data');
    const grupos = [];
    for (const o of ordens) {
      const chave = porData ? (o.data || '').slice(0, 7) : '';
      if (!grupos.length || grupos[grupos.length - 1].chave !== chave) grupos.push({ chave, itens: [] });
      grupos[grupos.length - 1].itens.push(o);
    }
    const cab = g => porData ? `<div class="grupo"><span>${nomeMes(g.chave)}</span><span>${g.itens.length} OS · ${moeda(soma(g.itens))}</span></div>` : '';

    if (telaLarga.matches) {
      const seta = col => COLUNA_SORT[col].includes(pref.ordem) ? (pref.ordem.endsWith('asc') ? ' ▲' : ' ▼') : '';
      $('#lista').innerHTML = `<div class="tabela">
        <div class="tr th">
          <button data-col="num">Nº${seta('num')}</button><button data-col="data">Data${seta('data')}</button>
          <button data-col="cliente">Cliente${seta('cliente')}</button><span>Serviços</span>
          <button data-col="valor" class="dir">Valor${seta('valor')}</button><span>Situação</span>
        </div>
        ${grupos.map(g => cab(g) + g.itens.map(o => {
          const [st, cls, k] = statusOS(o);
          return `<a class="tr st-${k}" href="#/ordem/${o.id}">
            <span class="num">${numeroOS(o.numero)}</span><span>${dataBR(o.data)}</span>
            <span class="cli">${esc(nomeCurto(o))}</span><span class="serv">${esc(resumoServicos(o))}</span>
            <span class="dir valor">${historico(o) ? '—' : moeda(totaisOS(o).total)}</span>
            <span class="sits"><span class="status ${cls}">${st}</span>${tagNF(o)}</span></a>`;
        }).join('')).join('')}
      </div>`;
      $$('.th button').forEach(bt => bt.onclick = () => {
        const [primeira, segunda] = COLUNA_SORT[bt.dataset.col];
        pref.ordem = pref.ordem === primeira ? segunda : primeira;
        $('#ordem').value = pref.ordem; salvarPref(); desenhar();
      });
    } else {
      $('#lista').innerHTML = grupos.map(g => cab(g) + '<div class="lista">' + g.itens.map(o => {
        const [st, cls, k] = statusOS(o);
        const n = (o.itens || []).filter(i => i.servicoNome !== 'Desconto').length;
        return `<a class="card os st-${k}" href="#/ordem/${o.id}">
          <div class="linha"><b class="cli">${esc(nomeCurto(o))}</b><b class="valor">${historico(o) ? '' : moeda(totaisOS(o).total)}</b></div>
          <div class="linha meta"><span><span class="num">OS ${numeroOS(o.numero)}</span> · ${dataBR(o.data)}${n ? ` · ${n} ${n === 1 ? 'serviço' : 'serviços'}` : ''}</span>
            <span class="sits">${tagNF(o)}<span class="status ${cls}">${st}</span></span></div>
          ${resumoServicos(o) ? `<div class="serv">${esc(resumoServicos(o))}</div>` : ''}
        </a>`;
      }).join('') + '</div>').join('');
    }
  };
  $('#busca').oninput = e => { filtroOrdens.busca = e.target.value; desenhar(); };
  $('#ordem').onchange = e => { pref.ordem = e.target.value; salvarPref(); desenhar(); };
  $('#f-cli').onchange = e => { pref.cliente = e.target.value; salvarPref(); desenhar(); };
  $('#f-per').onchange = e => { pref.periodo = e.target.value; $('#datas').hidden = pref.periodo !== 'perso'; salvarPref(); desenhar(); };
  $('#f-de').onchange = e => { pref.de = e.target.value; salvarPref(); desenhar(); };
  $('#f-ate').onchange = e => { pref.ate = e.target.value; salvarPref(); desenhar(); };
  $$('.chip[data-st]').forEach(ch => ch.onclick = () => {
    filtroOrdens.status = ch.dataset.st;
    $$('.chip[data-st]').forEach(x => x.classList.toggle('ativo', x === ch));
    desenhar();
  });
  // "Com nota" / "Sem nota": tocar de novo no mesmo desmarca
  $$('.chip[data-nf]').forEach(ch => ch.onclick = () => {
    filtroOrdens.nota = filtroOrdens.nota === ch.dataset.nf ? '' : ch.dataset.nf;
    $$('.chip[data-nf]').forEach(x => x.classList.toggle('ativo', x.dataset.nf === filtroOrdens.nota));
    desenhar();
  });
  desenhar();
}

// ---------- OS por texto ou voz ----------
let textoIA = '';          // o que foi falado/escrito na Nova OS e ainda não virou OS (não se perde se a IA falhar)
let avisosIA = null;       // { id da OS, avisos, dito }: fica fora da OS, porque o Salvar grava o objeto inteiro
let iaOcupada = false;

function caixaIA() {
  if (!IA.temChave()) return `<p class="ajuda ia-dica">✨ Dá para montar a OS falando ou escrevendo. <a href="#/ia">Ativar a IA</a>.</p>`;
  return `<div class="secao ia-caixa" id="ia-caixa">
    <h2>✨ Fale ou escreva a OS</h2>
    <textarea id="ia-texto" rows="2" maxlength="3000" aria-label="Fale ou escreva a OS" placeholder="Ex.: OS para a Malharia Sul, 3 plotagens de 1,90 e 2 horas e meia de modelagem externa">${esc(textoIA)}</textarea>
    <div class="ia-botoes"><button class="btn sec" id="ia-mic" type="button" aria-label="Falar a OS">🎤</button>
      <button class="btn" id="ia-montar" type="button">Montar OS</button></div>
    <div class="ajuda" id="ia-msg" role="status"></div>
  </div>`;
}
function cartaoAvisos(os) {
  if (avisosIA?.id !== os.id) return '';
  const lista = avisosIA.avisos.filter(a => a.tipo !== 'cliente' || !os.clienteId); // o cliente já foi escolhido ou cadastrado
  return `<div class="secao ia-avisos" id="ia-avisos">
    <b>✨ Preenchido pela IA. Confira:</b>
    ${lista.length ? `<ul>${lista.map(a => `<li>${IA.textoHTML(a.txt)}</li>`).join('')}</ul>` : ''}
    <div class="ajuda">Foi dito: “${IA.textoHTML(avisosIA.dito)}”. Nada foi gravado ainda.</div>
  </div>`;
}
// Fala e devolve o texto; os avisos aparecem na tela
async function falar(botao) {
  try { return await IA.ouvir(botao); }
  catch (e) { toast(e.message, 5000); if (e.atualizar) verificarAppAndroid(true); return ''; }
}
function ligarCaixaIA(os, preenchida) {
  const caixa = $('#ia-caixa'); if (!caixa) return;
  const campo = $('#ia-texto'), msg = $('#ia-msg'), mic = $('#ia-mic'), bt = $('#ia-montar');
  const pergunta = 'Já há dados preenchidos nesta OS. Substituir pelo que a IA entender?';
  const dizer = (txt, tipo = '') => { msg.className = 'ajuda ' + tipo; msg.textContent = txt; };
  async function montar() {
    const dito = campo.value.trim();
    if (!dito) { dizer('Fale ou escreva a OS primeiro.', 'aviso'); campo.focus(); return; }
    if (iaOcupada) { dizer('A IA ainda está terminando o pedido anterior. Tente de novo em instantes.', 'aviso'); return; }
    if (preenchida() && !confirm(pergunta)) return;
    const antes = JSON.stringify(os);
    iaOcupada = true; mic.disabled = bt.disabled = campo.readOnly = true;
    dizer('🤖 Entendendo…');
    try {
      const r = await IA.interpretarOS(dito);
      if (!caixa.isConnected) return; // saiu da tela: não abre nada por cima (o texto continua guardado)
      if (JSON.stringify(os) !== antes && !confirm(pergunta)) { dizer('Mantive o que você preencheu.'); return; }
      avisosIA = { id: r.os.id, avisos: r.avisos, dito };
      textoIA = '';
      sessionStorage.setItem('os-rascunho', JSON.stringify(r.os));
      formAlterado = false;
      location.hash = '#/ordem/rascunho';
    } catch (e) { console.warn(e); dizer('Não deu certo: ' + e.message, 'erro'); }
    finally { iaOcupada = false; mic.disabled = bt.disabled = campo.readOnly = false; }
  }
  campo.oninput = () => { textoIA = campo.value; };
  campo.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); montar(); } };
  bt.onclick = montar;
  mic.onclick = async () => {
    const t = await falar(mic);
    if (!t) return;
    textoIA = [textoIA.trim(), t].filter(Boolean).join(' ');
    if (!caixa.isConnected) return;
    campo.value = textoIA;
    montar();
  };
}

function telaOrdem(id) {
  abaAtiva('ordens');
  let os, nova;
  const rascunho = id === 'rascunho' ? JSON.parse(sessionStorage.getItem('os-rascunho') || 'null') : null;
  if (rascunho) {
    // Voltando do cadastro de cliente: retoma a OS que estava sendo preenchida
    os = rascunho;
    nova = !S.db.dados.ordens[os.id];
    sessionStorage.removeItem('os-rascunho');
    hashAtual = nova ? '#/ordem/nova' : `#/ordem/${os.id}`;
    history.replaceState(null, '', hashAtual);
  } else if (id.startsWith('duplicar:')) {
    nova = true;
    const orig = S.obter('ordens', id.slice(9));
    os = { ...structuredClone(orig || {}), id: S.novoId(), numero: S.proximoNumeroOS(), data: hojeISO(), pago: false, dataPagamento: '', notaFiscal: false, numeroNF: '', dataNF: '' };
    delete os.atualizadoEm; delete os.importada; delete os.anotacoes; delete os.criadoEm; delete os.criadoPor; delete os.atualizadoPor;
  } else if (id === 'nova' || id === 'rascunho') {
    nova = true;
    os = { id: S.novoId(), numero: S.proximoNumeroOS(), data: hojeISO(), clienteId: '', itens: [itemVazio()], observacoes: '', pago: false, dataPagamento: '' };
  } else {
    nova = false;
    const o = S.obter('ordens', id);
    if (!o) { app.innerHTML = '<div class="vazio">Ordem de serviço não encontrada.</div>'; titulo('OS', '#/ordens'); return; }
    os = structuredClone(o);
    if (!os.itens?.length) os.itens = [itemVazio()];
  }
  titulo(nova ? 'Nova OS' : `OS ${numeroOS(os.numero)}`, '#/ordens');
  formAlterado = id.startsWith('duplicar:') || !!rascunho;
  const emBranco = formAlterado ? '' : JSON.stringify(os);

  const clientes = S.listar('clientes').sort((a, b) => porNome(a.razaoSocial, b.razaoSocial));
  const servicos = S.listar('servicos').sort((a, b) => (a.codigo || 0) - (b.codigo || 0));

  app.innerHTML = `
  <div class="form">
    ${nova ? cartaoAvisos(os) + caixaIA() : ''}
    <div class="secao">
      <h2>Dados da OS</h2>
      <div class="grade">
        <div class="campo"><label>Número OS</label><input id="f-numero" inputmode="numeric" value="${esc(os.numero)}"></div>
        <div class="campo"><label>Data</label><input id="f-data" type="date" value="${esc(os.data)}"></div>
      </div>
      <div class="campo" style="margin-top:10px"><label>Cliente</label>
        <div style="display:flex;gap:8px">
          <div id="f-cliente" style="flex:1"></div>
          <button class="btn sec peq" id="novo-cliente" type="button" title="Cadastrar novo cliente">+ Novo</button>
        </div>
        ${os.importada && !(o0 => o0.itens?.some(i => i.servicoId || i.complemento))(os) ? `<div class="ajuda">OS importada da planilha antiga (só número, cliente e data). Pode completar os serviços se quiser.</div>` : ''}
      </div>
    </div>

    <div class="secao">
      <h2>Serviços executados</h2>
      <div id="itens"></div>
      <button class="btn sec peq" id="add-item" type="button">+ Adicionar serviço</button>
    </div>

    <div class="secao">
      <div class="campo"><label>Observações (aparece no PDF)</label><textarea id="f-obs">${esc(os.observacoes)}</textarea></div>
      <div class="campo"><label>🔒 Anotações internas (só vocês veem, não vão no PDF)</label><textarea id="f-anot" style="background:#fffbea">${esc(os.anotacoes || '')}</textarea></div>
      <div class="campo"><label>Nota fiscal</label>
        <div class="seg" id="f-nf">
          <button type="button" data-nf="0" class="${os.notaFiscal ? '' : 'ativo'}">Sem nota</button>
          <button type="button" data-nf="1" class="${os.notaFiscal ? 'ativo' : ''}">🧾 Com nota</button>
        </div>
      </div>
      <div class="grade" id="campo-nnf" ${os.notaFiscal ? '' : 'hidden'}>
        <div class="campo"><label>Nº da nota (opcional)</label><input id="f-nnf" inputmode="numeric" value="${esc(os.numeroNF || '')}" placeholder="Ex.: 123"></div>
        <div class="campo"><label>Emitida em</label><input id="f-dnf" type="date" value="${esc(os.dataNF || '')}"></div>
      </div>
      <label style="display:flex;gap:10px;align-items:center;margin-top:6px">
        <input type="checkbox" id="f-pago" style="width:auto" ${os.pago ? 'checked' : ''}> <b>Pagamento recebido</b>
      </label>
      <div class="campo" id="campo-dtpag" style="margin-top:8px" ${os.pago ? '' : 'hidden'}><label>Data do pagamento</label><input type="date" id="f-dtpag" value="${esc(os.dataPagamento || '')}"></div>
    </div>

    <div class="secao totais" id="totais"></div>

    <div class="acoes">
      <button class="btn" id="salvar">Salvar</button>
      <button class="btn sec" id="pdf">📄 Gerar PDF</button>
    </div>
    ${nova ? '' : `<div class="acoes">
      <button class="btn sec" id="duplicar">Duplicar</button>
      <button class="btn perigo" id="excluir">Excluir</button>
    </div>`}
  </div>`;

  const marcar = () => { formAlterado = true; };

  const precoServico = s => num(s.valorMetro) ? `${moeda(s.valorMetro)}/metro`
    : num(s.valorUnit) ? `${moeda(s.valorUnit)}${s.porHora ? '/hora' : ''}` : 'preço livre';
  const opcoesServ = servicos.map(s => ({
    id: s.id, codigo: s.codigo, titulo: `${s.codigo} - ${s.descricao}`, direita: precoServico(s), busca: `${s.codigo} ${s.descricao}`,
  }));
  const ultimaOS = {};
  for (const o of S.listar('ordens')) if ((o.data || '') > (ultimaOS[o.clienteId] || '')) ultimaOS[o.clienteId] = o.data;
  const opcoesCli = clientes.map(c => ({
    id: c.id, codigo: c.codigo,
    titulo: c.nomeFantasia || c.razaoSocial,
    sub: [c.nomeFantasia && semAcento(c.nomeFantasia) !== semAcento(c.razaoSocial) ? c.razaoSocial : '', c.municipio].filter(Boolean).join(' · '),
    direita: ultimaOS[c.id] ? `última OS ${dataBR(ultimaOS[c.id])}` : '',
    busca: [c.codigo, c.razaoSocial, c.nomeFantasia, c.documento, C.soDigitos(c.documento), c.municipio].join(' '),
    ult: ultimaOS[c.id] || '',
  })).sort((a, b) => b.ult.localeCompare(a.ult) || porNome(a.titulo, b.titulo));
  const novoCliente = txt => {
    sessionStorage.setItem('os-rascunho', JSON.stringify(os));
    sessionStorage.setItem('cliente-sugestao', txt || '');
    formAlterado = false;
    location.hash = '#/cliente/novo?volta=rascunho';
  };

  function desenharItens() {
    $('#itens').innerHTML = `<div class="item-cab"><span>#</span><span>Serviço</span><span>Complemento</span><span>Quant.</span><span>Faixa</span><span>Valor metro</span><span>Valor unit.</span><span class="dir">Total</span><span></span></div>` +
    os.itens.map((it, i) => {
      const k = calcItem(it);
      return `<div class="item" data-i="${i}">
        <span class="item-num">${i + 1}</span>
        <div class="i-serv" data-serv></div>
        <button class="rem i-rem" data-rem="${i}" title="Remover este serviço" type="button">✕</button>
        <input data-f="complemento" class="i-comp" aria-label="Complemento" placeholder="Complemento (ex.: CEM009 - larg. 1,90)" value="${esc(it.complemento)}">
        <div class="campo i-q"><label>${it.porHora ? 'Horas' : 'Quant.'}</label><input data-f="quant" inputmode="decimal" placeholder="${it.porHora ? '1:30' : '0'}" value="${esc(decimal(it.quant))}"></div>
        <div class="campo i-f"><label>Faixa</label><input data-f="faixa" inputmode="decimal" value="${esc(decimal(it.faixa))}"></div>
        <div class="campo i-m"><label>R$/metro</label><input data-f="valorMetro" inputmode="decimal" value="${esc(valorCampo(it.valorMetro))}"></div>
        <div class="campo i-u"><label>${it.porHora ? 'R$/hora' : 'R$ unit.'}</label><input data-f="valorUnit" inputmode="decimal" value="${esc(valorCampo(it.valorUnit))}"></div>
        <div class="i-tot"><span class="sub" data-metr>${k.metragem ? decimal(k.metragem) + ' m' : ''}</span><b data-tot>${moeda(k.total)}</b></div>
      </div>`;
    }).join('');

    $$('#itens .item').forEach(el => {
      const i = Number(el.dataset.i);
      const definirServico = (s, nomeAvulso = '') => {
        Object.assign(os.itens[i], camposDoServico(s, nomeAvulso));
        marcar(); desenharItens(); desenharTotais();
        $(`#itens .item[data-i="${i}"] .i-comp`)?.focus(); // próximo passo: complemento
      };
      combobox(el.querySelector('[data-serv]'), {
        opcoes: opcoesServ,
        valor: os.itens[i].servicoId,
        rotulo: os.itens[i].servicoId ? '' : os.itens[i].servicoNome,
        placeholder: 'Buscar serviço (nome ou código)',
        aoEscolher: x => definirServico(servicos.find(s => s.id === x.id)),
        extras: txt => txt && !opcoesServ.some(o => semAcento(o.titulo).includes(semAcento(txt)))
          ? [{ titulo: `Usar "${txt}" como serviço avulso`, sub: 'Sem preço do cadastro — digite o valor', acao: () => definirServico(null, txt) }] : [],
      });
      $$('input[data-f]', el).forEach(inp => {
        inp.oninput = () => {
          const f = inp.dataset.f;
          os.itens[i][f] = f === 'complemento' ? inp.value : (inp.value.trim() === '' ? '' : num(inp.value));
          const k = calcItem(os.itens[i]);
          el.querySelector('[data-tot]').textContent = moeda(k.total);
          el.querySelector('[data-metr]').textContent = k.metragem ? decimal(k.metragem) + ' m' : '';
          marcar(); desenharTotais();
        };
      });
      el.querySelector('[data-rem]').onclick = () => {
        os.itens.splice(i, 1);
        if (!os.itens.length) os.itens.push(itemVazio());
        marcar(); desenharItens(); desenharTotais();
      };
    });
  }
  function desenharTotais() {
    const t = totaisOS(os);
    $('#totais').innerHTML = `
      ${t.metragem ? `<div class="linha"><span>Total metragem</span><span>${decimal(t.metragem)}</span></div>` : ''}
      <div class="linha grande"><span>Total</span><span>${moeda(t.total)}</span></div>`;
  }
  desenharItens(); desenharTotais();
  ligarCaixaIA(os, () => JSON.stringify(os) !== emBranco);

  $('#add-item').onclick = () => {
    os.itens.push(itemVazio()); marcar(); desenharItens(); desenharTotais();
    $(`#itens .item[data-i="${os.itens.length - 1}"] .combo-in`)?.focus();
  };
  $('#f-numero').oninput = e => { os.numero = num(e.target.value) || ''; marcar(); };
  $('#f-data').oninput = e => { os.data = e.target.value; marcar(); };
  combobox($('#f-cliente'), {
    opcoes: opcoesCli,
    valor: os.clienteId,
    placeholder: 'Digite o nome, código ou CNPJ do cliente',
    aoEscolher: x => { os.clienteId = x.id; marcar(); },
    extras: txt => [{
      titulo: txt ? `+ Cadastrar "${txt}"` : '+ Cadastrar novo cliente',
      sub: C.soDigitos(txt).length === 14 ? 'Os dados serão buscados pelo CNPJ' : '',
      acao: () => novoCliente(txt),
    }],
  });
  $('#novo-cliente').onclick = () => novoCliente('');
  $('#f-obs').oninput = e => { os.observacoes = e.target.value; marcar(); };
  $('#f-anot').oninput = e => { os.anotacoes = e.target.value; marcar(); };
  $('#f-pago').onchange = e => {
    os.pago = e.target.checked;
    if (os.pago && !os.dataPagamento) { os.dataPagamento = hojeISO(); $('#f-dtpag').value = os.dataPagamento; }
    $('#campo-dtpag').hidden = !os.pago;
    marcar();
  };
  $('#f-dtpag').oninput = e => { os.dataPagamento = e.target.value; marcar(); };
  $$('#f-nf button').forEach(bt => bt.onclick = () => {
    os.notaFiscal = bt.dataset.nf === '1';
    $$('#f-nf button').forEach(x => x.classList.toggle('ativo', x === bt));
    $('#campo-nnf').hidden = !os.notaFiscal;
    if (!os.notaFiscal) { os.numeroNF = ''; os.dataNF = ''; $('#f-nnf').value = ''; $('#f-dnf').value = ''; }
    else if (!os.dataNF) { os.dataNF = hojeISO(); $('#f-dnf').value = os.dataNF; }
    marcar();
  });
  $('#f-nnf').oninput = e => { os.numeroNF = e.target.value.trim(); marcar(); };
  $('#f-dnf').oninput = e => { os.dataNF = e.target.value; marcar(); };

  function validarESalvar() {
    if (!os.numero) { toast('Informe o número da OS.'); return false; }
    const dup = S.listar('ordens').find(o => o.id !== os.id && Number(o.numero) === Number(os.numero));
    if (dup && !confirm(`Já existe uma OS com o número ${numeroOS(os.numero)}. Salvar assim mesmo?`)) return false;
    const limpo = { ...os, itens: os.itens.filter(it => it.servicoId || it.servicoNome || it.complemento || num(it.quant)) };
    S.gravar('ordens', limpo);
    formAlterado = false;
    if (nova) { hashAtual = `#/ordem/${os.id}`; history.replaceState(null, '', hashAtual); titulo(`OS ${numeroOS(os.numero)}`, '#/ordens'); }
    if (avisosIA?.id === os.id) avisosIA = null;
    $('#ia-caixa')?.remove(); $('#ia-avisos')?.remove(); $('.ia-dica')?.remove(); // já gravada: não é mais uma OS nova
    return true;
  }
  $('#salvar').onclick = () => { if (validarESalvar()) { toast('OS salva ✔'); location.hash = '#/ordens'; } };
  $('#pdf').onclick = async () => {
    if (formAlterado && !validarESalvar()) return;
    if (!os.clienteId) { toast('Escolha o cliente antes de gerar o PDF.'); return; }
    try {
      const cli = S.obter('clientes', os.clienteId);
      const doc = await gerarPDF(os, cli, S.empresa());
      const nome = nomeArquivo(os, cli);
      if (matchMedia('(pointer: coarse)').matches) await compartilharOuBaixar(doc, nome);
      else escolherPDF(doc, nome);
    } catch (e) { console.error(e); toast('Erro ao gerar o PDF: ' + e.message, 5000); }
  };
  if (!nova) {
    $('#duplicar').onclick = () => { location.hash = `#/ordem/duplicar:${os.id}`; };
    $('#excluir').onclick = () => {
      if (!confirm(`Excluir a OS ${numeroOS(os.numero)}?`)) return;
      S.excluir('ordens', os.id); formAlterado = false;
      toast('OS excluída'); location.hash = '#/ordens';
    };
  }
}

function escolherPDF(doc, nome) {
  // No computador: abrir para ver/imprimir, ou baixar.
  const d = document.createElement('div');
  d.className = 'toast';
  d.style.cssText = 'display:flex;gap:8px;align-items:center;bottom:30px';
  d.innerHTML = `<span>PDF pronto</span><button class="btn peq sec" data-a="ver">Abrir</button><button class="btn peq" data-a="baixar">Baixar</button>`;
  document.body.appendChild(d);
  const fechar = () => d.remove();
  d.querySelector('[data-a=ver]').onclick = () => { abrirPDF(doc); fechar(); };
  d.querySelector('[data-a=baixar]').onclick = () => { compartilharOuBaixar(doc, nome); fechar(); };
  setTimeout(fechar, 12000);
}

// ================= CLIENTES =================
let buscaClientes = '';
function telaClientes() {
  titulo('Clientes'); abaAtiva('clientes');
  const ORD = {
    nome: ['Nome (A–Z)', (a, b) => porNome(a.c.nomeFantasia || a.c.razaoSocial, b.c.nomeFantasia || b.c.razaoSocial)],
    codigo: ['Código', (a, b) => (a.c.codigo || 0) - (b.c.codigo || 0)],
    total: ['Maior faturamento', (a, b) => b.total - a.total],
    qtd: ['Mais ordens', (a, b) => b.qtd - a.qtd],
    recente: ['Última OS mais recente', (a, b) => (b.ultima || '').localeCompare(a.ultima || '')],
  };
  if (!ORD[pref.ordemClientes]) pref.ordemClientes = 'nome';
  const todas = S.listar('ordens');
  const anos = [...new Set(todas.map(o => (o.data || '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const anoAtual = hojeISO().slice(0, 4);
  if (!anos.includes(anoAtual)) anos.unshift(anoAtual);
  if (pref.anoClientes === undefined) pref.anoClientes = anoAtual;      // começa mostrando o ano atual
  if (pref.anoClientes && !anos.includes(pref.anoClientes)) pref.anoClientes = anoAtual;
  app.innerHTML = `
    <div class="barra"><input type="search" id="busca" placeholder="Buscar cliente" value="${esc(buscaClientes)}"></div>
    <div class="filtros"><label class="sel"><span>Ordenar</span><select id="ordem">
      ${Object.entries(ORD).map(([k, [t]]) => `<option value="${k}" ${pref.ordemClientes === k ? 'selected' : ''}>${t}</option>`).join('')}
    </select></label>
    <label class="sel"><span>Valores de</span><select id="f-ano">
      ${anos.map(a => `<option value="${a}" ${pref.anoClientes === a ? 'selected' : ''}>${a}</option>`).join('')}
      <option value="" ${pref.anoClientes === '' ? 'selected' : ''}>Todo o período</option>
    </select></label></div>
    <div class="contagem" id="contagem"></div>
    <div class="lista" id="lista"></div>
    ${fab('#/cliente/novo')}`;
  const desenhar = () => {
    // Quantidade e valor: só do ano escolhido. "Última OS": de qualquer época.
    const stats = {};
    for (const o of todas) {
      const st = stats[o.clienteId] ||= { qtd: 0, total: 0, ultima: '' };
      if ((o.data || '') > st.ultima) st.ultima = o.data;
      if (pref.anoClientes && !(o.data || '').startsWith(pref.anoClientes)) continue;
      st.qtd++; st.total += totaisOS(o).total;
    }
    const soma = Object.values(stats).reduce((t, x) => t + x.total, 0);
    const nOS = Object.values(stats).reduce((t, x) => t + x.qtd, 0);
    $('#contagem').innerHTML = `<b>${nOS}</b> OS · <b>${moeda(soma)}</b> <span class="per">${pref.anoClientes ? 'em ' + pref.anoClientes : 'em todo o período'}</span>`;
    const b = semAcento(buscaClientes);
    const lista = S.listar('clientes')
      .filter(c => !b || semAcento([c.codigo, c.razaoSocial, c.nomeFantasia, c.documento, c.municipio, c.telefone].join(' ')).includes(b))
      .map(c => ({ c, ...(stats[c.id] || { qtd: 0, total: 0, ultima: '' }) }))
      .sort(ORD[pref.ordemClientes][1]);
    $('#lista').innerHTML = lista.length ? lista.map(({ c, qtd, total, ultima }) => `
      <a class="card" href="#/cliente/${c.id}">
        <div class="linha"><b class="cli">${esc(c.nomeFantasia || c.razaoSocial)}</b><b class="valor">${qtd ? moeda(total) : ''}</b></div>
        <div class="serv">${esc([c.nomeFantasia && semAcento(c.nomeFantasia) !== semAcento(c.razaoSocial) ? c.razaoSocial : '', c.municipio].filter(Boolean).join(' · ')) || '&nbsp;'}</div>
        <div class="meta">${qtd ? `<b>${qtd}</b> OS${pref.anoClientes ? ' em ' + pref.anoClientes : ''} · última em ${dataBR(ultima)}`
          : ultima ? `Nenhuma OS em ${pref.anoClientes} · última em ${dataBR(ultima)}` : 'Nenhuma OS ainda'}</div>
      </a>`).join('') : '<div class="vazio">Nenhum cliente. Toque em <b>+</b> para cadastrar.</div>';
  };
  $('#busca').oninput = e => { buscaClientes = e.target.value; desenhar(); };
  $('#ordem').onchange = e => { pref.ordemClientes = e.target.value; salvarPref(); desenhar(); };
  $('#f-ano').onchange = e => { pref.anoClientes = e.target.value; salvarPref(); desenhar(); };
  desenhar();
}

const CAMPOS_CLIENTE = [
  ['razaoSocial', 'Razão social / Nome *'], ['nomeFantasia', 'Nome fantasia'],
  ['telefone', 'Telefone', 'tel'], ['email', 'E-mail', 'email'],
  ['cep', 'CEP', 'numeric'], ['endereco', 'Endereço'], ['bairro', 'Bairro'],
  ['municipio', 'Município'], ['estado', 'Estado'],
];

function telaCliente(param) {
  abaAtiva('clientes');
  const [id, qs] = param.split('?');
  const volta = new URLSearchParams(qs || '').get('volta');
  // Veio de uma OS em preenchimento: ao salvar, volta para ela já com o cliente escolhido
  const voltaHash = volta === 'rascunho' ? '#/ordem/rascunho' : null;
  const novo = id === 'novo';
  const c = novo ? { id: S.novoId(), codigo: S.proximoCodigo('clientes'), estado: 'Santa Catarina' } : structuredClone(S.obter('clientes', id) || {});
  if (!novo && !c.id) { app.innerHTML = '<div class="vazio">Cliente não encontrado.</div>'; return; }
  if (novo) {
    const sug = (sessionStorage.getItem('cliente-sugestao') || '').trim();
    sessionStorage.removeItem('cliente-sugestao');
    if ([11, 14].includes(C.soDigitos(sug).length)) c.documento = C.formatarDocumento(sug);
    else if (sug) c.razaoSocial = sug;
  }
  titulo(novo ? 'Novo cliente' : (c.razaoSocial || 'Cliente'), voltaHash || '#/clientes');

  const ordens = novo ? [] : S.listar('ordens').filter(o => o.clienteId === c.id).sort((a, b) => b.numero - a.numero);
  app.innerHTML = `
  <div class="form">
    <div class="secao busca-cnpj">
      <div class="campo"><label>CNPJ ou CPF</label>
        <div style="display:flex;gap:8px">
          <input data-f="documento" id="c-doc" inputmode="numeric" autocomplete="off" placeholder="Digite o CNPJ para preencher sozinho" value="${esc(c.documento)}" style="flex:1">
          <button class="btn sec peq" id="c-buscar" type="button">🔎 Buscar</button>
        </div>
        <div class="ajuda" id="c-msg">${novo ? 'Com o CNPJ, os dados da empresa são preenchidos automaticamente (Receita Federal).' : ''}</div>
      </div>
    </div>
    <div class="secao">
      <div class="campo"><label>Código</label><input id="c-codigo" inputmode="numeric" value="${esc(c.codigo)}"></div>
      ${CAMPOS_CLIENTE.map(([f, rot, tipo]) => `
        <div class="campo"><label>${rot}</label>
        <input data-f="${f}" ${tipo === 'email' ? 'type="email"' : tipo === 'tel' ? 'type="tel"' : ''} ${tipo === 'numeric' ? 'inputmode="numeric"' : ''} value="${esc(c[f])}"></div>`).join('')}
      <div class="ajuda" id="cep-msg"></div>
    </div>
    <div class="acoes">
      <button class="btn" id="salvar">Salvar</button>
      ${novo ? '' : '<button class="btn perigo" id="excluir">Excluir</button>'}
    </div>
    ${ordens.length ? `<div class="secao"><h2>Ordens deste cliente</h2><div class="lista">
      ${ordens.map(o => `<a class="card" href="#/ordem/${o.id}"><div class="linha"><span class="num">OS ${numeroOS(o.numero)}</span><span>${dataBR(o.data)}</span><b>${moeda(totaisOS(o).total)}</b></div></a>`).join('')}
    </div></div>` : ''}
  </div>`;
  $$('input', app).forEach(i => i.addEventListener('input', () => { formAlterado = true; }));

  const campo = f => $(`input[data-f="${f}"]`, app);
  const msg = (el, txt, tipo = '') => { el.className = 'ajuda ' + tipo; el.innerHTML = txt; };

  // ---- CNPJ ----
  let ultimoBuscado = '';
  async function buscarCNPJ(manual) {
    const doc = C.soDigitos(campo('documento').value);
    const m = $('#c-msg');
    if (doc.length === 11) { msg(m, 'CPF não tem consulta pública. Preencha os dados — o <b>CEP</b> completa o endereço.'); return; }
    if (doc.length !== 14) { if (manual) msg(m, 'Digite os 14 números do CNPJ.', 'aviso'); return; }
    if (!C.cnpjValido(doc)) { msg(m, 'CNPJ inválido — confira os números.', 'erro'); return; }
    if (!manual && doc === ultimoBuscado) return;
    ultimoBuscado = doc;
    const outro = S.listar('clientes').find(x => x.id !== c.id && C.soDigitos(x.documento) === doc);
    if (outro) {
      msg(m, `⚠️ Este CNPJ já está cadastrado: <a href="#/cliente/${outro.id}">${esc(outro.nomeFantasia || outro.razaoSocial)}</a>.`, 'aviso');
      return;
    }
    const bt = $('#c-buscar'); bt.disabled = true; bt.textContent = 'Buscando…';
    msg(m, 'Consultando a Receita Federal…');
    try {
      const d = await C.consultarCNPJ(doc);
      const campos = ['razaoSocial', 'nomeFantasia', 'telefone', 'email', 'cep', 'endereco', 'bairro', 'municipio', 'estado'];
      const diferentes = campos.filter(f => campo(f).value.trim() && d[f] && campo(f).value.trim() !== d[f]);
      const substituir = !diferentes.length || confirm('Encontrei os dados na Receita Federal. Substituir os dados que já estão preenchidos?\n\n(Cancelar = completar só os campos vazios)');
      for (const f of campos) {
        if (!d[f]) continue;
        if (substituir || !campo(f).value.trim()) campo(f).value = d[f];
      }
      campo('documento').value = d.documento;
      ultimoCEP = C.soDigitos(campo('cep').value);
      formAlterado = true;
      const sit = d.situacao && d.situacao.toUpperCase() !== 'ATIVA'
        ? ` <b class="txt-erro">Situação na Receita: ${esc(d.situacao)}.</b>` : '';
      msg(m, `✔ Dados preenchidos: <b>${esc(d.razaoSocial)}</b>. Confira e salve.${sit}`, sit ? 'aviso' : 'ok');
    } catch (e) {
      console.warn(e);
      msg(m, e.naoEncontrado ? 'CNPJ não encontrado na Receita. Preencha os dados manualmente.'
        : 'Não foi possível consultar agora (sem internet ou serviço fora do ar). Tente de novo ou preencha manualmente.', 'aviso');
    } finally { bt.disabled = false; bt.textContent = '🔎 Buscar'; }
  }
  campo('documento').addEventListener('input', () => {
    if (C.soDigitos(campo('documento').value).length === 14) buscarCNPJ(false);
  });
  campo('documento').addEventListener('blur', () => { campo('documento').value = C.formatarDocumento(campo('documento').value.trim()); });
  $('#c-buscar').onclick = () => buscarCNPJ(true);
  if (novo && C.soDigitos(c.documento).length === 14) buscarCNPJ(false);

  // ---- CEP ----
  let ultimoCEP = C.soDigitos(c.cep);
  campo('cep').addEventListener('input', async () => {
    const cep = C.soDigitos(campo('cep').value);
    if (cep.length !== 8 || cep === ultimoCEP) return;
    ultimoCEP = cep;
    const m = $('#cep-msg'); msg(m, 'Buscando endereço do CEP…');
    try {
      const d = await C.consultarCEP(cep);
      campo('cep').value = d.cep;
      for (const f of ['bairro', 'municipio', 'estado']) if (d[f]) campo(f).value = d[f];
      if (d.endereco && !campo('endereco').value.trim()) {
        campo('endereco').value = d.endereco + ', ';
        campo('endereco').focus();
        msg(m, '✔ Endereço preenchido pelo CEP — complete com o <b>número</b>.', 'ok');
      } else msg(m, '✔ Bairro, cidade e estado preenchidos pelo CEP.', 'ok');
      formAlterado = true;
    } catch (e) {
      msg(m, e.naoEncontrado ? 'CEP não encontrado.' : 'Não foi possível consultar o CEP agora.', 'aviso');
    }
  });

  $('#salvar').onclick = () => {
    for (const i of $$('input[data-f]', app)) c[i.dataset.f] = i.value.trim();
    c.codigo = num($('#c-codigo').value) || S.proximoCodigo('clientes');
    if (!c.razaoSocial) { toast('Informe o nome do cliente.'); return; }
    S.gravar('clientes', c); formAlterado = false;
    if (voltaHash) {
      const r = JSON.parse(sessionStorage.getItem('os-rascunho') || 'null');
      if (r) { r.clienteId = c.id; sessionStorage.setItem('os-rascunho', JSON.stringify(r)); }
    }
    toast('Cliente salvo ✔');
    location.hash = voltaHash || '#/clientes';
  };
  if (!novo) $('#excluir').onclick = () => {
    if (ordens.length && !confirm(`Este cliente tem ${ordens.length} OS. Excluir mesmo assim? (as OS continuam existindo)`)) return;
    if (!ordens.length && !confirm('Excluir este cliente?')) return;
    S.excluir('clientes', c.id); formAlterado = false;
    location.hash = '#/clientes';
  };
}

// ================= SERVIÇOS =================
function telaServicos() {
  titulo('Serviços e preços', '#/ajustes'); abaAtiva('ajustes');
  const lista = S.listar('servicos').sort((a, b) => (a.codigo || 0) - (b.codigo || 0));
  app.innerHTML = `
    <p class="ajuda">Estes preços são sugeridos ao escolher o serviço na OS — dá pra mudar o valor em cada OS.</p>
    <div class="lista">${lista.map(s => `
      <a class="card" href="#/servico/${s.id}">
        <div class="linha"><b>${esc(s.codigo)} - ${esc(s.descricao)}</b>
        <span class="valor">${num(s.valorMetro) ? moeda(s.valorMetro) + '/m' : num(s.valorUnit) ? moeda(s.valorUnit) + (s.porHora ? '/h' : '') : '<span class="sub">sem preço fixo</span>'}</span></div>
      </a>`).join('') || '<div class="vazio">Nenhum serviço cadastrado.</div>'}
    </div>
    ${fab('#/servico/novo')}`;
}

function telaServico(id) {
  abaAtiva('ajustes');
  const novo = id === 'novo';
  const s = novo ? { id: S.novoId(), codigo: S.proximoCodigo('servicos'), descricao: '', valorMetro: '', valorUnit: '', porHora: false } : structuredClone(S.obter('servicos', id) || {});
  titulo(novo ? 'Novo serviço' : s.descricao, '#/servicos');
  app.innerHTML = `
  <div class="form"><div class="secao">
    <div class="grade">
      <div class="campo"><label>Código</label><input id="s-codigo" inputmode="numeric" value="${esc(s.codigo)}"></div>
      <div class="campo"><label>Descrição *</label><input id="s-desc" value="${esc(s.descricao)}"></div>
    </div>
    <div class="grade" style="margin-top:10px">
      <div class="campo"><label>Valor por metro</label><input id="s-metro" inputmode="decimal" value="${esc(valorCampo(s.valorMetro))}"></div>
      <div class="campo"><label>Valor unitário / hora</label><input id="s-unit" inputmode="decimal" value="${esc(valorCampo(s.valorUnit))}"></div>
    </div>
    <label style="display:flex;gap:10px;align-items:center;margin-top:12px"><input type="checkbox" id="s-hora" style="width:auto" ${s.porHora ? 'checked' : ''}> Cobrado por hora (quantidade = horas, ex.: 1:30)</label>
    <p class="ajuda">Se tiver <b>valor por metro</b>, o total é quantidade × faixa × valor metro. Senão, quantidade × valor unitário. Deixe em branco quando o preço muda a cada OS.</p>
  </div>
  <div class="acoes"><button class="btn" id="salvar">Salvar</button>${novo ? '' : '<button class="btn perigo" id="excluir">Excluir</button>'}</div></div>`;
  $$('input', app).forEach(i => i.oninput = () => { formAlterado = true; });
  $('#salvar').onclick = () => {
    s.codigo = num($('#s-codigo').value) || S.proximoCodigo('servicos');
    s.descricao = $('#s-desc').value.trim();
    s.valorMetro = $('#s-metro').value.trim() === '' ? '' : num($('#s-metro').value);
    s.valorUnit = $('#s-unit').value.trim() === '' ? '' : num($('#s-unit').value);
    s.porHora = $('#s-hora').checked;
    if (!s.descricao) { toast('Informe a descrição.'); return; }
    S.gravar('servicos', s); formAlterado = false;
    location.hash = '#/servicos';
  };
  if (!novo) $('#excluir').onclick = () => {
    if (!confirm('Excluir este serviço? (as OS antigas não mudam)')) return;
    S.excluir('servicos', s.id); formAlterado = false; location.hash = '#/servicos';
  };
}

// ================= RESUMO =================
let mesResumo = hojeISO().slice(0, 7);
function telaResumo() {
  titulo('Resumo'); abaAtiva('resumo');
  const c = contasResumo(S.listar('ordens'), mesResumo, S.empresa().limiteMei);
  const { ano, limite } = c;
  const pct = Math.min(100, (c.anoComNota / limite) * 100);
  const pctTot = (c.anoTotal / limite) * 100;
  const pctSem = Math.max(0, Math.min(100, pctTot) - pct);
  const meses = c.meses.filter(x => x.com || x.sem || x.m === mesResumo);

  app.innerHTML = `
    <div class="barra"><input type="month" id="mes" value="${mesResumo}" style="max-width:200px"></div>
    <a class="card ia-cartao" href="#/ia"><div class="linha"><b>🤖 Perguntar para a IA</b><span>›</span></div>
      <div class="sub">Como foi o mês, quem está devendo, limite do MEI…</div></a>
    <div class="atalhos">
      <a class="card" href="#/fechamento"><b>📊 Fechamento do mês</b><div class="sub">Gráficos e comparação</div></a>
      <a class="card" href="#/cobrar"><b>💬 Cobrar</b><div class="sub">Quem deve e mensagem pronta</div></a>
    </div>
    <div class="kpis">
      <div class="kpi"><div class="rot">OS no mês</div><div class="val">${c.quantidade}</div></div>
      <div class="kpi"><div class="rot">Total das OS do mês</div><div class="val">${moeda(c.total)}</div></div>
      <div class="kpi"><div class="rot">Recebido no mês</div><div class="val">${moeda(c.recebido)}</div></div>
      <div class="kpi"><div class="rot">A receber (todas)</div><div class="val" style="color:var(--alerta)">${moeda(c.totalAReceber)}</div></div>
    </div>
    <div class="secao" style="margin-bottom:14px">
      <h2>Faturamento ${ano} × limite do MEI</h2>
      <div class="barra-mei dupla">
        <div class="b-nf" style="width:${pct}%"></div><div class="b-sem" style="width:${pctSem}%"></div>
      </div>
      <div class="mei-leg">
        <div><span class="pt nf"></span>Com nota <b>${moeda(c.anoComNota)}</b> <span class="sub">(${pct.toFixed(0)}%)</span></div>
        <div><span class="pt sem"></span>Com e sem nota <b>${moeda(c.anoTotal)}</b> <span class="sub">(${pctTot.toFixed(0)}%)</span></div>
        <div class="sub">Limite: ${moeda(limite)} · falta ${moeda(Math.max(0, limite - c.anoComNota))} contando só com nota, ${moeda(Math.max(0, limite - c.anoTotal))} contando tudo</div>
      </div>
    </div>
    <div class="secao" style="margin-bottom:14px">
      <h2>Com nota × sem nota</h2>
      <div class="nf-resumo">
        <div><span class="rot">No mês</span>
          <div class="nf-l"><span>🧾 Com nota</span><b>${moeda(c.mesComNota)}</b></div>
          <div class="nf-l"><span>Sem nota</span><b>${moeda(c.mesSemNota)}</b></div></div>
        <div><span class="rot">Em ${ano}</span>
          <div class="nf-l"><span>🧾 Com nota</span><b>${moeda(c.anoComNota)}</b></div>
          <div class="nf-l"><span>Sem nota</span><b>${moeda(c.anoSemNota)}</b></div></div>
      </div>
      <details class="nf-meses" ${telaLarga.matches ? 'open' : ''}><summary>Mês a mês em ${ano} (para o relatório mensal do MEI)</summary>
        <div class="nf-tab">
          <div class="nf-tr th"><span>Mês</span><span>Com nota</span><span>Sem nota</span><span>Total</span></div>
          ${meses.map(x => `<div class="nf-tr ${x.m === mesResumo ? 'atual' : ''}"><span>${nomeMes(x.m)}</span><span>${moeda(x.com)}</span><span>${moeda(x.sem)}</span><b>${moeda(x.com + x.sem)}</b></div>`).join('')}
          <div class="nf-tr tot"><span>Total</span><span>${moeda(c.anoComNota)}</span><span>${moeda(c.anoSemNota)}</span><b>${moeda(c.anoTotal)}</b></div>
        </div>
        <div class="ajuda">OS com nota contam pela data de emissão da nota; sem nota, pela data da OS. Marque "Com nota" na OS quando emitir a nota fiscal.</div>
      </details>
    </div>
    <div class="secao"><h2>Por cliente no mês</h2>
      ${c.porCliente.length ? c.porCliente.map(([cid, v]) => {
        const cli = S.obter('clientes', cid);
        return `<div class="linha" style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--borda)"><span>${esc(cli ? (cli.nomeFantasia || cli.razaoSocial) : 'Sem cliente')}</span><b>${moeda(v)}</b></div>`;
      }).join('') : '<div class="sub">Nenhuma OS neste mês.</div>'}
    </div>`;
  $('#mes').onchange = e => { mesResumo = e.target.value || hojeISO().slice(0, 7); telaResumo(); };
}

// ================= FECHAMENTO DO MÊS =================
const comentarios = {}; // mês → { espera, erro, txt, filtro }. Some ao fechar o app
const comentando = () => Object.values(comentarios).some(x => x.espera);
const nomeDoCliente = id => { const c = S.obter('clientes', id); return c ? (c.nomeFantasia || c.razaoSocial) : 'Sem cliente'; };

function telaFechamento() {
  titulo('Fechamento do mês', '#/resumo'); abaAtiva('resumo');
  const f = fechamentoMes(S.listar('ordens'), mesResumo, hojeISO(), S.empresa().limiteMei, id => S.obter('servicos', id)?.descricao);
  const curto = m => nomeMes(m).slice(0, 3).toLowerCase();
  const base = f.andamento ? `${curto(f.anterior.mes)} até dia ${Number(f.dia)}` : curto(f.anterior.mes);
  const variacao = (agora, antes) => {
    if (!antes) return `<div class="var">sem valor em ${base}</div>`;
    const p = Math.round((agora - antes) / Math.abs(antes) * 100);
    return `<div class="var ${p > 0 ? 'sobe' : p < 0 ? 'desce' : ''}">${p > 0 ? '▲' : p < 0 ? '▼' : '='} ${Math.abs(p)}% <span>que ${base}</span></div>`;
  };
  const kpi = (rot, val, agora, antes) => `<div class="kpi"><div class="rot">${rot}</div><div class="val">${val}</div>${variacao(agora, antes)}</div>`;
  const a = f.anterior;

  const maior = f.porCliente[0], comValor = f.meses.filter(x => x.total > 0);
  const melhor = [...comValor].sort((x, y) => y.total - x.total)[0];
  const destaques = [
    melhor && comValor.length > 1 && (melhor.m === f.mes ? '🏆 Foi o melhor mês dos últimos 12.' : `🏆 Melhor mês dos últimos 12: ${nomeMes(melhor.m)}, com ${moeda(melhor.total)}.`),
    maior && f.total > 0 && maior[1] > 0 && f.porCliente.length > 1 && `👤 ${nomeDoCliente(maior[0])} foi ${Math.round(maior[1] / f.total * 100)}% do total do mês.`,
    f.novos.length && `🆕 Primeira OS de: ${f.novos.slice(0, 4).map(nomeDoCliente).join(', ')}${f.novos.length > 4 ? ` e mais ${f.novos.length - 4}` : ''}.`,
    f.prazo && `⏱️ O que foi recebido no mês levou em média ${Math.round(f.prazo.dias)} ${Math.round(f.prazo.dias) === 1 ? 'dia' : 'dias'} desde a data da OS.`,
    f.pendente > 0 && `⏳ Das OS deste mês, ${moeda(f.pendente)} ainda ${f.pendente === 1 ? 'está' : 'estão'} a receber.`,
  ].filter(Boolean);
  const top = (l, n) => { // o que passa de n vira "Outros"
    const p = l.filter(x => x.valor > 0), resto = p.slice(n);
    return [...p.slice(0, n), ...(resto.length ? [{ nome: `Outros (${resto.length})`, valor: resto.reduce((s, x) => s + x.valor, 0) }] : [])];
  };
  const negativos = f.servicos.filter(x => x.valor < 0).reduce((s, x) => s + x.valor, 0);

  app.innerHTML = `
    <div class="barra mes-nav"><button class="btn sec peq" id="mes-ant" type="button" aria-label="Mês anterior">‹</button>
      <input type="month" id="mes" aria-label="Mês" value="${mesResumo}"><button class="btn sec peq" id="mes-prox" type="button" aria-label="Próximo mês">›</button></div>
    ${f.andamento ? `<p class="ajuda">Mês em andamento: a comparação usa o mês anterior só até o dia ${Number(f.dia)}.</p>` : ''}
    <div class="kpis">
      ${kpi('Total das OS', moeda(f.total), f.total, a.total)}${kpi('Recebido', moeda(f.recebido), f.recebido, a.recebido)}
      ${kpi('Quantidade de OS', f.quantidade, f.quantidade, a.quantidade)}${kpi('Valor médio por OS', moeda(f.medio), f.medio, a.medio)}
    </div>
    ${destaques.length ? `<div class="secao bloco"><h2>Destaques</h2><ul class="destaques">${destaques.map(d => `<li>${esc(d)}</li>`).join('')}</ul></div>` : ''}
    <div class="secao bloco"><h2>Total das OS nos últimos 12 meses</h2>
      ${colunas(f.meses.map(x => ({ rotulo: curto(x.m), nome: nomeMes(x.m), valor: x.total, destaque: x.m === f.mes })))}</div>
    <div class="secao bloco"><h2>Por cliente</h2>${barras(top(f.porCliente.map(([id, valor]) => ({ nome: nomeDoCliente(id), valor })), 7))}</div>
    <div class="secao bloco"><h2>Por serviço</h2>${barras(top(f.servicos.map(x => ({ nome: x.servico, valor: x.valor, extra: x.metragem ? `${decimal(x.metragem)} m` : `${decimal(x.q)}${x.hora ? ' h' : ' un.'}` })), 7))}
      ${negativos ? `<div class="ajuda">Descontos no mês: ${moeda(negativos)}</div>` : ''}</div>
    <div class="secao bloco"><h2>Com nota × sem nota</h2>
      ${partes([{ nome: '🧾 Com nota', valor: f.mesComNota }, { nome: 'Sem nota', valor: f.mesSemNota }])}
      <div class="ajuda">Aqui a OS com nota conta pela data da nota, como no Resumo. Por isso a soma pode ser diferente do total das OS.</div></div>
    <div class="secao bloco" id="comentario"></div>`;
  desenharComentario(f);
  const ir = m => { mesResumo = m || hojeISO().slice(0, 7); telaFechamento(); };
  $('#mes').onchange = e => ir(e.target.value);
  $('#mes-ant').onclick = () => ir(mesMais(mesResumo, -1));
  $('#mes-prox').onclick = () => ir(mesMais(mesResumo, 1));
}

function desenharComentario(f) {
  const el = $('#comentario'); if (!el || mesResumo !== f.mes) return;
  const c = comentarios[f.mes];
  el.innerHTML = `<h2>✨ Comentário da IA</h2>
    ${c?.espera ? '<p>🤖 Pensando…</p>' : c?.erro ? `<p class="txt-erro">${esc(c.erro)}</p>` : c?.txt ? `<div class="msg-ia">${IA.respostaHTML(c.txt, c.filtro)}</div>` : ''}
    ${c?.espera ? '' : IA.temChave() ? `<button class="btn sec" id="comentar" type="button" ${f.quantidade ? '' : 'disabled'}>${c?.txt ? 'Comentar de novo' : 'Pedir um comentário do mês'}</button>
      <div class="ajuda" style="margin-top:8px">Vão só os totais do mês, com os clientes como “Cliente” + código. A IA pode errar.</div>` : '<p class="ajuda">Opcional: <a href="#/ia">ative a IA</a> para receber um comentário do mês.</p>'}`;
  const bt = $('#comentar'); if (!bt) return;
  bt.onclick = async () => {
    const vez = comentarios[f.mes] = { espera: true, filtro: IA.criarFiltro() };
    desenharComentario(f);
    try { vez.txt = await IA.comentarFechamento(f, vez.filtro); }
    catch (e) { console.warn(e); vez.erro = 'Não deu certo: ' + e.message; }
    vez.espera = false;
    desenharComentario(f);
  };
}

// ================= COBRANÇA =================
// Tudo é montado aqui no aparelho, sem passar pela IA. Quem envia é a pessoa, no WhatsApp.
const COBRADOS = 'os-cobrancas'; // { id do cliente: data em que a mensagem foi aberta }, só neste aparelho
const cobrados = () => { try { return JSON.parse(localStorage.getItem(COBRADOS)) || {}; } catch { return {}; } };
const haDias = n => n > 0 ? `há ${n} ${n === 1 ? 'dia' : 'dias'}` : 'hoje';

function telaCobrancas() {
  titulo('Cobrar', '#/resumo'); abaAtiva('resumo');
  const l = devedores(S.listar('ordens'), hojeISO());
  const total = l.reduce((s, d) => s + d.total, 0), feitos = cobrados();
  const faixas = [['Até 30 dias', 0, 30], ['31 a 60 dias', 31, 60], ['61 a 90 dias', 61, 90], ['Mais de 90 dias', 91, Infinity]]
    .map(([nome, de, ate]) => { const o = l.flatMap(d => d.ordens).filter(x => Math.max(0, x.dias) >= de && Math.max(0, x.dias) <= ate); return { nome, valor: o.reduce((s, x) => s + x.total, 0), extra: `${o.length} OS` }; });
  app.innerHTML = l.length ? `
    <div class="kpis"><div class="kpi"><div class="rot">A receber</div><div class="val">${moeda(total)}</div></div>
      <div class="kpi"><div class="rot">Clientes</div><div class="val">${l.length}</div></div></div>
    <div class="secao bloco"><h2>Tempo desde a data da OS</h2>${barras(faixas)}</div>
    <div class="lista">${l.map(d => {
      const c = S.obter('clientes', d.clienteId);
      const miolo = `<div class="linha"><b class="cli">${esc(nomeDoCliente(d.clienteId))}</b><b class="valor">${moeda(d.total)}</b></div>
        <div class="linha meta"><span>${d.ordens.length} OS · mais antiga ${haDias(d.ordens[0].dias)}</span>${c ? '<b class="cobrar">💬 Cobrar ›</b>' : ''}</div>
        ${c ? feitos[c.id] ? `<div class="serv">Mensagem aberta em ${dataBR(feitos[c.id])}</div>` : '' : '<div class="serv">Escolha o cliente na OS para poder cobrar.</div>'}`;
      return c ? `<a class="card" href="#/cobrar/${encodeURIComponent(c.id)}">${miolo}</a>` : `<div class="card">${miolo}</div>`;
    }).join('')}</div>` : '<div class="vazio">🎉 Ninguém está devendo.</div>';
}

function telaCobrar(id) {
  titulo('Cobrar', '#/cobrar'); abaAtiva('resumo');
  const c = S.obter('clientes', id), d = devedores(S.listar('ordens'), hojeISO()).find(x => x.clienteId === id);
  if (!c || !d) { app.innerHTML = '<div class="vazio">Este cliente não tem OS a receber.</div>'; return; }
  const emp = S.empresa(), marcadas = new Set(d.ordens.filter(o => o.total > 0).map(o => o.os.id));
  app.innerHTML = `<div class="form">
    <div class="secao"><h2>${esc(nomeDoCliente(id))}</h2>
      <div id="cob-os">${d.ordens.map(o => `<label class="cob-linha"><input type="checkbox" value="${esc(o.os.id)}" ${marcadas.has(o.os.id) ? 'checked' : ''}>
        <span><b>OS ${numeroOS(o.os.numero)}</b> · ${dataBR(o.os.data)} · ${haDias(o.dias)}<br><span class="sub">${esc(resumoServicos(o.os))}</span></span><b>${moeda(o.total)}</b></label>`).join('')}</div></div>
    <div class="secao">
      <div class="campo"><label for="cob-msg">Mensagem (pode mudar antes de enviar)</label><textarea id="cob-msg" rows="12"></textarea></div>
      ${emp.pagamento?.trim() ? '' : '<p class="ajuda aviso">Seu Pix não está cadastrado. Coloque em <a href="#/ajustes">Ajustes</a>, em “Dados de pagamento”, para ele entrar na mensagem.</p>'}
      <div class="campo"><label for="cob-tel">WhatsApp do cliente</label><input id="cob-tel" type="tel" value="${esc(c.telefone || '')}" placeholder="(47) 99999-9999"><div class="ajuda" id="cob-aviso"></div></div>
      <div class="acoes"><a class="btn" id="cob-zap" target="_blank" rel="noopener">💬 Abrir no WhatsApp</a><button class="btn sec" id="cob-copiar" type="button">Copiar</button></div>
      <p class="ajuda">A mensagem abre no WhatsApp para você conferir e enviar. Ela não passa pela IA.</p>
      <details class="ia-mao"><summary>Mudar o texto padrão</summary>
        <textarea id="cob-modelo" rows="9" aria-label="Texto padrão">${esc(emp.modeloCobranca || MODELO_COBRANCA)}</textarea>
        <p class="ajuda">O app troca {cliente}, {ordens}, {total} e {pagamento}. Vale para todos os clientes e aparelhos.</p>
        <div class="acoes"><button class="btn sec" id="cob-salvar" type="button">Salvar texto</button><button class="btn sec" id="cob-original" type="button">Voltar ao original</button></div></details>
    </div></div>`;
  const msg = $('#cob-msg'), tel = $('#cob-tel'), zap = $('#cob-zap');
  const atualizar = () => {
    const w = linkWhatsApp(tel.value, msg.value);
    zap.href = w.url;
    zap.toggleAttribute('inert', !marcadas.size); zap.classList.toggle('apagado', !marcadas.size);
    $('#cob-aviso').textContent = !marcadas.size ? 'Marque pelo menos uma OS.' : w.numero ? (w.fixo ? 'Parece telefone fixo: confira se tem WhatsApp.' : '') : 'Sem um celular com DDD, o WhatsApp vai pedir para escolher o contato.';
  };
  const montar = () => {
    msg.value = mensagemCobranca(S.empresa().modeloCobranca || MODELO_COBRANCA, {
      cliente: nomeDoCliente(id), pagamento: emp.pagamento,
      ordens: d.ordens.filter(o => marcadas.has(o.os.id)).map(o => ({ numero: o.os.numero, data: o.os.data, servicos: resumoServicos(o.os), total: o.total })),
    });
    atualizar();
  };
  let mexida = false;
  const refazer = () => { if (!mexida || confirm('Refazer a mensagem? O que você mudou nela será perdido.')) { mexida = false; montar(); } else atualizar(); };
  msg.oninput = () => { mexida = true; atualizar(); };
  tel.oninput = atualizar;
  $$('#cob-os input').forEach(cx => cx.onchange = () => { marcadas[cx.checked ? 'add' : 'delete'](cx.value); refazer(); });
  zap.onclick = () => { localStorage.setItem(COBRADOS, JSON.stringify({ ...cobrados(), [id]: hojeISO() })); };
  $('#cob-copiar').onclick = async () => {
    try { await navigator.clipboard.writeText(msg.value); } catch { msg.select(); document.execCommand('copy'); }
    toast('Mensagem copiada ✔');
  };
  const guardar = v => { salvarEmpresa({ ...structuredClone(S.empresa()), modeloCobranca: v }); toast('Texto padrão salvo ✔'); refazer(); };
  $('#cob-salvar').onclick = () => guardar($('#cob-modelo').value.trim());
  $('#cob-original').onclick = () => { $('#cob-modelo').value = MODELO_COBRANCA; guardar(''); };
  montar();
}

// ================= PERGUNTAR PARA A IA =================
// { de: 'eu' | 'ia', txt (já protegido, é o que vai para a IA), dito, espera, erro, status, usou }. Some ao fechar o app.
let conversa = [];
let filtroIA = null;
let perguntaIA = '';
const aguardandoIA = () => conversa.some(m => m.espera);

function telaIA() {
  titulo('Perguntar para a IA', '#/resumo'); abaAtiva('resumo');
  if (!IA.temChave()) {
    app.innerHTML = `<div class="secao">
      <h2>🤖 Perguntar para a IA</h2>
      <p class="ajuda">Aqui você pergunta sobre as ordens (“Como foi o mês?”, “Quem está me devendo?”) e a IA consulta os dados do app para responder.</p>
      <div id="ia-painel"></div>
      ${AVISO_IA}
    </div>`;
    painelChave(telaIA);
    return;
  }
  app.innerHTML = `
    <div class="chips" id="ia-prontas">${IA.PERGUNTAS.map(p => `<button class="chip" type="button">${p}</button>`).join('')}</div>
    <div id="ia-conversa" aria-live="polite"></div>
    <div class="secao ia-caixa">
      <textarea id="ia-pergunta" rows="2" maxlength="3000" aria-label="Pergunta" placeholder="Ex.: quanto fiz de plotagem em março?">${esc(perguntaIA)}</textarea>
      <div class="ia-botoes"><button class="btn sec" id="ia-mic" type="button" aria-label="Falar a pergunta">🎤</button>
        <button class="btn" id="ia-perguntar" type="button">Perguntar</button></div>
    </div>
    <p class="ajuda">A IA só consulta: não altera nem exclui nada. Os clientes vão como “Cliente” + código, sem nome, documento ou contato. Ela pode errar: confira o que for importante.</p>`;
  const campo = $('#ia-pergunta'), mic = $('#ia-mic');
  campo.oninput = () => { perguntaIA = campo.value; };
  campo.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); perguntar(); } };
  $('#ia-perguntar').onclick = () => perguntar();
  mic.onclick = async () => {
    const t = await falar(mic);
    if (!t) return;
    perguntaIA = [perguntaIA.trim(), t].filter(Boolean).join(' ');
    const c = $('#ia-pergunta'); if (c) { c.value = perguntaIA; c.focus(); }
  };
  $$('#ia-prontas .chip').forEach(b => b.onclick = () => {
    if (aguardandoIA()) return;
    conversa = []; filtroIA = null; // pergunta pronta = assunto novo
    perguntar(b.textContent);
  });
  desenharConversa(false);
}

function desenharConversa(rolar = true) {
  const el = $('#ia-conversa'); if (!el) return;
  el.innerHTML = conversa.map(m => m.de === 'eu' ? `<div class="msg eu">${IA.textoHTML(m.dito)}</div>`
    : `<div class="msg ia">${m.espera ? `🤖 ${esc(filtroIA.paraTela(m.status || 'Pensando…'))}`
      : m.erro ? `<span class="txt-erro">${esc(m.erro)}</span>`
      : IA.respostaHTML(m.txt, filtroIA) + (m.usou.length ? `<div class="ajuda consultou">🔎 A IA consultou: ${esc(filtroIA.paraTela(m.usou.join('; ')))}</div>` : '') + (m.usou.includes('ordens a receber') ? '<a class="btn sec peq" href="#/cobrar">💬 Cobrar pelo WhatsApp</a>' : '')}</div>`).join('')
    + (conversa.length && !aguardandoIA() ? '<button class="ia-limpar" type="button" id="ia-limpar">🗑️ Limpar conversa</button>' : '');
  const lp = $('#ia-limpar'); if (lp) lp.onclick = () => { conversa = []; filtroIA = null; desenharConversa(); };
  $$('#ia-prontas .chip, #ia-perguntar').forEach(b => { b.disabled = aguardandoIA(); });
  if (rolar) $$('.msg.eu', el).at(-1)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function perguntar(pronta) {
  const q = (pronta || perguntaIA).trim();
  if (!q) { toast('Escreva uma pergunta.'); return; }
  if (aguardandoIA()) return;
  if (!pronta) { perguntaIA = ''; const c = $('#ia-pergunta'); if (c) c.value = ''; }
  // O cadastro pode ter mudado desde a última pergunta: protege tudo de novo com os clientes de agora
  const filtro = filtroIA = IA.criarFiltro(filtroIA);
  const historia = [...conversa.filter(m => !m.erro), { de: 'eu', dito: q }];
  for (const m of historia) if (m.de === 'eu') m.txt = filtro.proteger(m.dito);
  const vez = { de: 'ia', espera: true, usou: [] };
  conversa.push(historia.at(-1), vez);
  desenharConversa();
  try {
    vez.txt = await IA.responder(historia, filtro, {
      aoConsultar: r => { if (!vez.usou.includes(r)) vez.usou.push(r); vez.status = `Consultando ${r}…`; desenharConversa(false); },
      aoIniciar: () => { vez.usou = []; vez.status = ''; },
    });
  } catch (e) {
    console.warn(e);
    vez.erro = 'Não deu certo: ' + e.message;
    if (!pronta && !perguntaIA && conversa.includes(vez)) { perguntaIA = q; const c = $('#ia-pergunta'); if (c) c.value = q; } // para tentar de novo
  }
  vez.espera = false;
  desenharConversa(false);
}

// ================= AJUSTES =================
// ---------- Atualização do app Android ----------
let atualizacaoApp = null;
async function verificarAppAndroid(forcar = false) {
  try {
    const r = await procurarAtualizacao(forcar);
    if (r === undefined) return;
    const mudou = JSON.stringify(r) !== JSON.stringify(atualizacaoApp);
    atualizacaoApp = r;
    if (mudou && !formAlterado && /^#\/(ordens|ajustes)?$/.test(location.hash || "#/")) rotear();
  } catch { /* sem internet: tenta depois */ }
}
function avisoAtualizacao() {
  if (!atualizacaoApp) return '';
  return `<div class="aviso-app"><div><b>📲 Nova versão do app (${esc(atualizacaoApp.versao)})</b>
    <div class="ajuda" id="atu-msg">Toque em Atualizar. O Android vai pedir para confirmar a instalação.</div></div>
    <button class="btn peq" id="atu-btn" type="button">Atualizar</button></div>`;
}
function ligarAtualizacao() {
  const bt = $('#atu-btn'); if (!bt) return;
  bt.onclick = async () => {
    const msg = t => { const m = $('#atu-msg'); if (m) m.textContent = t; };
    bt.disabled = true;
    try {
      const r = await instalarAtualizacao(atualizacaoApp.url, p => msg(p < 100 ? `Baixando… ${p}%` : 'Baixado! Confirme na tela do Android.'));
      if (r === 'permissao') msg('Ative "Permitir desta fonte" para o app Ordens na tela que abriu. Depois volte e toque em Atualizar de novo.');
    } catch (e) { msg('Não consegui baixar (' + (e.message || e) + '). Tente de novo com internet.'); }
    finally { bt.disabled = false; }
  };
}

function telaAjustes() {
  titulo('Ajustes'); abaAtiva('ajustes');
  const emp = structuredClone(S.empresa());
  const u = S.usuario();
  app.innerHTML = `
  <div class="form">
    <a class="card" href="#/servicos"><div class="linha"><b>Serviços e preços</b><span>›</span></div>
      <div class="sub">${S.listar('servicos').length} serviços cadastrados</div></a>

    <div class="secao busca-cnpj">
      <h2>Seus dados (aparecem no topo do PDF)</h2>
      <div class="campo"><label>Seu CNPJ (MEI)</label>
        <div style="display:flex;gap:8px">
          <input id="p-doc" inputmode="numeric" autocomplete="off" value="${esc(emp.documento || cnpjDoTexto(emp.pagamento))}" style="flex:1">
          <button class="btn sec peq" id="p-buscar" type="button">🔎 Buscar</button>
        </div>
        <div class="ajuda" id="p-msg">${emp.razaoSocial ? '' : 'Toque em <b>Buscar</b> para preencher com os dados da Receita Federal.'}</div>
      </div>
      <div class="campo"><label>Razão social</label><input data-p="razaoSocial" value="${esc(emp.razaoSocial || '')}"></div>
      <div class="campo"><label>Nome fantasia (opcional)</label><input data-p="nomeFantasia" value="${esc(emp.nomeFantasia || '')}"></div>
      <div class="grade r">
        <div class="campo"><label>Telefone / WhatsApp</label><input data-p="telefone" inputmode="tel" value="${esc(emp.telefone || '')}"></div>
        <div class="campo"><label>E-mail</label><input data-p="email" type="email" value="${esc(emp.email || '')}"></div>
      </div>
      <div class="campo"><label>Endereço</label><input data-p="endereco" value="${esc(emp.endereco || '')}"></div>
      <div class="grade r">
        <div class="campo"><label>Bairro</label><input data-p="bairro" value="${esc(emp.bairro || '')}"></div>
        <div class="campo"><label>CEP</label><input data-p="cep" inputmode="numeric" value="${esc(emp.cep || '')}"></div>
      </div>
      <div class="grade r">
        <div class="campo"><label>Cidade</label><input data-p="municipio" value="${esc(emp.municipio || '')}"></div>
        <div class="campo"><label>Estado</label><input data-p="estado" value="${esc(emp.estado || '')}"></div>
      </div>
      <button class="btn" id="p-salvar" type="button">Salvar seus dados</button>
    </div>

    <div class="secao">
      <h2>Dados que aparecem no PDF</h2>
      <div class="campo"><label>Título</label><input id="e-titulo" value="${esc(emp.titulo)}"></div>
      <div class="campo"><label>Dados de pagamento / contato</label><textarea id="e-pag" placeholder="Dados de pagamento: ...&#10;Pix: ...">${esc(emp.pagamento)}</textarea></div>
      <div class="campo"><label>Logo</label>
        ${emp.logo ? `<img class="logo-prev" src="${emp.logo}" alt="logo">` : '<div class="sub">Sem logo</div>'}
        <input type="file" id="e-logo" accept="image/*">
        ${emp.logo ? '<button class="btn perigo peq" id="e-semlogo" type="button" style="margin-top:6px;align-self:flex-start">Remover logo</button>' : ''}
      </div>
      <div class="campo"><label>Limite anual do MEI (R$)</label><input id="e-limite" inputmode="decimal" value="${esc(valorCampo(emp.limiteMei))}"></div>
      <button class="btn" id="e-salvar">Salvar dados</button>
    </div>

    ${nativo() ? `<div class="secao">
      <h2>💻 Abrir no computador</h2>
      <p class="ajuda">No notebook, abra o navegador (Chrome, Edge...) e digite este endereço. Entre com a mesma conta Google; os dados são os mesmos do app.</p>
      <input id="link-web" readonly value="${LINK_WEB}" style="font-weight:600" onclick="this.select()">
      <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
        <button class="btn sec" id="link-copiar" type="button">Copiar link</button>
        <button class="btn sec" id="link-enviar" type="button">Enviar (WhatsApp, e-mail…)</button>
      </div>
    </div>` : ''}

    ${nativo() ? `<div class="secao">
      <h2>🔒 Bloqueio do app</h2>
      <label style="display:flex;gap:10px;align-items:center"><input type="checkbox" id="bio-ativo" style="width:auto" disabled> Pedir digital, rosto ou PIN do celular ao abrir o app</label>
      <p class="ajuda" id="bio-msg">Verificando…</p>
    </div>` : ''}

    ${nativo() ? `<div class="secao">
      <h2>🧾 Nota fiscal (em teste)</h2>
      <p class="ajuda">Abre o Emissor Nacional aqui dentro do app. Entre com o gov.br e emita como sempre.
      Para ensinar o preenchimento automático: em <b>cada etapa</b> da emissão, toque em <b>📋 Capturar</b> (no topo).
      No fim, toque em <b>Enviar</b> e mande o arquivo para o Marcelo. (Segurar o Enviar apaga as capturas.)</p>
      <button class="btn sec" id="abrir-emissor" type="button">Abrir Emissor Nacional</button>
      <div class="ajuda" id="emissor-msg"></div>
    </div>` : ''}

    <div class="secao" id="ia-ajustes">
      <h2>🤖 IA</h2>
      <p class="ajuda">Monte a OS falando ou escrevendo e pergunte sobre as ordens (em Resumo). Sem a chave, o app funciona normalmente.</p>
      <div id="ia-painel"></div>
      ${AVISO_IA}
    </div>

    <div class="secao">
      <h2>Conta</h2>
      <div style="display:flex;gap:12px;align-items:center;margin-bottom:12px">
        ${u?.photoURL ? `<img src="${esc(u.photoURL)}" alt="" referrerpolicy="no-referrer" style="width:40px;height:40px;border-radius:50%">` : ''}
        <div><b>${esc(u?.displayName || '')}</b><div class="sub" style="margin:0">${esc(u?.email || '')}</div></div>
      </div>
      <button class="btn sec" id="sair">Sair da conta</button>
    </div>

    <div class="secao">
      <h2>Backup</h2>
      <p class="ajuda">Os dados ficam guardados no Firebase (Google). Se quiser uma cópia extra num arquivo, baixe aqui.
      "Importar" adiciona ou atualiza os registros do arquivo, sem apagar os outros.</p>
      <div class="acoes">
        <button class="btn sec" id="b-exportar">Baixar backup</button>
        <label class="btn sec" style="cursor:pointer">Importar backup<input type="file" id="b-importar" accept="application/json,.json" hidden></label>
      </div>
    </div>

    ${nativo() ? '' : `<div class="secao">
      <h2>Instalar como aplicativo</h2>
      <p class="ajuda"><b>Celular Android:</b> baixe o app pelo link abaixo e abra o arquivo para instalar
      (se o Android pedir, permita instalar desta fonte). Depois ele se atualiza sozinho.</p>
      <a class="btn sec" href="https://github.com/marcelom1/os-app/releases/latest/download/Ordens.apk" style="align-self:flex-start;text-decoration:none">📲 Baixar app Android</a>
      <p class="ajuda" style="margin-top:10px"><b>Computador (Chrome/Edge):</b> ícone de instalar na barra de endereço, para abrir numa janela própria.<br>
      <b>iPhone (Safari):</b> botão Compartilhar → <i>Adicionar à Tela de Início</i>.</p>
    </div>`}
    ${avisoAtualizacao()}
    <p class="ajuda" style="text-align:center">Versão do app: ${VERSAO_APP}<span id="versao-android"></span></p>
  </div>`;

  $('#e-logo').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { emp.logo = await reduzirImagem(f, 400); salvarEmpresa(emp); toast('Logo atualizado'); telaAjustes(); }
    catch { toast('Não consegui ler essa imagem.'); }
  };
  const semlogo = $('#e-semlogo');
  if (semlogo) semlogo.onclick = () => { emp.logo = ''; salvarEmpresa(emp); telaAjustes(); };
  const lerPrestador = () => {
    emp.documento = C.formatarDocumento($('#p-doc').value.trim());
    $$('[data-p]').forEach(i => { emp[i.dataset.p] = i.value.trim(); });
  };
  $('#p-salvar').onclick = () => { lerPrestador(); salvarEmpresa(emp); toast('Seus dados foram salvos ✔'); };
  $('#p-buscar').onclick = async () => {
    const doc = C.soDigitos($('#p-doc').value);
    const m = $('#p-msg'), aviso = (t, tipo = '') => { m.className = 'ajuda ' + tipo; m.innerHTML = t; };
    if (doc.length !== 14) return aviso('Digite os 14 números do CNPJ.', 'aviso');
    if (!C.cnpjValido(doc)) return aviso('CNPJ inválido — confira os números.', 'erro');
    const bt = $('#p-buscar'); bt.disabled = true; bt.textContent = 'Buscando…';
    aviso('Consultando a Receita Federal…');
    try {
      const d = await C.consultarCNPJ(doc);
      $('#p-doc').value = d.documento;
      $$('[data-p]').forEach(i => { if (d[i.dataset.p]) i.value = d[i.dataset.p]; });
      lerPrestador(); salvarEmpresa(emp);
      toast('✔ Dados da Receita preenchidos e salvos. Confira o telefone e o e-mail.', 5000);
      aviso(`✔ Dados preenchidos e salvos: <b>${esc(d.razaoSocial)}</b>. Confira e ajuste se quiser (ex.: telefone).`, 'ok');
    } catch (e) {
      aviso(e.naoEncontrado ? 'CNPJ não encontrado na Receita.' : 'Não consegui consultar agora (sem internet?). Preencha à mão.', 'erro');
    } finally { bt.disabled = false; bt.textContent = '🔎 Buscar'; }
  };
  $('#e-salvar').onclick = () => {
    emp.titulo = $('#e-titulo').value.trim() || 'Ordem de serviço';
    emp.pagamento = $('#e-pag').value;
    emp.limiteMei = num($('#e-limite').value) || 81000;
    salvarEmpresa(emp); toast('Dados salvos ✔');
  };
  painelChave(painelChave);
  ligarAtualizacao();
  const be = $('#abrir-emissor');
  if (be) be.onclick = () => abrirEmissor().catch(() => {
    $('#emissor-msg').innerHTML = '⚠️ Esta função precisa da versão nova do app. Toque em <b>Atualizar</b> no aviso verde (se não aparecer, feche e abra o app).';
    verificarAppAndroid(true);
  });
  ligarBiometria();
  const lc = $('#link-copiar');
  if (lc) {
    lc.onclick = async () => {
      try { await navigator.clipboard.writeText(LINK_WEB); }
      catch { const i = $('#link-web'); i.select(); document.execCommand('copy'); }
      toast('Link copiado ✔');
    };
    $('#link-enviar').onclick = () => compartilharTexto('Ordens de Serviço', 'Sistema de Ordens de Serviço: ' + LINK_WEB).catch(() => toast('Não consegui abrir o compartilhar'));
  }
  if (nativo()) infoApp().then(i => { const el = $('#versao-android'); if (el) el.textContent = ` · App Android ${i.versionName}`; }).catch(() => {});
  $('#sair').onclick = async () => { if (confirm('Sair da conta neste aparelho?')) await S.sair(); };
  $('#b-exportar').onclick = () => {
    const json = JSON.stringify({ versao: 1, geradoEm: new Date().toISOString(), dados: S.db.dados }, null, 2);
    if (nativo()) return compartilharArquivo(`backup-os-${hojeISO()}.json`, textoBase64(json), 'Backup das ordens de serviço').catch(e => toast('Não consegui salvar: ' + e.message, 5000));
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `backup-os-${hojeISO()}.json`; a.click();
  };
  $('#b-importar').onchange = e => importarArquivo(e.target.files[0]);
}

const AVISO_IA = `<p class="ajuda"><b>O que é enviado ao Google:</b> o que você escrever ou falar, os serviços e preços do cadastro e, quando a IA consultar, os serviços das OS (com complemento e observações), quantidades, valores, datas e situação.
      <b>O que não é:</b> nome, CNPJ/CPF, endereço, telefone e e-mail dos clientes cadastrados (vão como “Cliente” + código), anotações internas, Pix e os seus dados.
      Um nome escrito pela metade, ou de quem não está no cadastro, vai como foi escrito.</p>
      <p class="ajuda">No plano grátis, o Google pode usar o que é enviado para melhorar os produtos dele. A chave fica só neste aparelho: não vai para a nuvem nem para o backup.</p>`;

// Criar e colar a chave da IA: usado em Ajustes e na tela de perguntas
let ativandoIA = false;
function painelChave(aoAtivar, recado = '') {
  const el = $('#ia-painel'); if (!el) return;
  const tem = IA.temChave();
  el.innerHTML = `
    ${tem ? '' : `<ol class="ia-passos">
      <li><b>Crie a chave no site do Google.</b> É grátis e só precisa fazer uma vez em cada aparelho. Entre com a conta Google, toque em “Criar chave de API” (ou “Create API key”) e depois em copiar.
        <a class="btn" id="ia-criar" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">🔑 Criar chave grátis</a></li>
      <li><b>Volte aqui e cole.</b> O app salva e testa sozinho.
        <button class="btn sec" id="ia-colar" type="button">📋 Colar e ativar</button></li>
    </ol>`}
    <div class="ajuda" id="ia-status" role="status"></div>
    ${tem ? `<div class="acoes" style="margin:10px 0">
      <button class="btn sec" id="ia-testar" type="button">Testar</button>
      <button class="btn perigo" id="ia-apagar" type="button">Apagar</button></div>` : ''}
    <details class="ia-mao" id="ia-mao"><summary>${tem ? 'Trocar a chave' : 'Colar à mão'}</summary>
      <div class="campo"><label for="ia-chave">Chave do Gemini</label>
        <input id="ia-chave" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Segure o dedo aqui e toque em Colar"></div>
      <button class="btn sec" id="ia-salvar" type="button">Salvar e testar</button></details>`;
  const campo = $('#ia-chave'), botoes = $$('button', el);
  const dizer = (t, tipo = '') => { const st = $('#ia-status'); if (st) { st.className = 'ajuda ' + tipo; st.textContent = t; } };
  const ocupar = v => { ativandoIA = v; botoes.forEach(b => { b.disabled = v; }); };
  dizer(recado || (tem ? `✔ Chave salva neste aparelho (termina em ${IA.fimDaChave()}).` : ''), tem ? 'ok' : '');

  async function ativar(chave) {
    if (ativandoIA) return;
    ocupar(true); dizer('Testando a chave…');
    try { await IA.ativarChave(chave); toast('IA ativada ✔'); }
    catch (e) { if (!e.salva) { dizer(e.message, 'erro'); return; } toast(e.message, 6000); }
    finally { ocupar(false); }
    if (el.isConnected) aoAtivar(aoAtivar);
  }
  const digitada = () => { if (campo.value.trim()) ativar(campo.value); else dizer('Cole a chave primeiro.', 'aviso'); };
  $('#ia-salvar').onclick = digitada;
  campo.onkeydown = e => { if (e.key === 'Enter') digitada(); };
  campo.oninput = e => { if (e.inputType === 'insertFromPaste' && IA.acharChave(campo.value)) ativar(IA.acharChave(campo.value)); };
  if (!tem) $('#ia-colar').onclick = async () => {
    let copiado;
    try { copiado = await lerCopiado(); }
    catch { $('#ia-mao').open = true; campo.focus(); dizer('Não consegui ler o que foi copiado. Segure o dedo no campo abaixo e toque em Colar.', 'aviso'); return; }
    const chave = IA.acharChave(copiado);
    if (chave) ativar(chave);
    else dizer('Não achei uma chave no que foi copiado. No site do Google, toque no botão de copiar ao lado da chave e volte aqui.', 'aviso');
  };
  if (tem) {
    $('#ia-testar').onclick = async () => {
      ocupar(true); dizer('Testando…');
      try { await IA.testarChave(); dizer('✔ Funcionando! A IA respondeu.', 'ok'); }
      catch (e) { dizer(e.message, 'erro'); }
      finally { ocupar(false); }
    };
    $('#ia-apagar').onclick = () => {
      if (!confirm('Apagar a chave do Gemini deste aparelho?')) return;
      IA.apagarChave(); painelChave(aoAtivar); toast('Chave apagada');
    };
  }
}

async function importarArquivo(f) {
  if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (!j.dados) throw new Error('arquivo inválido');
    const complementar = j.modo === 'complementar';
    if (!confirm(complementar ? `${j.descricao || 'Completar os dados com este arquivo'}.\n\nNada do que já existe é apagado. Continuar?` : 'Importar os dados deste arquivo?')) return;
    toast('Importando...', 10000);
    if (complementar) prepararComplemento(j.dados);
    const n = await S.importar(j.dados, complementar);
    toast(`${n} registros importados ✔`);
  } catch (err) { toast('Não foi possível importar: ' + err.message, 5000); }
}

// Arquivo "complementar": acrescenta informações sem sobrescrever o que já existe.
// - cliente com CNPJ já cadastrado usa o cadastro existente; cliente novo sem código ganha o próximo código
// - OS nova sem número ganha os próximos números (em ordem de data); OS existente mantém o número
// - "acrescentarAnotacao" é somado às anotações internas que já existem
function prepararComplemento(d) {
  const mapa = {};
  let cod = S.proximoCodigo('clientes');
  for (const [k, c] of Object.entries(d.clientes || {})) {
    if (S.obter('clientes', c.id)) { delete c.codigo; continue; }
    const doc = C.soDigitos(c.documento);
    const igual = doc && S.listar('clientes').find(x => C.soDigitos(x.documento) === doc);
    if (igual) { mapa[c.id] = igual.id; delete d.clientes[k]; continue; }
    if (!c.codigo) c.codigo = cod++;
  }
  let n = S.proximoNumeroOS();
  const ordens = Object.values(d.ordens || {}).sort((a, b) => (a.data || '').localeCompare(b.data || ''));
  for (const o of ordens) {
    if (mapa[o.clienteId]) o.clienteId = mapa[o.clienteId];
    const atual = S.obter('ordens', o.id);
    if (atual) delete o.numero;
    else if (!o.numero) o.numero = n++;
    if (o.acrescentarAnotacao) {
      const ant = atual?.anotacoes || '';
      o.anotacoes = ant.includes(o.acrescentarAnotacao) ? ant : [ant, o.acrescentarAnotacao].filter(Boolean).join('\n');
      delete o.acrescentarAnotacao;
    }
  }
}

// Acha um CNPJ escrito no texto (ex.: "Pix: 64.288.433/0001-77") para sugerir no campo
function cnpjDoTexto(t) {
  const m = String(t || '').match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/);
  return m && C.cnpjValido(C.soDigitos(m[0])) ? C.formatarDocumento(m[0]) : '';
}

function salvarEmpresa(emp) { emp.id = 'empresa'; S.gravar('config', emp); }

function reduzirImagem(file, max) {
  return new Promise((ok, erro) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(img.src);
      ok(cv.toDataURL('image/png'));
    };
    img.onerror = erro;
    img.src = URL.createObjectURL(file);
  });
}

// ================= INDICADOR (online / enviando) =================
function atualizarIndicador() {
  const dot = $('#sync-dot'), txt = $('#sync-txt');
  dot.className = 'dot';
  if (!navigator.onLine) { dot.classList.add('pendente'); txt.textContent = 'Offline'; return; }
  if (S.pendentes()) { dot.classList.add('girando'); txt.textContent = 'Salvando'; return; }
  dot.classList.add('ok'); txt.textContent = 'Salvo';
}
$('#btn-sync').onclick = () => toast(navigator.onLine
  ? (S.pendentes() ? 'Enviando alterações...' : 'Tudo salvo na nuvem ✔')
  : 'Sem internet. As alterações ficam guardadas no aparelho e vão quando a conexão voltar.', 4000);
window.addEventListener('online', atualizarIndicador);
window.addEventListener('offline', atualizarIndicador);

// ================= PRIMEIRO ACESSO =================
function semDados() {
  return S.veioDoServidor('servicos') && !S.listar('servicos').length && !S.listar('clientes').length && !S.listar('ordens').length;
}
function boasVindas() {
  return `<div class="secao" style="margin-bottom:14px">
    <h2>Bem-vinda! 👋</h2>
    <p class="ajuda">Ainda não há dados. Se você tem o arquivo de backup (com os clientes e serviços da planilha), importe-o.
    Ou comece do zero com o catálogo de serviços padrão.</p>
    <div class="acoes">
      <label class="btn" style="cursor:pointer">Importar backup<input type="file" id="bv-importar" accept="application/json,.json" hidden></label>
      <button class="btn sec" id="bv-zero">Começar do zero</button>
    </div></div>`;
}
function ligarBoasVindas() {
  const imp = $('#bv-importar'); if (!imp) return;
  imp.onchange = e => importarArquivo(e.target.files[0]);
  $('#bv-zero').onclick = () => {
    [[1, 'Modelagem'], [2, 'Plotagem', 3.5], [3, 'Corte/Pilotagem'], [4, 'Ajuste/repilotagem'],
     [5, 'Serv. modelagem externo', '', 30, true], [6, 'Ajuste modelagem'], [7, 'Conversão sistema', '', 12],
     [8, 'Des./Mod. mensal', '', 4000], [9, 'Encaixe', '', 15]]
      .forEach(([codigo, descricao, valorMetro = '', valorUnit = '', porHora = false]) =>
        S.gravar('servicos', { id: 'srv' + codigo, codigo, descricao, valorMetro, valorUnit, porHora }));
    toast('Catálogo de serviços criado ✔');
  };
}

// ================= LOGIN =================
function telaMensagem(html) {
  document.body.classList.add('sem-login');
  app.innerHTML = `<div class="login"><img src="icons/icon-192.png" alt="" width="88" height="88"><h1>Ordens de Serviço</h1>${html}</div>`;
}
function telaLogin(erro = '') {
  titulo('Ordens de Serviço');
  telaMensagem(`
    <p class="ajuda">Entre com a sua conta Google para ver e criar as ordens de serviço.</p>
    <button class="btn google" id="entrar"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg> Entrar com Google</button>
    ${erro ? `<p class="erro-login">${esc(erro)}</p>` : ''}`);
  $('#entrar').onclick = async () => {
    try { await S.entrar(); }
    catch (e) { console.error(e); telaLogin('Não foi possível entrar: ' + (e.code || e.message)); }
  };
}
function telaSemAcesso(u) {
  titulo('Ordens de Serviço');
  telaMensagem(`
    <p class="ajuda">A conta <b>${esc(u?.email || '')}</b> não tem acesso a estes dados.<br>Entre com uma conta autorizada.</p>
    <button class="btn sec" id="trocar">Entrar com outra conta</button>`);
  $('#trocar').onclick = async () => { await S.sair(); };
}

let semAcesso = false;
S.aoErro(e => {
  console.error(e);
  if (e?.code === 'permission-denied') { semAcesso = true; telaSemAcesso(S.usuario()); return; }
  toast('Erro: ' + (e?.message || e), 5000);
});

// ================= INÍCIO =================
const LINK_WEB = 'https://marcelom1.github.io/os-app/';
const VERSAO_APP = '26';
if ('serviceWorker' in navigator) {
  // Procura versão nova ao abrir e sempre que o app volta para a tela
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { reg.update().catch(() => {}); verificarAppAndroid(); } });
  }).catch(e => console.warn('SW', e));
  // Quando a versão nova assume, recarrega a tela (se não houver formulário sendo preenchido)
  let recarregando = false;
  const recarregarSePuder = () => {
    if (recarregando) return;
    if (formAlterado || usandoIA()) { toast('Há uma versão nova do app — ela entra na próxima vez que você abrir.', 4000); return; }
    recarregando = true; location.reload();
  };
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', recarregarSePuder);
}

// Voltar da janela de voz também conta como "voltar para o app": não recarrega no meio da fala, do texto ou da conversa
const usandoIA = () => !!(iaOcupada || ativandoIA || comentando() || location.hash.startsWith('#/cobrar/') || IA.ouvindo() || textoIA.trim() || perguntaIA.trim() || aguardandoIA() || (conversa.length && location.hash === '#/ia'));

let iniciado = false;
S.aoMudar(() => {
  if (semAcesso) return;
  if (!iniciado && S.carregou()) {
    iniciado = true;
    document.body.classList.remove('sem-login');
    rotear();
  }
});

if (!S.configurado()) {
  telaMensagem('<p class="ajuda">Falta configurar o Firebase em <code>js/firebase-config.js</code>.</p>');
} else {
  S.iniciar();
  ajustarBarras();
  verificarAppAndroid();
  telaMensagem('<p class="ajuda">Carregando...</p>');
  S.aoLogin(u => {
    iniciado = false; semAcesso = false;
    for (const m in comentarios) delete comentarios[m];
    conversa = []; filtroIA = null; perguntaIA = textoIA = ''; avisosIA = null;
    if (!u) { telaLogin(); return; }
    telaMensagem('<p class="ajuda">Carregando dados...</p>');
    S.escutar();
  });
}
atualizarIndicador();

// Ajustes: liga/desliga o bloqueio do app com biometria
function ligarBiometria() {
  const cx = $('#bio-ativo'), msg = $('#bio-msg');
  if (!cx) return;
  const texto = ativo => ativo
    ? 'Ligado: ao abrir o app (ou voltar depois de 1 minuto fora) ele pede a digital, o rosto ou o PIN do celular.'
    : 'Desligado: o app abre direto.';
  infoBiometria().then(i => {
    if (!i.disponivel) {
      msg.textContent = 'Este celular não tem digital, rosto ou PIN de tela configurado. Configure nas Configurações do Android para usar o bloqueio.';
      return;
    }
    cx.checked = i.ativo; cx.disabled = false; msg.textContent = texto(i.ativo);
    cx.onchange = async () => {
      const quer = cx.checked;
      cx.disabled = true;
      try { await definirBiometria(quer); msg.textContent = texto(quer); toast(quer ? 'Bloqueio ligado 🔒' : 'Bloqueio desligado'); }
      catch { cx.checked = !quer; }
      cx.disabled = false;
    };
  }).catch(() => {
    msg.innerHTML = '⚠️ Esta função precisa da versão nova do app. Toque em <b>Atualizar</b> no aviso verde (se não aparecer, feche e abra o app).';
    verificarAppAndroid(true);
  });
}
