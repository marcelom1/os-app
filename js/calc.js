// Cálculos e formatação (mesma regra da planilha antiga).

// Total do item:
//  - serviço com "valor metro": quantidade × faixa × valor metro
//  - senão: quantidade × valor unitário (para serviços por hora, quantidade = horas)
export function calcItem(it) {
  const q = num(it.quant);
  const faixa = num(it.faixa);
  const metragem = q && faixa ? q * faixa : 0;
  let total = 0;
  if (num(it.valorMetro) > 0) total = (metragem || q) * num(it.valorMetro);
  else total = q * num(it.valorUnit);
  return { metragem, total: arred(total) };
}

export function totaisOS(os) {
  let quant = 0, metragem = 0, total = 0;
  for (const it of os.itens || []) {
    const c = calcItem(it);
    if (num(it.valorUnit) >= 0) quant += num(it.quant); // linha de desconto não entra na soma
    metragem += c.metragem;
    total += c.total;
  }
  return { quant: arred(quant, 3), metragem: arred(metragem, 3), total: arred(total) };
}

export function arred(v, casas = 2) {
  const f = 10 ** casas;
  return Math.round(Number((v * f).toFixed(6))) / f; // evita 18,585 virar 18,58
}

export function num(v) {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v).trim().replace(/\s|R\$/g, '');
  const hm = s.match(/^(\d+):(\d{1,2})$/); // 1:30 = 1,5 hora
  if (hm) return Number(hm[1]) + Number(hm[2]) / 60;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return isFinite(n) ? n : 0;
}

const fmtMoeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export function moeda(v) { return fmtMoeda.format(num(v)); }

export function decimal(v, max = 3) {
  if (v === '' || v === null || v === undefined) return '';
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: max }).format(num(v));
}

// Valor em reais para campos de digitação: 3,50
export function valorCampo(v) {
  if (v === '' || v === null || v === undefined) return '';
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(num(v));
}

export function dataBR(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}
export function hojeISO() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
export function numeroOS(n) { return String(n || '').padStart(4, '0'); }

export function nomeCliente(c) {
  if (!c) return '';
  return c.nomeFantasia && c.nomeFantasia !== c.razaoSocial
    ? `${c.razaoSocial} (${c.nomeFantasia})`
    : (c.razaoSocial || c.nomeFantasia || '');
}

export const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// ---------- Itens da OS ----------
export function itemVazio() {
  return { servicoId: '', servicoNome: '', complemento: '', quant: '', faixa: '', valorMetro: '', valorUnit: '', porHora: false };
}
// O que o item recebe do cadastro ao escolher o serviço (sem serviço = avulso, só com o nome)
export function camposDoServico(s, nomeAvulso = '') {
  return {
    servicoId: s?.id || '',
    servicoNome: s?.descricao || nomeAvulso,
    valorMetro: s?.valorMetro ?? '',
    valorUnit: s?.valorUnit ?? '',
    porHora: !!s?.porHora,
  };
}
// OS antiga vinda da planilha, só com número/cliente/data (sem serviços)
export function historico(o) { return o.importada && !(o.itens || []).length; }

// ---------- Contas da tela Resumo (as mesmas que a IA consulta) ----------
// Para faturamento/MEI vale a data de emissão da nota (quando tem nota); senão, a data da OS
export const dataFaturamento = o => (o.notaFiscal && o.dataNF) || o.data || '';

