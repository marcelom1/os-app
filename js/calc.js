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
