// Armazenamento local (no aparelho). Cada registro vira um arquivo JSON
// no repositório de dados: <colecao>/<id>.json
const KEY = 'os-db-v1';
export const COLECOES = ['clientes', 'servicos', 'ordens', 'config'];

function vazio() {
  return { dados: { clientes: {}, servicos: {}, ordens: {}, config: {} }, sha: {}, sujo: {} };
}

function carregar() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.dados) {
      for (const c of COLECOES) d.dados[c] ||= {};
      d.sha ||= {}; d.sujo ||= {};
      return d;
    }
  } catch { /* ignora */ }
  return vazio();
}

export const db = carregar();

const ouvintes = new Set();
export function aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
export function notificar() { for (const fn of ouvintes) fn(); }

export function salvarLocal() {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch (e) {
    alert('Não foi possível salvar no aparelho (memória cheia?). ' + e.message);
  }
}

export function caminho(col, id) { return `${col}/${id}.json`; }

export function listar(col) {
  return Object.values(db.dados[col]).filter(r => !r.excluido);
}
export function obter(col, id) {
  const r = db.dados[col][id];
  return r && !r.excluido ? r : null;
}
export function gravar(col, rec) {
  rec.atualizadoEm = new Date().toISOString();
  db.dados[col][rec.id] = rec;
  db.sujo[caminho(col, rec.id)] = true;
  salvarLocal();
  notificar();
}
export function excluir(col, id) {
  const r = db.dados[col][id];
  if (!r) return;
  r.excluido = true;
  gravar(col, r);
}
export function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
export function pendentes() { return Object.keys(db.sujo).length; }

export function empresa() {
  return db.dados.config.empresa || {
    id: 'empresa',
    titulo: 'Ordem de serviço',
    pagamento: '',
    logo: '',
    limiteMei: 81000,
  };
}

export function proximoCodigo(col) {
  return Object.values(db.dados[col]).reduce((m, r) => Math.max(m, Number(r.codigo) || 0), 0) + 1;
}
export function proximoNumeroOS() {
  return Object.values(db.dados.ordens).reduce((m, r) => Math.max(m, Number(r.numero) || 0), 0) + 1;
}

// Substitui todos os dados (usado ao restaurar um backup).
export function substituirTudo(dados) {
  const novo = vazio();
  for (const c of COLECOES) {
    for (const r of Object.values(dados[c] || {})) {
      novo.dados[c][r.id] = r;
      novo.sujo[caminho(c, r.id)] = true;
    }
  }
  Object.assign(db, novo);
  salvarLocal();
  notificar();
}