export function contasResumo(ordens, mes, limiteMei) {
  const ano = mes.slice(0, 4);
  const total = l => l.reduce((s, o) => s + totaisOS(o).total, 0);
  const comNota = l => l.filter(o => o.notaFiscal);
  const semNota = l => l.filter(o => !o.notaFiscal);
  const doMes = ordens.filter(o => (o.data || '').startsWith(mes));
  const recebidas = ordens.filter(o => o.pago && (o.dataPagamento || o.data || '').startsWith(mes));
  const aReceber = ordens.filter(o => !o.pago && !historico(o));
  const doAno = ordens.filter(o => dataFaturamento(o).startsWith(ano));
  const doMesF = ordens.filter(o => dataFaturamento(o).startsWith(mes));
  const porCliente = {};
  for (const o of doMes) porCliente[o.clienteId] = (porCliente[o.clienteId] || 0) + totaisOS(o).total;
  return {
    ano, limite: num(limiteMei) || 81000,
    // pela data da OS
    quantidade: doMes.length, total: total(doMes), porCliente: Object.entries(porCliente).sort((a, b) => b[1] - a[1]),
    // pela data do pagamento
    recebido: total(recebidas),
    aReceber, totalAReceber: total(aReceber),
    // pela data de faturamento. Para o limite do MEI contam só as OS com nota fiscal (decisão da Gabi)
    mesComNota: total(comNota(doMesF)), mesSemNota: total(semNota(doMesF)),
    anoComNota: total(comNota(doAno)), anoSemNota: total(semNota(doAno)), anoTotal: total(doAno),
    meses: Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`).map(m => {
      const l = doAno.filter(o => dataFaturamento(o).startsWith(m));
      return { m, com: total(comNota(l)), sem: total(semNota(l)) };
    }),
  };
}

// Soma de cada serviço nas OS de um período (pela data da OS), do maior valor para o menor
export function totaisPorServico(ordens, de, ate, nomeAtual = () => '') {
  const m = new Map();
  let n = 0;
  for (const o of ordens) {
    if ((o.data || '') < de || (o.data || '') > ate || !(o.itens || []).length) continue;
    n++;
    for (const i of o.itens) {
      const c = calcItem(i);
      if (!i.servicoNome && !c.total && !num(i.quant)) continue;
      const k = `${i.servicoId || semAcento(i.servicoNome).trim()}|${!!i.porHora}`;
      if (!m.has(k)) m.set(k, { servico: nomeAtual(i.servicoId) || i.servicoNome || 'sem nome', q: 0, metragem: 0, valor: 0, hora: !!i.porHora });
      const t = m.get(k);
      if (num(i.valorUnit) >= 0) t.q += num(i.quant); // linha de desconto não entra na quantidade
      t.metragem += c.metragem; t.valor += c.total;
    }
  }
  return { n, lista: [...m.values()].sort((x, y) => y.valor - x.valor) };
}

// ---------- Fechamento do mês ----------
export function mesMais(mes, n) {
  const t = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + n;
  return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`;
}
const diasEntre = (de, ate) => Math.round((new Date(ate + 'T12:00Z') - new Date(de + 'T12:00Z')) / 864e5);

export function fechamentoMes(ordens, mes, hoje, limiteMei, nomeServico) {
  const r = contasResumo(ordens, mes, limiteMei);
  const soma = l => l.reduce((s, o) => s + totaisOS(o).total, 0);
  const media = (total, l) => { const n = l.filter(o => !historico(o)).length; return n ? total / n : 0; };
  // Com o mês em andamento, compara com o mês anterior só até o mesmo dia
  const andamento = mes === hoje.slice(0, 7), dia = andamento ? hoje.slice(8, 10) : '31';
  const ant = mesMais(mes, -1);
  const ateDia = d => (d || '').startsWith(ant) && d.slice(8, 10) <= dia;
  const doAnt = ordens.filter(o => ateDia(o.data)), doMes = ordens.filter(o => (o.data || '').startsWith(mes));
  const pagas = ordens.filter(o => o.pago && o.data && (o.dataPagamento || '').startsWith(mes) && !historico(o));
  const primeira = {};
  for (const o of ordens) if (o.clienteId && o.data && !(primeira[o.clienteId] <= o.data)) primeira[o.clienteId] = o.data;
  return {
    ...r, mes, andamento, dia, medio: media(r.total, doMes),
    anterior: { mes: ant, quantidade: doAnt.length, total: soma(doAnt), medio: media(soma(doAnt), doAnt), recebido: soma(ordens.filter(o => o.pago && ateDia(o.dataPagamento || o.data))) },
    pendente: soma(doMes.filter(o => !o.pago && !historico(o))),
    prazo: pagas.length ? { dias: pagas.reduce((s, o) => s + Math.max(0, diasEntre(o.data, o.dataPagamento)), 0) / pagas.length } : null,
    novos: Object.keys(primeira).filter(id => primeira[id].startsWith(mes)),
    servicos: totaisPorServico(ordens, mes + '-01', mes + '-31', nomeServico).lista,
    meses: Array.from({ length: 12 }, (_, i) => mesMais(mes, i - 11)).map(m => ({ m, total: soma(ordens.filter(o => (o.data || '').startsWith(m))) })),
  };
}

// ---------- Cobrança ----------
// OS a receber por cliente; quem tem a OS mais antiga vem primeiro
export function devedores(ordens, hoje) {
  const m = new Map();
  for (const os of ordens) {
    if (os.pago || historico(os)) continue;
    const id = os.clienteId || '';
    if (!m.has(id)) m.set(id, { clienteId: id, ordens: [], total: 0 });
    const d = m.get(id), total = totaisOS(os).total;
    d.ordens.push({ os, total, dias: os.data ? diasEntre(os.data, hoje) : 0 }); d.total += total;
  }
  const l = [...m.values()].filter(d => d.total > 0);
  for (const d of l) d.ordens.sort((a, b) => b.dias - a.dias || (Number(a.os.numero) || 0) - (Number(b.os.numero) || 0));
  return l.sort((a, b) => b.ordens[0].dias - a.ordens[0].dias);
}

export const MODELO_COBRANCA = `Olá, {cliente}! Tudo bem? 😊
Passando para lembrar do que está em aberto:

{ordens}

Total: {total}

{pagamento}

Se já pagou, pode desconsiderar esta mensagem. Agradeço!`;

// Do texto de pagamento dos Ajustes, usa só a parte do Pix; se não houver, o texto todo
function textoPix(pagamento) {
  const l = String(pagamento || '').split('\n').map(x => x.trim()).filter(Boolean);
  const i = l.findIndex(x => /\bpix\b/i.test(x));
  if (i < 0) return l.join('\n');
  return /\bpix\b\W*$/i.test(l[i]) && l[i + 1] ? `${l[i]}\n${l[i + 1]}` : l[i];
}
export function mensagemCobranca(modelo, { cliente, ordens, pagamento }) {
  const troca = {
    cliente, total: moeda(ordens.reduce((s, o) => s + o.total, 0)), pagamento: textoPix(pagamento),
    ordens: ordens.map(o => `• OS ${numeroOS(o.numero)}${o.data ? ' de ' + dataBR(o.data) : ''}${o.servicos ? ': ' + o.servicos : ''} — ${moeda(o.total)}`).join('\n'),
  };
  return modelo.replace(/\{(cliente|ordens|total|pagamento)\}/g, (m, k) => troca[k]).replace(/\n{3,}/g, '\n\n').replace(/\u00a0/g, ' ').trim();
}
export function linkWhatsApp(telefone, texto) {
  const primeiro = String(telefone || '').split(/[/;,|]| e | ou /)[0];
  let d = primeiro.replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  const numero = /^55\d{10,11}$/.test(d) ? d : '';
  return { numero, fixo: numero.length === 12, url: `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` };
}
