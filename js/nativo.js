// Ponte com o app Android (Capacitor). No navegador comum, nativo() é false e nada disso é usado.

export const nativo = () => !!window.Capacitor?.isNativePlatform?.();
const chamar = (plugin, metodo, opcoes = {}) => window.Capacitor.nativePromise(plugin, metodo, opcoes);

// Login do Google pela tela nativa do Android; devolve o idToken para o Firebase (JavaScript)
export async function entrarGoogleNativo() {
  const r = await chamar('FirebaseAuthentication', 'signInWithGoogle', {});
  const token = r?.credential?.idToken;
  if (!token) throw new Error('O Google não devolveu o login.');
  return token;
}
export async function sairNativo() {
  try { await chamar('FirebaseAuthentication', 'signOut', {}); } catch { /* já estava fora */ }
}

// Salva o arquivo no cache do app e abre a tela de compartilhar do Android (WhatsApp, e-mail, Drive...)
export async function compartilharArquivo(nome, base64, titulo) {
  const { uri } = await chamar('Filesystem', 'writeFile', { path: nome, data: base64, directory: 'CACHE' });
  try {
    await chamar('Share', 'share', { title: titulo || nome, files: [uri], dialogTitle: titulo || nome });
  } catch (e) {
    if (!/cancel/i.test(String(e?.message || e))) throw e;   // fechou a tela de compartilhar: tudo bem
  }
}

// Texto -> base64 (aceita acentos)
export function textoBase64(txt) {
  const bytes = new TextEncoder().encode(txt);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// ---------- Atualização do app Android (igual ao app Finanças) ----------
// O APK novo é publicado no GitHub (Releases, tag "android-N"). N = número da versão do app instalado.
export const infoApp = () => chamar('Atualizador', 'info');
let verificadoEm = 0;
export async function procurarAtualizacao(forcar = false) {
  if (!nativo()) return null;
  if (!forcar && Date.now() - verificadoEm < 30 * 60e3) return undefined;   // no máximo a cada 30 min
  verificadoEm = Date.now();
  const [info, r] = await Promise.all([infoApp(), fetch('https://api.github.com/repos/marcelom1/os-app/releases/latest', { cache: 'no-store' })]);
  if (!r.ok) return null;
  const j = await r.json();
  const nova = Number((String(j.tag_name).match(/(\d+)\s*$/) || [0, 0])[1]);
  const apk = (j.assets || []).find(a => a.name.endsWith('.apk'));
  return apk && nova > Number(info.versionCode) ? { versao: '1.' + nova, url: apk.browser_download_url } : null;
}
export async function instalarAtualizacao(url, aoProgresso) {
  const info = await infoApp();
  if (!info.podeInstalar) { await chamar('Atualizador', 'abrirPermissao', {}); return 'permissao'; }
  const ouvir = e => aoProgresso(e.pct);
  window.addEventListener('atualizacaoProgresso', ouvir);
  try { await chamar('Atualizador', 'instalar', { url }); } finally { window.removeEventListener('atualizacaoProgresso', ouvir); }
  return 'ok';
}
// Abre o Emissor Nacional numa tela do app. Versões antigas do app não têm essa tela.
export async function abrirEmissor() {
  await chamar('Emissor', 'abrir', { url: 'https://www.nfse.gov.br/EmissorNacional/' });
}
// Ícones claros na barra de status (o topo do app é roxo)
export function ajustarBarras() {
  if (nativo()) chamar('SystemBars', 'setStyle', { style: 'DARK', bar: 'StatusBar' }).catch(() => {});
}

// ---------- Bloqueio com biometria (digital, rosto ou PIN do celular) ----------
export const infoBiometria = () => chamar('Biometria', 'info');
export const definirBiometria = ativo => chamar('Biometria', 'definir', { ativo });

// Compartilha um texto/link (WhatsApp, e-mail...)
export async function compartilharTexto(titulo, texto, url) {
  try { await chamar('Share', 'share', { title: titulo, text: texto, url, dialogTitle: titulo }); }
  catch (e) { if (!/cancel/i.test(String(e?.message || e))) throw e; }
}

// ---------- Voz (janela de voz do próprio celular) ----------
export async function ouvirNativo() {
  const atualizar = () => Object.assign(new Error('Para falar, atualize o app Android (aviso verde em Ordens ou Ajustes). Por enquanto, use o microfone do teclado.'), { atualizar: true });
  const plugins = window.Capacitor.PluginHeaders;
  if (Array.isArray(plugins) && !plugins.some(p => p.name === 'Voz')) throw atualizar();
  try { return String((await chamar('Voz', 'ouvir'))?.texto || '').trim(); }
  catch (e) {
    if (/unable to find plugin|not implemented/i.test(String(e?.message || e))) throw atualizar();
    if (e?.code === 'SEM_VOZ') throw new Error('Este celular não tem reconhecimento de voz. Use o microfone do teclado.');
    throw new Error('Não consegui abrir a voz do celular. Use o microfone do teclado.');
  }
}

// Texto copiado (para colar a chave da IA). Só é lido quando a pessoa toca em "Colar"
export async function lerCopiado() {
  if (nativo() && window.Capacitor.PluginHeaders?.some(p => p.name === 'Copiado')) return (await chamar('Copiado', 'ler'))?.texto || '';
  return navigator.clipboard.readText();
}
