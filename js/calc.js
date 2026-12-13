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
