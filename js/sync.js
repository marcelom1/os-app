// Sincronização com um repositório (privado) do GitHub, pela API REST.
import { db, salvarLocal, notificar, COLECOES } from './store.js';

const API = 'https://api.github.com';
const KEY = 'os-github';

export function cfgGitHub() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
export function salvarCfgGitHub(c) {
  const antes = cfgGitHub();
  localStorage.setItem(KEY, JSON.stringify(c));
  if (antes && antes.owner === c.owner && antes.repo === c.repo) return;
  // Repositório trocado: esquece o que já foi sincronizado, mas guarda os dados locais
  // marcando tudo como pendente, para enviar ao novo repositório.
  db.sha = {};
  for (const col of COLECOES) for (const id of Object.keys(db.dados[col])) db.sujo[`${col}/${id}.json`] = true;
  salvarLocal();
}
export function configurado() {
  const c = cfgGitHub();
  return !!(c && c.token && c.owner && c.repo);
}

async function gh(path, opts = {}) {
  const c = cfgGitHub();
  const headers = {
    Authorization: `Bearer ${c.token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (opts.body) headers['Content-Type'] = 'application/json';
  return fetch(API + path, { ...opts, headers, cache: 'no-store' });
}

function erroHttp(r, oque) {
  if (r.status === 401) return new Error('Token do GitHub inválido ou vencido. Gere um novo em Ajustes.');
  if (r.status === 403) return new Error('O token não tem permissão para gravar no repositório.');
  if (r.status === 404) return new Error(`Repositório não encontrado (${oque}). Confira usuário, nome e permissões do token.`);
  return new Error(`Erro ${r.status} do GitHub (${oque}).`);
}

function b64ParaTexto(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function textoParaB64(txt) {
  const bytes = new TextEncoder().encode(txt);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function testarConexao() {
  const c = cfgGitHub();
  const r = await gh(`/repos/${c.owner}/${c.repo}`);
  if (!r.ok) throw erroHttp(r, `${c.owner}/${c.repo}`);
  const repo = await r.json();
  if (!repo.private) throw new Error('Atenção: este repositório é PÚBLICO. Use um repositório privado para os dados dos clientes.');
  if (repo.permissions && !repo.permissions.push) throw new Error('O token só tem permissão de leitura. Dê permissão "Contents: Read and write".');
  return repo;
}

const RE = /^(clientes|servicos|ordens|config)\/([^/]+)\.json$/;

async function rodada() {
  const c = cfgGitHub();
  const base = `/repos/${c.owner}/${c.repo}`;

  let r = await gh(base);
  if (!r.ok) throw erroHttp(r, `${c.owner}/${c.repo}`);
  const branch = (await r.json()).default_branch || 'main';

  // 1) Baixa o que mudou no GitHub
  let arvore = [];
  r = await gh(`${base}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  if (r.ok) arvore = (await r.json()).tree || [];
  else if (r.status !== 409 && r.status !== 404) throw erroHttp(r, 'lista de arquivos'); // 409 = repositório vazio

  for (const n of arvore) {
    if (n.type !== 'blob') continue;
    const m = n.path.match(RE);
    if (!m || db.sha[n.path] === n.sha) continue;
    const b = await gh(`${base}/git/blobs/${n.sha}`);
    if (!b.ok) throw erroHttp(b, n.path);
    const remoto = JSON.parse(b64ParaTexto((await b.json()).content));
    const [, col, id] = m;
    const local = db.dados[col][id];
    if (!local || !db.sujo[n.path] || (remoto.atualizadoEm || '') > (local.atualizadoEm || '')) {
      db.dados[col][id] = remoto;
      delete db.sujo[n.path];
    }
    db.sha[n.path] = n.sha;
  }
  salvarLocal();
  notificar();

  // 2) Envia o que mudou no aparelho
  let conflitos = 0;
  for (const path of Object.keys(db.sujo)) {
    const [col, arq] = path.split('/');
    const id = arq.replace(/\.json$/, '');
    const rec = db.dados[col]?.[id];
    if (!rec) { delete db.sujo[path]; continue; }
    const versao = rec.atualizadoEm;
    const body = {
      message: `${rec.excluido ? 'Exclui' : 'Salva'} ${path}`,
      content: textoParaB64(JSON.stringify(rec, null, 2) + '\n'),
    };
    if (db.sha[path]) body.sha = db.sha[path];
    const p = await gh(`${base}/contents/${path}`, { method: 'PUT', body: JSON.stringify(body) });
    if (p.status === 409 || p.status === 422) { conflitos++; continue; }
    if (!p.ok) throw erroHttp(p, path);
    db.sha[path] = (await p.json()).content.sha;
    // Só limpa se não foi editado de novo enquanto enviava
    if (db.dados[col][id]?.atualizadoEm === versao) delete db.sujo[path];
    salvarLocal();
  }
  notificar();
  return conflitos;
}

let emAndamento = null;
export function sincronizar() {
  if (!configurado()) return Promise.reject(new Error('Configure o GitHub em Ajustes para sincronizar.'));
  if (!emAndamento) {
    emAndamento = (async () => {
      let conflitos = await rodada();
      if (conflitos) conflitos = await rodada(); // resolve versões diferentes na segunda volta
      if (conflitos) throw new Error('Alguns registros não puderam ser enviados. Tente de novo.');
    })().finally(() => { emAndamento = null; });
  }
  return emAndamento;
}
export function sincronizando() { return !!emAndamento; }
