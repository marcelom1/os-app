// Dados no Firebase (Firestore), com login Google e funcionamento offline.
// As telas leem de uma cópia em memória (db.dados), mantida em dia pelo Firestore em tempo real.
import * as fb from '../vendor/firebase.js';
import { firebaseConfig } from './firebase-config.js';
import { nativo, entrarGoogleNativo, sairNativo } from './nativo.js';

export const COLECOES = ['clientes', 'servicos', 'ordens', 'config'];

export const db = { dados: { clientes: {}, servicos: {}, ordens: {}, config: {} } };
const estado = { carregado: {}, servidor: {}, pendente: {} };

let app, auth, fs;
let cancelar = [];

const ouvintes = new Set();
export function aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }
export function notificar(dadosMudaram = true) { for (const fn of ouvintes) fn(dadosMudaram); }

let aoErroFn = e => console.error(e);
export function aoErro(fn) { aoErroFn = fn; }

// ---------- Firebase / login ----------
export function configurado() {
  return !!(firebaseConfig && firebaseConfig.apiKey && !/^COLE/.test(firebaseConfig.apiKey));
}
export function iniciar() {
  app = fb.initializeApp(firebaseConfig);
  auth = fb.getAuth(app);
  fs = fb.initializeFirestore(app, {
    localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }),
  });
  fb.getRedirectResult(auth).catch(e => aoErroFn(e));
}
export function aoLogin(cb) { return fb.onAuthStateChanged(auth, cb); }
export function usuario() { return auth?.currentUser || null; }
export async function entrar() {
  // No app Android o login do Google é pela tela nativa (o Google bloqueia o login dentro do app)
  if (nativo()) {
    const token = await entrarGoogleNativo();
    await fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(token));
    return;
  }
  const p = new fb.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try {
    await fb.signInWithPopup(auth, p);
  } catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) {
      await fb.signInWithRedirect(auth, p);
    } else if (e.code !== 'auth/popup-closed-by-user') {
      throw e;
    }
  }
}
export async function sair() {
  pararDeEscutar();
  if (nativo()) await sairNativo();
  await fb.signOut(auth);
}

// ---------- Leitura em tempo real ----------
export function escutar() {
  pararDeEscutar();
  for (const col of COLECOES) {
    cancelar.push(fb.onSnapshot(fb.collection(fs, col), { includeMetadataChanges: true }, snap => {
      const mudou = snap.docChanges().length > 0 || !estado.carregado[col];
      const m = {};
      snap.forEach(d => { m[d.id] = { ...d.data(), id: d.id }; });
      db.dados[col] = m;
      estado.carregado[col] = true;
      estado.pendente[col] = snap.metadata.hasPendingWrites;
      if (!snap.metadata.fromCache) estado.servidor[col] = true;
      notificar(mudou);
    }, err => aoErroFn(err)));
  }
}
function pararDeEscutar() {
  cancelar.forEach(fn => fn());
  cancelar = [];
  for (const c of COLECOES) db.dados[c] = {};
  estado.carregado = {}; estado.servidor = {}; estado.pendente = {};
}
export function carregou() { return COLECOES.every(c => estado.carregado[c]); }
export function veioDoServidor(col) { return !!estado.servidor[col]; }
export function pendentes() { return COLECOES.filter(c => estado.pendente[c]).length; }

// ---------- Consulta ----------
export function listar(col) { return Object.values(db.dados[col]); }
export function obter(col, id) { return db.dados[col][id] || null; }

// ---------- Gravação (funciona offline: o Firestore envia quando a internet voltar) ----------
function limpo(rec) { return JSON.parse(JSON.stringify(rec)); }
function quem() { const u = usuario(); return u ? (u.displayName || u.email) : ''; }

export function gravar(col, rec) {
  rec.atualizadoEm = new Date().toISOString();
  rec.atualizadoPor = quem();
  if (!rec.criadoEm) { rec.criadoEm = rec.atualizadoEm; rec.criadoPor = rec.atualizadoPor; }
  const dados = limpo(rec);
  db.dados[col][rec.id] = dados;
  notificar();
  fb.setDoc(fb.doc(fs, col, rec.id), dados).catch(e => aoErroFn(e));
}
export function excluir(col, id) {
  delete db.dados[col][id];
  notificar();
  fb.deleteDoc(fb.doc(fs, col, id)).catch(e => aoErroFn(e));
}
export function novoId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Importa um backup (adiciona/atualiza; não apaga o que já existe).
// mesclar: só grava os campos que vierem no arquivo, mantendo os demais do registro.
export async function importar(dados, mesclar = false) {
  const itens = [];
  for (const c of COLECOES) for (const r of Object.values(dados[c] || {})) if (r && r.id && !r.excluido) itens.push([c, r]);
  for (let i = 0; i < itens.length; i += 400) {
    const lote = fb.writeBatch(fs);
    for (const [c, r] of itens.slice(i, i + 400)) {
      if (mesclar) lote.set(fb.doc(fs, c, String(r.id)), limpo(r), { merge: true });
      else lote.set(fb.doc(fs, c, String(r.id)), limpo(r));
    }
    await lote.commit();
  }
  return itens.length;
}

// ---------- Auxiliares ----------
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
