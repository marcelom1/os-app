// Consulta pública de CNPJ (dados da Receita Federal) e de CEP.
// BrasilAPI (https://brasilapi.com.br) com serviços equivalentes de reserva.

const UFS = {
  AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal',
  ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais',
  PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins',
};
export const nomeUF = uf => UFS[String(uf || '').toUpperCase()] || uf || '';

export const soDigitos = v => String(v || '').replace(/\D/g, '');

export function cnpjValido(v) {
  const c = soDigitos(v);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const dv = n => {
    let soma = 0, peso = n - 7;
    for (let i = 0; i < n; i++) { soma += Number(c[i]) * peso--; if (peso < 2) peso = 9; }
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}

export function formatarDocumento(v) {
  const d = soDigitos(v);
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return v;
}
export function formatarCEP(v) {
  const d = soDigitos(v);
  return d.length === 8 ? d.replace(/^(\d{5})(\d{3})$/, '$1-$2') : v;
}
export function formatarTelefone(v) {
  const d = soDigitos(v);
  if (d.length === 10) return d.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3');
  if (d.length === 11) return d.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3');
  return v || '';
}

// "RUA FREI SOLANO" -> "Rua Frei Solano"
const MINUSC = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no']);
export function titulo(s) {
  return String(s || '').toLowerCase().split(/(\s+)/)
    .map((p, i) => (i > 0 && MINUSC.has(p)) ? p : p.charAt(0).toUpperCase() + p.slice(1)).join('')
    .replace(/\b(Ii|Iii|Iv|Vi|Vii|Viii|Ix|Xi|Xii)\b/g, m => m.toUpperCase());
}

async function buscarJSON(url) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
    if (r.status === 404 || r.status === 400) { const e = new Error('nao-encontrado'); e.naoEncontrado = true; throw e; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

// Tenta cada serviço; "não encontrado" em um serviço já basta para parar.
async function primeiroQueResponde(urls) {
  let ultimo;
  for (const u of urls) {
    try { return await buscarJSON(u); }
    catch (e) { if (e.naoEncontrado) throw e; ultimo = e; }
  }
  throw ultimo;
}

export async function consultarCNPJ(cnpj) {
  const c = soDigitos(cnpj);
  const d = await primeiroQueResponde([
    `https://brasilapi.com.br/api/cnpj/v1/${c}`,
    `https://minhareceita.org/${c}`,
  ]);
  const tipo = d.descricao_tipo_de_logradouro || '';
  let rua = d.logradouro || '';
  if (tipo && !rua.toUpperCase().startsWith(tipo.toUpperCase())) rua = `${tipo} ${rua}`;
  const endereco = [titulo(rua), d.numero && d.numero !== 'S/N' ? d.numero : (d.numero ? 'S/N' : '')].filter(Boolean).join(', ')
    + (d.complemento ? ' - ' + titulo(d.complemento) : '');
  return {
    documento: formatarDocumento(c),
    razaoSocial: (d.razao_social || '').trim(),
    nomeFantasia: (d.nome_fantasia || '').trim(),
    endereco: endereco.trim(),
    bairro: titulo(d.bairro),
    municipio: titulo(d.municipio),
    estado: nomeUF(d.uf),
    cep: formatarCEP(d.cep),
    telefone: formatarTelefone(d.ddd_telefone_1 || d.ddd_telefone_2),
    email: (d.email || '').toLowerCase(),
    situacao: d.descricao_situacao_cadastral || '',
  };
}

export async function consultarCEP(cep) {
  const c = soDigitos(cep);
  try {
    const d = await buscarJSON(`https://brasilapi.com.br/api/cep/v1/${c}`);
    return { endereco: d.street || '', bairro: d.neighborhood || '', municipio: d.city || '', estado: nomeUF(d.state), cep: formatarCEP(c) };
  } catch (e) {
    if (e.naoEncontrado) throw e;
    const d = await buscarJSON(`https://viacep.com.br/ws/${c}/json/`);
    if (d.erro) { const e2 = new Error('nao-encontrado'); e2.naoEncontrado = true; throw e2; }
    return { endereco: d.logradouro || '', bairro: d.bairro || '', municipio: d.localidade || '', estado: nomeUF(d.uf), cep: formatarCEP(c) };
  }
}
