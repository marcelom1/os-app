import * as S from './store.js';
import { sincronizar, sincronizando, configurado, cfgGitHub, salvarCfgGitHub, testarConexao } from './sync.js';
import { calcItem, totaisOS, moeda, decimal, valorCampo, dataBR, hojeISO, numeroOS, nomeCliente, num } from './calc.js';
import { gerarPDF, nomeArquivo, compartilharOuBaixar, abrirPDF } from './pdf.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const app = $('#app');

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
const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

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
  [/^#\/ajustes$/, telaAjustes],
];
function rotear() {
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
S.aoMudar(() => {
  atualizarIndicador();
  if (!formAlterado && /^#\/(ordens|clientes|servicos|resumo)$/.test(location.hash)) rotearSemConfirmar();
});
function rotearSemConfirmar() {
  for (const [re, fn] of rotas) {
    const m = location.hash.match(re);
    if (m) { fn(...m.slice(1).map(decodeURIComponent)); return; }
  }
}

// ================= ORDENS =================
let filtroOrdens = { busca: '', status: 'todas' };

function telaOrdens() {
  titulo('Ordens de Serviço'); abaAtiva('ordens');
  app.innerHTML = `
    <div class="barra"><input type="search" id="busca" placeholder="Buscar por número, cliente ou serviço" value="${esc(filtroOrdens.busca)}"></div>
    <div class="chips">
      ${[['todas', 'Todas'], ['receber', 'A receber'], ['pagas', 'Pagas']].map(([k, t]) =>
        `<button class="chip ${filtroOrdens.status === k ? 'ativo' : ''}" data-st="${k}">${t}</button>`).join('')}
    </div>
    <div class="lista" id="lista"></div>
    ${fab('#/ordem/nova')}`;
  const desenhar = () => {
    const b = semAcento(filtroOrdens.busca);
    const ordens = S.listar('ordens')
      .filter(o => filtroOrdens.status === 'todas' || (filtroOrdens.status === 'pagas' ? o.pago : !o.pago && !historico(o)))
      .filter(o => {
        if (!b) return true;
        const c = S.obter('clientes', o.clienteId);
        const texto = [numeroOS(o.numero), o.numero, nomeCliente(c), ...(o.itens || []).flatMap(i => [i.servicoNome, i.complemento])].join(' ');
        return semAcento(texto).includes(b);
      })
      .sort((a, b) => (Number(b.numero) || 0) - (Number(a.numero) || 0));
    $('#lista').innerHTML = ordens.length ? ordens.map(o => {
      const c = S.obter('clientes', o.clienteId);
      const t = totaisOS(o);
      return `<a class="card" href="#/ordem/${o.id}">
        <div class="linha"><span class="num">OS ${numeroOS(o.numero)}</span><span class="sub" style="margin:0">${dataBR(o.data)}</span></div>
        <div class="linha" style="margin-top:4px"><span>${esc(nomeCliente(c) || o.clienteNome || 'Sem cliente')}</span></div>
        <div class="linha" style="margin-top:6px">
          <span class="sub" style="margin:0">${esc((o.itens || []).map(i => i.servicoNome).filter(Boolean).join(', ') || o.observacoes || '')}</span>
          <span style="display:flex;gap:8px;align-items:center">${historico(o) ? '' : `<span class="valor">${moeda(t.total)}</span>`}
          ${historico(o) ? '<span class="status st-orcamento">Histórico</span>'
            : `<span class="status ${o.pago ? 'st-pronto' : 'st-andamento'}">${o.pago ? 'Paga' : 'A receber'}</span>`}</span>
        </div></a>`;
    }).join('') : `<div class="vazio">Nenhuma ordem de serviço${b ? ' encontrada' : ''}.<br>Toque em <b>+</b> para criar.</div>`;
  };
  $('#busca').oninput = e => { filtroOrdens.busca = e.target.value; desenhar(); };
  $$('.chip').forEach(ch => ch.onclick = () => {
    filtroOrdens.status = ch.dataset.st;
    $$('.chip').forEach(x => x.classList.toggle('ativo', x === ch));
    desenhar();
  });
  desenhar();
}

// OS antiga vinda da planilha, só com número/cliente/data (sem serviços)
function historico(o) { return o.importada && !(o.itens || []).length; }

function itemVazio() {
  return { servicoId: '', servicoNome: '', complemento: '', quant: '', faixa: '', valorMetro: '', valorUnit: '', porHora: false };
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
    os = { ...structuredClone(orig || {}), id: S.novoId(), numero: S.proximoNumeroOS(), data: hojeISO(), pago: false, dataPagamento: '' };
    delete os.atualizadoEm; delete os.importada;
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

  const clientes = S.listar('clientes').sort((a, b) => porNome(a.razaoSocial, b.razaoSocial));
  const servicos = S.listar('servicos').sort((a, b) => (a.codigo || 0) - (b.codigo || 0));

  app.innerHTML = `
  <div class="form">
    <div class="secao">
      <h2>Dados da OS</h2>
      <div class="grade">
        <div class="campo"><label>Número OS</label><input id="f-numero" inputmode="numeric" value="${esc(os.numero)}"></div>
        <div class="campo"><label>Data</label><input id="f-data" type="date" value="${esc(os.data)}"></div>
      </div>
      <div class="campo" style="margin-top:10px"><label>Cliente</label>
        <div style="display:flex;gap:8px">
          <select id="f-cliente" style="flex:1">
            <option value="">— escolha o cliente —</option>
            ${clientes.map(c => `<option value="${c.id}" ${c.id === os.clienteId ? 'selected' : ''}>${esc(c.codigo ? c.codigo + ' - ' : '')}${esc(nomeCliente(c))}</option>`).join('')}
          </select>
          <button class="btn sec peq" id="novo-cliente" type="button" title="Cadastrar novo cliente">+ Novo</button>
        </div>
        ${os.importada ? `<div class="ajuda">OS importada da planilha antiga (só número, cliente e data). Pode completar os serviços se quiser.</div>` : ''}
      </div>
    </div>

    <div class="secao">
      <h2>Serviços executados</h2>
      <div id="itens"></div>
      <button class="btn sec peq" id="add-item" type="button">+ Adicionar serviço</button>
    </div>

    <div class="secao">
      <div class="campo"><label>Observações (aparece no PDF)</label><textarea id="f-obs">${esc(os.observacoes)}</textarea></div>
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

  function desenharItens() {
    $('#itens').innerHTML = os.itens.map((it, i) => {
      const k = calcItem(it);
      const temServico = servicos.some(s => s.id === it.servicoId);
      return `<div class="item" data-i="${i}">
        <div style="display:flex;gap:8px;align-items:center">
          <select data-f="servicoId" style="flex:1">
            <option value="">— serviço —</option>
            ${servicos.map(s => `<option value="${s.id}" ${s.id === it.servicoId ? 'selected' : ''}>${esc(s.codigo)} - ${esc(s.descricao)}</option>`).join('')}
            ${!temServico && it.servicoNome ? `<option value="" selected>${esc(it.servicoNome)}</option>` : ''}
          </select>
          <button class="rem" data-rem="${i}" title="Remover" type="button">✕</button>
        </div>
        <div class="campo" style="margin:8px 0 0"><input data-f="complemento" placeholder="Complemento (ex.: Plotagem CEM009 - larg. 1,90)" value="${esc(it.complemento)}"></div>
        <div class="grade" style="grid-template-columns:repeat(4,1fr);margin-top:8px">
          <div class="campo"><label>${it.porHora ? 'Horas' : 'Quant.'}</label><input data-f="quant" inputmode="decimal" placeholder="${it.porHora ? '1:30' : '0'}" value="${esc(decimal(it.quant))}"></div>
          <div class="campo"><label>Faixa</label><input data-f="faixa" inputmode="decimal" value="${esc(decimal(it.faixa))}"></div>
          <div class="campo"><label>Valor metro</label><input data-f="valorMetro" inputmode="decimal" value="${esc(valorCampo(it.valorMetro))}"></div>
          <div class="campo"><label>${it.porHora ? 'Valor hora' : 'Valor unit.'}</label><input data-f="valorUnit" inputmode="decimal" value="${esc(valorCampo(it.valorUnit))}"></div>
        </div>
        <div class="linha" style="display:flex;justify-content:space-between;margin-top:8px;font-size:14px">
          <span class="sub" data-metr>${k.metragem ? 'Metragem: ' + decimal(k.metragem) : ''}</span>
          <b data-tot>${moeda(k.total)}</b>
        </div>
      </div>`;
    }).join('');

    $$('#itens .item').forEach(el => {
      const i = Number(el.dataset.i);
      el.querySelector('[data-f=servicoId]').onchange = e => {
        const s = servicos.find(x => x.id === e.target.value);
        const it = os.itens[i];
        it.servicoId = s?.id || '';
        it.servicoNome = s?.descricao || '';
        it.valorMetro = s?.valorMetro ?? '';
        it.valorUnit = s?.valorUnit ?? '';
        it.porHora = !!s?.porHora;
        marcar(); desenharItens(); desenharTotais();
      };
      $$('input[data-f]', el).forEach(inp => {
        inp.oninput = () => {
          const f = inp.dataset.f;
          os.itens[i][f] = f === 'complemento' ? inp.value : (inp.value.trim() === '' ? '' : num(inp.value));
          const k = calcItem(os.itens[i]);
          el.querySelector('[data-tot]').textContent = moeda(k.total);
          el.querySelector('[data-metr]').textContent = k.metragem ? 'Metragem: ' + decimal(k.metragem) : '';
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

  $('#add-item').onclick = () => { os.itens.push(itemVazio()); marcar(); desenharItens(); desenharTotais(); };
  $('#f-numero').oninput = e => { os.numero = num(e.target.value) || ''; marcar(); };
  $('#f-data').oninput = e => { os.data = e.target.value; marcar(); };
  $('#f-cliente').onchange = e => { os.clienteId = e.target.value; marcar(); };
  $('#novo-cliente').onclick = () => {
    sessionStorage.setItem('os-rascunho', JSON.stringify(os));
    formAlterado = false;
    location.hash = '#/cliente/novo?volta=rascunho';
  };
  $('#f-obs').oninput = e => { os.observacoes = e.target.value; marcar(); };
  $('#f-pago').onchange = e => {
    os.pago = e.target.checked;
    if (os.pago && !os.dataPagamento) { os.dataPagamento = hojeISO(); $('#f-dtpag').value = os.dataPagamento; }
    $('#campo-dtpag').hidden = !os.pago;
    marcar();
  };
  $('#f-dtpag').oninput = e => { os.dataPagamento = e.target.value; marcar(); };

  function validarESalvar() {
    if (!os.numero) { toast('Informe o número da OS.'); return false; }
    const dup = S.listar('ordens').find(o => o.id !== os.id && Number(o.numero) === Number(os.numero));
    if (dup && !confirm(`Já existe uma OS com o número ${numeroOS(os.numero)}. Salvar assim mesmo?`)) return false;
    const limpo = { ...os, itens: os.itens.filter(it => it.servicoId || it.servicoNome || it.complemento || num(it.quant)) };
    S.gravar('ordens', limpo);
    formAlterado = false;
    if (nova) { hashAtual = `#/ordem/${os.id}`; history.replaceState(null, '', hashAtual); titulo(`OS ${numeroOS(os.numero)}`, '#/ordens'); }
    agendarSync();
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
      S.excluir('ordens', os.id); formAlterado = false; agendarSync();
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
  app.innerHTML = `
    <div class="barra"><input type="search" id="busca" placeholder="Buscar cliente" value="${esc(buscaClientes)}"></div>
    <div class="lista" id="lista"></div>
    ${fab('#/cliente/novo')}`;
  const desenhar = () => {
    const b = semAcento(buscaClientes);
    const lista = S.listar('clientes')
      .filter(c => !b || semAcento([c.codigo, c.razaoSocial, c.nomeFantasia, c.documento, c.municipio, c.telefone].join(' ')).includes(b))
      .sort((a, b) => porNome(a.razaoSocial, b.razaoSocial));
    $('#lista').innerHTML = lista.length ? lista.map(c => `
      <a class="card" href="#/cliente/${c.id}">
        <div class="linha"><b>${esc(c.razaoSocial || c.nomeFantasia)}</b><span class="sub" style="margin:0">#${esc(c.codigo)}</span></div>
        <div class="sub">${esc([c.nomeFantasia !== c.razaoSocial ? c.nomeFantasia : '', c.municipio, c.telefone].filter(Boolean).join(' · '))}</div>
      </a>`).join('') : '<div class="vazio">Nenhum cliente. Toque em <b>+</b> para cadastrar.</div>';
  };
  $('#busca').oninput = e => { buscaClientes = e.target.value; desenhar(); };
  desenhar();
}

const CAMPOS_CLIENTE = [
  ['razaoSocial', 'Razão social / Nome *'], ['nomeFantasia', 'Nome fantasia'],
  ['documento', 'CNPJ / CPF', 'numeric'], ['telefone', 'Telefone', 'tel'], ['email', 'E-mail', 'email'],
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
  titulo(novo ? 'Novo cliente' : (c.razaoSocial || 'Cliente'), voltaHash || '#/clientes');

  const ordens = novo ? [] : S.listar('ordens').filter(o => o.clienteId === c.id).sort((a, b) => b.numero - a.numero);
  app.innerHTML = `
  <div class="form">
    <div class="secao">
      <div class="campo"><label>Código</label><input id="c-codigo" inputmode="numeric" value="${esc(c.codigo)}"></div>
      ${CAMPOS_CLIENTE.map(([f, rot, tipo]) => `
        <div class="campo"><label>${rot}</label>
        <input data-f="${f}" ${tipo === 'email' ? 'type="email"' : tipo === 'tel' ? 'type="tel"' : ''} ${tipo === 'numeric' ? 'inputmode="numeric"' : ''} value="${esc(c[f])}"></div>`).join('')}
    </div>
    <div class="acoes">
      <button class="btn" id="salvar">Salvar</button>
      ${novo ? '' : '<button class="btn perigo" id="excluir">Excluir</button>'}
    </div>
    ${ordens.length ? `<div class="secao"><h2>Ordens deste cliente</h2><div class="lista">
      ${ordens.map(o => `<a class="card" href="#/ordem/${o.id}"><div class="linha"><span class="num">OS ${numeroOS(o.numero)}</span><span>${dataBR(o.data)}</span><b>${moeda(totaisOS(o).total)}</b></div></a>`).join('')}
    </div></div>` : ''}
  </div>`;
  $$('input', app).forEach(i => i.oninput = () => { formAlterado = true; });
  $('#salvar').onclick = () => {
    for (const i of $$('input[data-f]', app)) c[i.dataset.f] = i.value.trim();
    c.codigo = num($('#c-codigo').value) || S.proximoCodigo('clientes');
    if (!c.razaoSocial) { toast('Informe o nome do cliente.'); return; }
    S.gravar('clientes', c); formAlterado = false; agendarSync();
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
    S.excluir('clientes', c.id); formAlterado = false; agendarSync();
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
    S.gravar('servicos', s); formAlterado = false; agendarSync();
    location.hash = '#/servicos';
  };
  if (!novo) $('#excluir').onclick = () => {
    if (!confirm('Excluir este serviço? (as OS antigas não mudam)')) return;
    S.excluir('servicos', s.id); formAlterado = false; agendarSync(); location.hash = '#/servicos';
  };
}

// ================= RESUMO =================
let mesResumo = hojeISO().slice(0, 7);
function telaResumo() {
  titulo('Resumo'); abaAtiva('resumo');
  const ordens = S.listar('ordens');
  const ano = mesResumo.slice(0, 4);
  const doMes = ordens.filter(o => (o.data || '').startsWith(mesResumo));
  const total = l => l.reduce((s, o) => s + totaisOS(o).total, 0);
  const recebidoMes = ordens.filter(o => o.pago && (o.dataPagamento || o.data || '').startsWith(mesResumo));
  const aReceber = ordens.filter(o => !o.pago && !historico(o));
  const doAno = ordens.filter(o => (o.data || '').startsWith(ano));
  const limite = num(S.empresa().limiteMei) || 81000;
  const pct = Math.min(100, (total(doAno) / limite) * 100);

  const porCliente = {};
  for (const o of doMes) porCliente[o.clienteId] = (porCliente[o.clienteId] || 0) + totaisOS(o).total;
  const ranking = Object.entries(porCliente).sort((a, b) => b[1] - a[1]);

  app.innerHTML = `
    <div class="barra"><input type="month" id="mes" value="${mesResumo}" style="max-width:200px"></div>
    <div class="kpis">
      <div class="kpi"><div class="rot">OS no mês</div><div class="val">${doMes.length}</div></div>
      <div class="kpi"><div class="rot">Total das OS do mês</div><div class="val">${moeda(total(doMes))}</div></div>
      <div class="kpi"><div class="rot">Recebido no mês</div><div class="val">${moeda(total(recebidoMes))}</div></div>
      <div class="kpi"><div class="rot">A receber (todas)</div><div class="val" style="color:var(--alerta)">${moeda(total(aReceber))}</div></div>
    </div>
    <div class="secao" style="margin-bottom:14px">
      <h2>Faturamento ${ano} × limite do MEI</h2>
      <div class="linha" style="display:flex;justify-content:space-between"><b>${moeda(total(doAno))}</b><span class="sub" style="margin:0">de ${moeda(limite)} (${pct.toFixed(0)}%)</span></div>
      <div class="barra-mei"><div style="width:${pct}%"></div></div>
    </div>
    <div class="secao"><h2>Por cliente no mês</h2>
      ${ranking.length ? ranking.map(([cid, v]) => {
        const c = S.obter('clientes', cid);
        return `<div class="linha" style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--borda)"><span>${esc(c ? (c.nomeFantasia || c.razaoSocial) : 'Sem cliente')}</span><b>${moeda(v)}</b></div>`;
      }).join('') : '<div class="sub">Nenhuma OS neste mês.</div>'}
    </div>`;
  $('#mes').onchange = e => { mesResumo = e.target.value || hojeISO().slice(0, 7); telaResumo(); };
}

// ================= AJUSTES =================
function telaAjustes() {
  titulo('Ajustes'); abaAtiva('ajustes');
  const emp = structuredClone(S.empresa());
  const gh = cfgGitHub() || { owner: '', repo: 'os-dados', token: '' };
  app.innerHTML = `
  <div class="form">
    <a class="card" href="#/servicos"><div class="linha"><b>Serviços e preços</b><span>›</span></div>
      <div class="sub">${S.listar('servicos').length} serviços cadastrados</div></a>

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

    <div class="secao">
      <h2>Sincronização com o GitHub</h2>
      <p class="ajuda">As OS ficam salvas no aparelho e são copiadas para um repositório <b>privado</b> do GitHub — assim aparecem no celular e no computador.
      Para conectar, crie um <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">token (fine-grained)</a>:
      em <i>Repository access</i> escolha <i>Only select repositories</i> → o repositório de dados; em <i>Permissions → Repository permissions</i> deixe <i>Contents</i> como <b>Read and write</b>.</p>
      <div class="grade r">
        <div class="campo"><label>Usuário do GitHub</label><input id="g-owner" autocapitalize="off" autocomplete="off" value="${esc(gh.owner)}"></div>
        <div class="campo"><label>Repositório de dados</label><input id="g-repo" autocapitalize="off" autocomplete="off" value="${esc(gh.repo)}"></div>
      </div>
      <div class="campo" style="margin-top:10px"><label>Token</label><input id="g-token" type="password" autocomplete="off" placeholder="github_pat_..." value="${esc(gh.token)}"></div>
      <div class="acoes"><button class="btn" id="g-salvar">Conectar e sincronizar</button></div>
      <p class="ajuda" id="g-status">${configurado() ? `Conectado a ${esc(gh.owner)}/${esc(gh.repo)}. ${S.pendentes() ? S.pendentes() + ' alteração(ões) aguardando envio.' : 'Tudo sincronizado.'}` : 'Ainda não conectado.'}</p>
    </div>

    <div class="secao">
      <h2>Backup</h2>
      <p class="ajuda">Uma cópia extra de tudo num arquivo, para guardar onde quiser.</p>
      <div class="acoes">
        <button class="btn sec" id="b-exportar">Baixar backup</button>
        <label class="btn sec" style="cursor:pointer">Restaurar backup<input type="file" id="b-importar" accept="application/json,.json" hidden></label>
      </div>
    </div>

    <div class="secao">
      <h2>Instalar como aplicativo</h2>
      <p class="ajuda"><b>Android (Chrome):</b> menu ⋮ → <i>Instalar app</i> (ou <i>Adicionar à tela inicial</i>).<br>
      <b>iPhone (Safari):</b> botão Compartilhar → <i>Adicionar à Tela de Início</i>.<br>
      <b>Computador (Chrome/Edge):</b> ícone de instalar na barra de endereço.</p>
    </div>
  </div>`;

  $('#e-logo').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { emp.logo = await reduzirImagem(f, 400); salvarEmpresa(emp); toast('Logo atualizado'); telaAjustes(); }
    catch { toast('Não consegui ler essa imagem.'); }
  };
  const semlogo = $('#e-semlogo');
  if (semlogo) semlogo.onclick = () => { emp.logo = ''; salvarEmpresa(emp); telaAjustes(); };
  $('#e-salvar').onclick = () => {
    emp.titulo = $('#e-titulo').value.trim() || 'Ordem de serviço';
    emp.pagamento = $('#e-pag').value;
    emp.limiteMei = num($('#e-limite').value) || 81000;
    salvarEmpresa(emp); toast('Dados salvos ✔');
  };

  $('#g-salvar').onclick = async () => {
    const cfg = { owner: $('#g-owner').value.trim(), repo: $('#g-repo').value.trim(), token: $('#g-token').value.trim() };
    if (!cfg.owner || !cfg.repo || !cfg.token) { toast('Preencha usuário, repositório e token.'); return; }
    salvarCfgGitHub(cfg);
    const st = $('#g-status');
    st.textContent = 'Testando conexão...';
    try {
      await testarConexao();
      st.textContent = 'Conectado! Sincronizando...';
      await sincronizar();
      st.textContent = `Conectado a ${cfg.owner}/${cfg.repo}. Tudo sincronizado.`;
      toast('Sincronizado ✔');
    } catch (e) { st.textContent = e.message; toast(e.message, 5000); }
    atualizarIndicador();
  };

  $('#b-exportar').onclick = () => {
    const blob = new Blob([JSON.stringify({ versao: 1, geradoEm: new Date().toISOString(), dados: S.db.dados }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `backup-os-${hojeISO()}.json`; a.click();
  };
  $('#b-importar').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!j.dados) throw new Error('arquivo inválido');
      if (!confirm('Restaurar este backup? Os dados deste aparelho serão substituídos pelos do arquivo.')) return;
      S.substituirTudo(j.dados); agendarSync(); toast('Backup restaurado');
    } catch (err) { toast('Não foi possível restaurar: ' + err.message, 5000); }
  };
}

function salvarEmpresa(emp) { emp.id = 'empresa'; S.gravar('config', emp); agendarSync(); }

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

// ================= SINCRONIZAÇÃO (indicador e automático) =================
let ultimoErro = '';
function atualizarIndicador() {
  const dot = $('#sync-dot'), txt = $('#sync-txt');
  dot.className = 'dot';
  if (!configurado()) { txt.textContent = 'Não conectado'; return; }
  if (sincronizando()) { dot.classList.add('girando'); txt.textContent = 'Sincronizando'; return; }
  if (ultimoErro) { dot.classList.add('erro'); txt.textContent = navigator.onLine ? 'Erro' : 'Offline'; return; }
  const p = S.pendentes();
  if (p) { dot.classList.add('pendente'); txt.textContent = `${p} pendente${p > 1 ? 's' : ''}`; return; }
  dot.classList.add('ok'); txt.textContent = 'Sincronizado';
}
async function sync(manual = false) {
  if (!configurado()) { if (manual) location.hash = '#/ajustes'; atualizarIndicador(); return; }
  if (!navigator.onLine) { ultimoErro = 'offline'; atualizarIndicador(); if (manual) toast('Sem internet. As alterações ficam guardadas e vão depois.'); return; }
  const p = sincronizar();
  atualizarIndicador();
  try { await p; ultimoErro = ''; if (manual) toast('Sincronizado ✔'); }
  catch (e) { ultimoErro = e.message; if (manual) toast(e.message, 5000); console.warn(e); }
  atualizarIndicador();
}
let timerSync;
function agendarSync() { clearTimeout(timerSync); timerSync = setTimeout(() => sync(), 1500); }

$('#btn-sync').onclick = () => {
  if (ultimoErro && ultimoErro !== 'offline' && !sincronizando()) toast(ultimoErro, 4000);
  sync(true);
};
window.addEventListener('online', () => sync());
window.addEventListener('offline', () => { ultimoErro = 'offline'; atualizarIndicador(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 3 * 60 * 1000);

// ================= INÍCIO =================
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
}
if (!S.listar('servicos').length && !configurado()) {
  // Catálogo inicial (o mesmo da planilha), só no primeiro uso sem GitHub
  [[1, 'Modelagem'], [2, 'Plotagem', 3.5], [3, 'Corte/Pilotagem'], [4, 'Ajuste/repilotagem'],
   [5, 'Serv. modelagem externo', '', 30, true], [6, 'Ajuste modelagem'], [7, 'Conversão sistema', '', 12],
   [8, 'Des./Mod. mensal', '', 4000], [9, 'Encaixe', '', 15]]
    .forEach(([codigo, descricao, valorMetro = '', valorUnit = '', porHora = false]) =>
      S.gravar('servicos', { id: 'srv' + codigo, codigo, descricao, valorMetro, valorUnit, porHora }));
  // Data antiga: se o GitHub já tiver esses serviços (com preços editados), os de lá prevalecem
  for (const sv of S.listar('servicos')) sv.atualizadoEm = '2000-01-01T00:00:00.000Z';
  S.salvarLocal();
}
rotear();
atualizarIndicador();
sync();
