// Testes da IA no navegador (Playwright). Rodar: node testes/ia.mjs
// Login, Firestore e Gemini são simulados, com clientes inventados. Nenhum dado real é usado.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const RAIZ = process.env.RAIZ || fileURLToPath(new URL('..', import.meta.url));
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/json' };
const servidor = createServer(async (q, r) => {
  try {
    const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname));
    const arq = join(RAIZ, p === '/' ? 'index.html' : p);
    r.writeHead(200, { 'Content-Type': TIPOS[extname(arq)] || 'application/octet-stream' }).end(await readFile(arq));
  } catch { r.writeHead(404).end(); }
});
await new Promise(ok => servidor.listen(0, ok));
const URL_APP = `http://localhost:${servidor.address().port}/`;

// ---------- Dados de exemplo (hoje = 20/03/2026) ----------
const it = (s, quant, extra = {}) => ({ servicoId: s?.id || '', servicoNome: s?.descricao || '', complemento: '', quant, faixa: '', valorMetro: s?.valorMetro ?? '', valorUnit: s?.valorUnit ?? '', porHora: !!s?.porHora, ...extra });
const servicos = {
  s1: { id: 's1', codigo: 1, descricao: 'Modelagem', valorMetro: '', valorUnit: '', porHora: false },
  s2: { id: 's2', codigo: 2, descricao: 'Plotagem', valorMetro: 3.5, valorUnit: '', porHora: false },
  s5: { id: 's5', codigo: 5, descricao: 'Serv. modelagem externo', valorMetro: '', valorUnit: 30, porHora: true },
  s9: { id: 's9', codigo: 9, descricao: 'Encaixe', valorMetro: '', valorUnit: 15, porHora: false },
};
const clientes = {
  c1: { id: 'c1', codigo: 1, razaoSocial: 'Malharia Sul Indústria Têxtil Ltda', nomeFantasia: 'Malharia Sul', documento: '11.222.333/0001-81', telefone: '(47) 99911-2233', email: 'contato@malhariasul.com.br', endereco: 'Rua das Palmeiras, 450 - Galpão 2', bairro: 'Centro', municipio: 'Blumenau', cep: '89010-100' },
  c2: { id: 'c2', codigo: 2, razaoSocial: 'Confecções Aurora Ltda', nomeFantasia: '', documento: '44.555.666/0001-99', telefone: '4733445566', email: 'aurora@exemplo.com' },
  c3: { id: 'c3', codigo: 3, razaoSocial: 'Aurora Moda Íntima ME', nomeFantasia: 'Aurora Íntima', documento: '', telefone: '', email: '' },
  c4: { id: 'c4', codigo: 4, razaoSocial: 'JOANA PEREIRA 12345678909', nomeFantasia: 'Ateliê da Jô', documento: '123.456.789-09', telefone: '', email: '' },
};
const os = (n, data, clienteId, itens, extra = {}) => ({ id: 'o' + n, numero: n, data, clienteId, itens, observacoes: '', pago: false, dataPagamento: '', criadoPor: 'Fulana Criadora', atualizadoPor: 'Fulana Criadora', ...extra });
const ordens = Object.fromEntries([
  os(1, '2025-11-10', 'c1', [], { importada: true }),                                              // histórica
  os(2, '2026-01-15', 'c1', [it(servicos.s2, 3, { faixa: 1.9, complemento: 'CEM009' })], { pago: true, dataPagamento: '2026-03-05', notaFiscal: true, dataNF: '2026-02-02', numeroNF: '7' }), // nota e pagamento em outros meses
  os(3, '2026-02-10', 'c2', [it(servicos.s5, 2.5)]),
  os(4, '2026-03-02', 'c1', [it(servicos.s9, 4), it(null, 1, { servicoNome: 'Desconto', valorUnit: -10 })], { notaFiscal: true, dataNF: '2026-03-03', anotacoes: 'SEGREDO: cobra adiantado', observacoes: 'Entregar para Malharia Sul, falar com 47 99911-2233 ou contato@malhariasul.com.br' }),
  os(5, '2026-03-12', 'c4', [it(servicos.s1, 1, { valorUnit: 250, complemento: 'Vestido Joana Pereira CPF 123.456.789-09' })], { pago: true, dataPagamento: '2026-03-12' }),
  os(6, '2026-03-28', 'c3', [it(servicos.s2, 10, { faixa: 1.5 })], { notaFiscal: true, dataNF: '2026-04-01' }), // nota emitida em outro mês
].map(o => [o.id, o]));
const config = { empresa: { id: 'empresa', titulo: 'Ordem de serviço', razaoSocial: 'Gabriela Exemplo Modelagens', documento: '64.288.433/0001-77', telefone: '(47) 98888-7777', email: 'gabi@exemplo.com', endereco: 'Rua Oito, 88', pagamento: 'Dados de pagamento: Banco Exemplo\nPix: chave-da-gabi', logo: '', limiteMei: 81000 } };
const DADOS = { clientes, servicos, ordens, config };
// Nada disto pode sair do aparelho
const PROIBIDO = /malharia sul|t[êe]xtil|aurora moda|confec[çc][õo]es aurora|aurora [íi]ntima|joana pereira|ateli[êe]|99911|3344.?5566|33445566|@|11\.222|44\.555|123\.?456|palmeiras|SEGREDO|anota[çc]|\bpix\b|chave-da-gabi|gabriela|64\.288|98888|fulana|criadoPor|atualizadoPor|banco exemplo|rua oito/i;

const FIREBASE = `
const D = window.__DADOS; window.__gravacoes = [];
const cp = v => JSON.parse(JSON.stringify(v));
export const initializeApp = () => ({}), getAuth = () => ({ currentUser: { displayName: 'Teste', email: 'teste@exemplo.com' } });
export const initializeFirestore = () => ({}), persistentLocalCache = () => ({}), persistentMultipleTabManager = () => ({});
export const getRedirectResult = async () => null, signOut = async () => {}, signInWithPopup = async () => {}, signInWithRedirect = async () => {}, signInWithCredential = async () => {};
export class GoogleAuthProvider { setCustomParameters() {} static credential() {} }
export const onAuthStateChanged = (a, cb) => { setTimeout(() => cb(a.currentUser)); return () => {}; };
export const collection = (f, c) => c, doc = (f, c, id) => ({ c, id });
export const onSnapshot = (c, o, cb) => { const l = Object.values(D[c] || {}); setTimeout(() => cb({ docChanges: () => l, forEach: f => l.forEach(x => f({ id: x.id, data: () => cp(x) })), metadata: { hasPendingWrites: false, fromCache: false } })); return () => {}; };
export const setDoc = async (r, dados) => { window.__gravacoes.push({ c: r.c, id: r.id, dados: cp(dados) }); };
export const deleteDoc = async r => { window.__gravacoes.push({ apagou: r }); };
export const writeBatch = () => ({ set() {}, commit: async () => {} });`;

// ---------- Ferramentas dos testes ----------
const CHAVE = 'AIzaTesteTesteTesteTesteTesteTesteT1234';
const navegador = await chromium.launch();
const texto = t => ({ json: { candidates: [{ content: { role: 'model', parts: [{ text: typeof t === 'string' ? t : JSON.stringify(t) }] } }] } });
const chamadas = (...l) => ({ json: { candidates: [{ content: { role: 'model', parts: l } }] } });
const erro = (status, message) => ({ status, json: { error: { code: status, message } } });

async function abrir(hash, { chave = true, dados = DADOS, antes, celular = true } = {}) {
  const ctx = await navegador.newContext({ serviceWorkers: 'block', acceptDownloads: true, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', viewport: celular ? { width: 400, height: 850 } : { width: 1200, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  await page.clock.setFixedTime(new Date('2026-03-20T12:00:00-03:00'));
  const g = { pedidos: [], respostas: [], falhas: [], dialogos: [], aceitar: true };
  page.on('pageerror', e => g.falhas.push(String(e)));
  page.on('dialog', d => { g.dialogos.push(d.message()); return g.aceitar ? d.accept() : d.dismiss(); });
  await ctx.route(u => u.hostname !== 'localhost', r => r.abort());
  await ctx.route('**/vendor/firebase.js', r => r.fulfill({ contentType: 'text/javascript', body: FIREBASE }));
  await ctx.route('https://generativelanguage.googleapis.com/**', async r => {
    const q = r.request();
    if (q.method() === 'GET') return r.fulfill({ json: { models: [] } });
    const corpo = q.postDataJSON();
    g.pedidos.push({ url: q.url(), corpo, bruto: q.postData(), chave: q.headers()['x-goog-api-key'] });
    const f = g.respostas.length > 1 ? g.respostas.shift() : g.respostas[0];
    const resp = typeof f === 'function' ? await f(corpo) : f;
    return resp === 'sem-internet' ? r.abort('internetdisconnected') : r.fulfill(resp);
  });
  await page.addInitScript(([d, k]) => { window.__DADOS = d; if (k && !sessionStorage.ok) localStorage.setItem('os-gemini-chave', k); sessionStorage.ok = 1; }, [dados, chave && CHAVE]);
  if (antes) await page.addInitScript(antes);
  await page.goto(URL_APP + hash);
  await page.waitForSelector('body:not(.sem-login)');
  g.gravacoes = () => page.evaluate(() => window.__gravacoes);
  g.fechar = async () => {
    for (const p of g.pedidos) { const m = p.bruto.match(PROIBIDO); assert.equal(m, null, `foi para a IA: ${m} em …${m && p.bruto.slice(Math.max(0, m.index - 80), m.index + 40)}`); assert.equal(p.chave, CHAVE); }
    assert.deepEqual(g.falhas, []);
    await ctx.close();
  };
  return { page, g };
}
const montar = async (page, dito) => { await page.fill('#ia-texto', dito); await page.click('#ia-montar'); };
const perguntar = async (page, q) => { await page.fill('#ia-pergunta', q); await page.click('#ia-perguntar'); await page.waitForFunction(() => !document.querySelector('#ia-perguntar').disabled); };
const limpo = s => s.replace(/\s+/g, ' ').trim();
const partes = p => p.corpo.contents.flatMap(c => c.parts);

const testes = [];
const teste = (nome, fn) => testes.push([nome, fn]);

teste('OS por texto: abre preenchida, totais certos, só grava ao salvar e sem campos extras', async () => {
  const { page, g } = await abrir('#/ordem/nova');
  g.respostas = [texto('```json\n' + JSON.stringify({ cliente: 'Cliente 1', observacoes: 'avisar no [dado 1]', itens: [
    { codigo: '2', servico: 'plotagens', quantidade: 3, faixa: 1.9 }, { codigo: 5, servico: 'modelagem externa', quantidade: '2:30' }, { codigo: 9, servico: 'encaixe', quantidade: 2, complemento: 'ref 10' }] }) + '\n```')];
  await montar(page, 'OS para a MALHARIA SUL, 3 plotagens de 1,90, 2 horas e meia de modelagem externa e 2 encaixes ref 10, avisar no 47 99911-2233');
  await page.waitForSelector('#ia-avisos');
  assert.match(partes(g.pedidos[0])[0].text, /OS para a Cliente 1, 3 plotagens de 1,90.*avisar no \[dado 1\]/);
  assert.match(partes(g.pedidos[0])[0].text, /sexta-feira, 2026-03-20/);
  assert.equal(await page.inputValue('#f-cliente input'), 'Malharia Sul');
  assert.equal(await page.inputValue('#f-numero'), '7');
  assert.equal(await page.inputValue('#f-data'), '2026-03-20');
  assert.equal(await page.inputValue('#f-obs'), 'avisar no 47 99911-2233');
  assert.deepEqual((await page.locator('#itens [data-tot]').allTextContents()).map(limpo), ['R$ 19,95', 'R$ 75,00', 'R$ 30,00']);
  assert.match(limpo(await page.textContent('#totais')), /R\$ 124,95/);
  assert.deepEqual(await g.gravacoes(), []);
  await page.click('#salvar');
  const [w, ...resto] = await g.gravacoes();
  assert.equal(resto.length, 0);
  assert.deepEqual(Object.keys(w.dados).sort(), ['atualizadoEm', 'atualizadoPor', 'clienteId', 'criadoEm', 'criadoPor', 'data', 'dataPagamento', 'id', 'itens', 'numero', 'observacoes', 'pago']);
  assert.equal(w.dados.clienteId, 'c1'); assert.equal(w.dados.pago, false);
  assert.deepEqual(w.dados.itens[0], it(servicos.s2, 3, { faixa: 1.9 }));
  assert.deepEqual(w.dados.itens[1], it(servicos.s5, 2.5));
  assert.deepEqual(w.dados.itens[2], it(servicos.s9, 2, { complemento: 'ref 10' }));
  await g.fechar();
});
teste('Cliente ambíguo, não encontrado, pela metade e pelo código', async () => {
  for (const [dito, ia, campo, aviso] of [
    ['1 encaixe para a Aurora', 'Aurora', '', /Mais de um cliente possível para “Aurora”: .*Aurora/],
    ['1 encaixe para a Zebra', 'Zebra', '', /Não achei o cliente “Zebra”/],
    ['1 encaixe para a malharia', 'a malharia', 'Malharia Sul', /entendi “a malharia” como Malharia Sul/],
    ['1 encaixe para confeccoes aurora', 'Cliente 2', 'Confecções Aurora Ltda', null],
    ['1 encaixe para o cliente 4', 'cliente 4', 'Ateliê da Jô', null],
    ['1 encaixe', undefined, '', /Cliente não informado/]]) {
    const { page, g } = await abrir('#/ordem/nova');
    g.respostas = [texto({ cliente: ia, itens: [{ codigo: '9', servico: 'encaixe', quantidade: 1 }] })];
    await montar(page, dito);
    await page.waitForSelector('#ia-avisos');
    assert.equal(await page.inputValue('#f-cliente input'), campo, dito);
    if (aviso) assert.match(await page.textContent('#ia-avisos'), aviso); else assert.doesNotMatch(await page.textContent('#ia-avisos ul'), /Cliente/);
    await g.fechar();
  }
});
teste('Serviço desconhecido vira avulso; preço dito vale mais; faltas são avisadas', async () => {
  const { page, g } = await abrir('#/ordem/nova');
  g.respostas = [texto({ cliente: 'Cliente 1', data: '2026-02-31', itens: [{ codigo: '99', servico: 'bordado', quantidade: 2, preco: 12.5 }, { codigo: '2', servico: 'plotagem', quantidade: 2, faixa: 2, preco: 4 }, { codigo: '5', servico: 'modelagem externa' }, { codigo: '9', servico: 'encaixe', quantidade: 2, total_dito: 50 }] })];
  await montar(page, 'malharia sul, 2 bordados a 12,50, 2 plotagens de 2 metros a 4 reais, modelagem externa e 2 encaixes, 50 no total');
  await page.waitForSelector('#ia-avisos');
  const a = limpo(await page.textContent('#ia-avisos'));
  for (const re of [/“Bordado” não está no cadastro: ficou como serviço avulso/, /preço de R\$ 4,00\/metro, como foi dito \(no cadastro: R\$ 3,50\)/, /faltou o número de horas/, /Não entendi a data: ficou hoje/, /foi dito R\$ 50,00 no total/]) assert.match(a, re);
  assert.deepEqual((await page.locator('#itens [data-tot]').allTextContents()).map(limpo), ['R$ 25,00', 'R$ 16,00', 'R$ 0,00', 'R$ 30,00']);
  await page.click('#salvar');
  assert.deepEqual((await g.gravacoes())[0].dados.itens[0], it(null, 2, { servicoNome: 'Bordado', valorUnit: 12.5 }));
  await g.fechar();
});
teste('Resposta inválida, sem internet, limite grátis e chave ruim: o texto não se perde', async () => {
  const { page, g } = await abrir('#/ordem/nova');
  for (const [r, re] of [[texto('não sei'), /não entendi/], [texto('{}'), /Não achei uma OS/], [texto(''), /não devolveu resposta/], ['sem-internet', /Sem internet/], [erro(429, 'quota'), /limite grátis/], [erro(503, 'overloaded'), /sobrecarregado/], [erro(400, 'API key not valid. Please pass a valid API key.'), /chave do Gemini não é válida/]]) {
    g.respostas = [r];
    await montar(page, '3 plotagens para a Malharia Sul');
    await page.waitForFunction(() => /Não deu certo/.test(document.querySelector('#ia-msg').textContent));
    assert.match(await page.textContent('#ia-msg'), re);
    assert.equal(await page.inputValue('#ia-texto'), '3 plotagens para a Malharia Sul');
    await page.fill('#ia-texto', ''); await page.click('#ia-montar'); // limpa a mensagem anterior
  }
  // 429 num modelo: tenta o próximo e lembra do que funcionou
  g.pedidos.length = 0; g.respostas = [erro(429, 'quota'), texto({ itens: [{ codigo: '9', quantidade: 1 }] })];
  await montar(page, '1 encaixe'); await page.waitForSelector('#ia-avisos');
  assert.notEqual(g.pedidos[0].url, g.pedidos[1].url);
  assert.ok(g.pedidos[1].url.includes(await page.evaluate(() => localStorage.getItem('os-gemini-modelo'))));
  assert.deepEqual(await g.gravacoes(), []);
  await g.fechar();
});
teste('Com algo preenchido, pergunta antes de substituir; texto volta ao sair e voltar', async () => {
  const { page, g } = await abrir('#/ordem/nova');
  g.respostas = [texto({ itens: [{ codigo: '9', quantidade: 1 }] })];
  await page.fill('#f-obs', 'minha observação');
  g.aceitar = false;
  await montar(page, '1 encaixe');
  await page.waitForTimeout(200);
  assert.match(g.dialogos[0], /Substituir/); assert.equal(g.pedidos.length, 0);
  assert.equal(await page.inputValue('#f-obs'), 'minha observação');
  g.aceitar = true;
  await page.evaluate(() => { location.hash = '#/clientes'; }); await page.waitForSelector('#f-ano');
  await page.evaluate(() => { location.hash = '#/ordem/nova'; }); await page.waitForSelector('#ia-texto');
  assert.equal(await page.inputValue('#ia-texto'), '1 encaixe');
  await page.click('#ia-montar'); await page.waitForSelector('#ia-avisos');
  // cadastrar o cliente e voltar mantém a OS e os avisos
  await page.click('#novo-cliente'); await page.fill('[data-f=razaoSocial]', 'Novo Cliente'); await page.click('#salvar');
  await page.waitForSelector('#ia-avisos');
  assert.equal(await page.inputValue('#f-cliente input'), 'Novo Cliente');
  assert.doesNotMatch(await page.textContent('#ia-avisos'), /Cliente não informado/);
  assert.equal((await g.gravacoes()).filter(x => x.c === 'ordens').length, 0);
  await g.fechar();
});
teste('Conversa: assinatura e functionResponse voltam certos; nomes só na tela; erro de função', async () => {
  const { page, g } = await abrir('#/ia');
  const parte = { functionCall: { id: 'abc', name: 'ordens', args: { de: '2026-03-01', ate: '2026-03-31', cliente: 'Cliente 1' } }, thoughtSignature: 'ASSINATURA==' };
  const parte2 = { functionCall: { name: 'resumo_mes', args: { mes: 'março' } } };
  let soltar; const espera = new Promise(ok => { soltar = ok; });
  g.respostas = [chamadas(parte, parte2), async () => { await espera; return texto('A **Cliente 1** tem R$ 50,00 e R$ **1.200** em aberto, ou 3 mil reais.\n| a | b |\n|---|---|\n| Cliente 4 | 250,00 |'); }];
  await page.fill('#ia-pergunta', 'Quanto a Malharia Sul Indústria Têxtil Ltda (11.222.333/0001-81) fez no mês?'); await page.click('#ia-perguntar');
  await page.waitForFunction(() => /Consultando ordens de 01\/03\/2026 a 31\/03\/2026, Malharia Sul…/.test(document.querySelector('.msg.ia')?.textContent));
  soltar(); await page.waitForSelector('.consultou');
  const c = g.pedidos[1].corpo.contents;
  assert.match(c[0].parts[0].text, /Mês atual \(2026-03\)[\s\S]*Pergunta: Quanto a Cliente 1 \(\[dado 1\]\) fez/);
  assert.deepEqual(c[1], { role: 'model', parts: [parte, parte2] });
  assert.equal(c[2].parts[0].functionResponse.id, 'abc'); assert.equal(c[2].parts[0].functionResponse.name, 'ordens');
  assert.equal('id' in c[2].parts[1].functionResponse, false);
  assert.match(c[2].parts[1].functionResponse.response.erro, /mês inválido/);
  const r = c[2].parts[0].functionResponse.response;
  assert.equal(r.total_de_ordens, 1); assert.equal(r.ordens[0].cliente, 'Cliente 1');
  assert.equal(r.ordens[0].observacoes, 'Entregar para Cliente 1, falar com [dado oculto] ou [dado oculto]');
  const t = limpo(await page.textContent('.msg.ia'));
  assert.match(t, /A Malharia Sul tem R\$ 50,00/); assert.match(t, /Ateliê da Jô · 250,00/);
  assert.match(t, /🔎 A IA consultou: ordens de 01\/03\/2026 a 31\/03\/2026, Malharia Sul$/);
  // olhinho
  assert.deepEqual(await page.locator('.msg.ia .dinheiro').allTextContents(), ['R$ 50,00', 'R$ 1.200', '3 mil reais', '250,00']);
  await page.click('#btn-olho');
  assert.match(await page.locator('.msg.ia .dinheiro').first().evaluate(e => getComputedStyle(e).filter), /blur/);
  assert.deepEqual(await g.gravacoes(), []);
  // a pergunta seguinte leva o histórico, ainda protegido
  await perguntar(page, 'E a Joana Pereira?');
  assert.match(JSON.stringify(g.pedidos.at(-1).corpo.contents), /E a Cliente 4\?/);
  await g.fechar();
});
teste('No máximo 6 rodadas de funções; a última vai com mode NONE', async () => {
  const { page, g } = await abrir('#/ia');
  g.respostas = [corpo => corpo.toolConfig ? texto('pronto') : chamadas({ functionCall: { name: 'a_receber', args: {} } })];
  await perguntar(page, 'teste');
  assert.equal(g.pedidos.length, 7);
  assert.deepEqual(g.pedidos.map(p => p.corpo.toolConfig?.functionCallingConfig.mode), [...Array(6).fill(undefined), 'NONE']);
  assert.match(await page.textContent('.msg.ia'), /pronto/);
  await g.fechar();
});
teste('Falha na conversa devolve a pergunta para a caixa', async () => {
  const { page, g } = await abrir('#/ia');
  g.respostas = ['sem-internet'];
  await perguntar(page, 'Como foi o mês?');
  assert.match(await page.textContent('.msg.ia'), /Sem internet/);
  assert.equal(await page.inputValue('#ia-pergunta'), 'Como foi o mês?');
  await g.fechar();
});

teste('Fechamento: contas, comparação, gráficos, olhinho e comentário protegido', async () => {
  const { page, g } = await abrir('#/fechamento');
  const kpis = async () => (await page.locator('.kpi').allTextContents()).map(limpo);
  // março em andamento (dia 20): fevereiro até dia 20 = OS 3 (75,00), nada recebido
  assert.deepEqual(await kpis(), ['Total das OSR$ 352,50▲ 370% que fev até dia 20', 'RecebidoR$ 269,95sem valor em fev até dia 20', 'Quantidade de OS3▲ 200% que fev até dia 20', 'Valor médio por OSR$ 117,50▲ 57% que fev até dia 20']);
  const t = limpo(await page.textContent('#app'));
  for (const re of [/melhor mês dos últimos 12/, /Ateliê da Jô foi 71% do total/, /Primeira OS de: (Ateliê da Jô, Aurora Íntima|Aurora Íntima, Ateliê da Jô)/, /em média 25 dias/, /R\$ 102,50 ainda estão a receber/, /Descontos no mês: -R\$ 10,00/]) assert.match(t, re);
  assert.equal(await page.locator('.g-col').count(), 12);
  await page.locator('.g-col').nth(9).click();
  assert.equal(limpo(await page.textContent('#dica')), 'R$ 19,95Janeiro 2026');
  await page.click('#btn-olho');
  assert.match(await page.locator('.g-eixo .dinheiro').first().evaluate(e => getComputedStyle(e).filter), /blur/);
  assert.match(await page.locator('#dica .dinheiro').evaluate(e => getComputedStyle(e).filter), /blur/);
  await page.click('#btn-olho');
  g.respostas = [texto('- **Cliente 4** puxou o mês, com R$ 250,00.')];
  await page.click('#comentar'); await page.waitForSelector('.msg-ia');
  assert.match(await page.textContent('.msg-ia'), /Ateliê da Jô puxou o mês/);
  assert.match(partes(g.pedidos[0])[0].text, /"cliente":"Cliente 4","total":250/);
  await page.click('#mes-ant');
  assert.deepEqual((await kpis()).slice(0, 1), ['Total das OSR$ 75,00▲ 276% que jan']);
  for (let i = 0; i < 15; i++) await page.click('#mes-ant'); // mês vazio não quebra
  assert.match((await kpis())[0], /R\$ 0,00/); assert.doesNotMatch(await page.textContent('#app'), /NaN|Infinity|undefined/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(await g.gravacoes(), []);
  await g.fechar();
});
teste('Cobrança: lista, mensagem, WhatsApp, texto padrão; nada vai para a IA', async () => {
  const { page, g } = await abrir('#/cobrar');
  assert.deepEqual((await page.locator('.lista .card .linha:first-child').allTextContents()).map(limpo), ['Confecções Aurora LtdaR$ 75,00', 'Malharia SulR$ 50,00', 'Aurora ÍntimaR$ 52,50']);
  await page.click('.card:has-text("Malharia Sul")');
  const msg = await page.inputValue('#cob-msg');
  assert.match(msg, /^Olá, Malharia Sul!/); assert.match(limpo(msg), /OS 0004 de 02\/03\/2026: Encaixe — R\$ 50,00.*Total: R\$ 50,00.*Pix: chave-da-gabi/);
  assert.doesNotMatch(msg, /SEGREDO|Banco Exemplo|\{|0002/);
  let u = new URL(await page.getAttribute('#cob-zap', 'href'));
  assert.equal(u.origin + u.pathname, 'https://wa.me/5547999112233'); assert.equal(u.searchParams.get('text'), msg);
  await page.fill('#cob-msg', 'oi & tchau?'); u = new URL(await page.getAttribute('#cob-zap', 'href')); assert.equal(u.searchParams.get('text'), 'oi & tchau?');
  await page.fill('#cob-tel', ''); assert.match(await page.getAttribute('#cob-zap', 'href'), /^https:\/\/wa\.me\/\?text=/);
  await page.click('.ia-mao summary'); await page.fill('#cob-modelo', 'Oi {cliente}: {total}'); await page.click('#cob-salvar');
  assert.equal(limpo(await page.inputValue('#cob-msg')), 'Oi Malharia Sul: R$ 50,00');
  const [w] = await g.gravacoes(); assert.equal(w.c, 'config'); assert.equal(w.dados.modeloCobranca, 'Oi {cliente}: {total}'); assert.equal(w.dados.pagamento, config.empresa.pagamento);
  await page.uncheck('#cob-os input'); assert.match(await page.textContent('#cob-aviso'), /Marque pelo menos uma/);
  await page.check('#cob-os input'); await page.evaluate(() => document.querySelector('#cob-zap').addEventListener('click', e => e.preventDefault()));
  await page.click('#cob-zap'); await page.click('#btn-voltar'); await page.waitForSelector('text=Mensagem aberta em 20/03/2026');
  assert.equal(g.pedidos.length, 0); assert.equal((await g.gravacoes()).length, 1);
  await g.fechar();
});
teste('Cobrança: Pix e telefones em formatos variados', async () => {
  const { page, g } = await abrir('#/resumo');
  const r = await page.evaluate(async () => {
    const C = await import('./js/calc.js');
    const m = p => C.mensagemCobranca('{pagamento}', { cliente: 'x', ordens: [], pagamento: p });
    return [m('Banco X\nPix: 123'), m('Dados\nChave Pix:\n123'), m('Conta 5 Banco Y'), m(''), ...['(47) 99911-2233', '047 3344-5566', '+55 47 99911-2233', '99911-2233', '(47) 99911-2233 / (47) 3333-4444', ''].map(t => { const w = C.linkWhatsApp(t, 'a'); return [w.numero, w.fixo]; })];
  });
  assert.deepEqual(r, ['Pix: 123', 'Chave Pix:\n123', 'Conta 5 Banco Y', '', ['5547999112233', false], ['554733445566', true], ['5547999112233', false], ['', false], ['5547999112233', false], ['', false]]);
  await g.fechar();
});

const reais = v => Number(String(v).replace(/[^\d,-]/g, '').replace(',', '.'));
const consultar = (page, nome, args) => page.evaluate(async ([n, a]) => { const IA = await import('./js/ia.js'); return IA.consultar(n, a, IA.criarFiltro()); }, [nome, args]);
teste('Cada função bate com a tela Resumo (histórica, nota em outro mês, pagamento em outro mês)', async () => {
  const { page, g } = await abrir('#/resumo', { celular: false });
  for (const mes of ['2025-11', '2026-01', '2026-02', '2026-03', '2026-04']) {
    await page.fill('#mes', mes); await page.dispatchEvent('#mes', 'change');
    const kpi = (await page.locator('.kpi .val').allTextContents()).map(reais);
    const nf = (await page.locator('.nf-resumo .nf-l b').allTextContents()).map(reais);
    const r = await consultar(page, 'resumo_mes', { mes }), f = await consultar(page, 'faturamento_ano', { ano: mes.slice(0, 4) }), ar = await consultar(page, 'a_receber', {});
    assert.deepEqual([r.quantidade, r.total, r.recebido, ar.valor_total], kpi, mes);
    assert.deepEqual([r.faturado_com_nota, r.faturado_sem_nota, f.total_com_nota, f.total_sem_nota], nf, mes);
    assert.equal(r.por_cliente.length, await page.locator('.secao:last-child .linha').count());
    for (const l of (await page.locator('.nf-tr:not(.th):not(.tot)').evaluateAll(e => e.map(x => [...x.children].map(y => y.textContent))))) {
      const m = f.meses.find(x => x.com_nota === reais(l[1]) && x.sem_nota === reais(l[2]) && x.total === reais(l[3])); assert.ok(m, l.join());
    }
    assert.equal(f.falta_para_o_limite, reais((await page.textContent('.mei-leg > .sub')).match(/falta (R\$\s[\d.,]+)/)[1]));
    const o = await consultar(page, 'ordens', { de: mes + '-01', ate: mes + '-31' }), s = await consultar(page, 'totais_por_servico', { de: mes + '-01', ate: mes + '-31' });
    assert.deepEqual([o.total_de_ordens, o.valor_total, s.valor_total], [r.quantidade, r.total, r.total]);
  }
  // valores conferidos à mão
  const mar = await consultar(page, 'resumo_mes', { mes: '2026-03' });
  assert.deepEqual([mar.quantidade, mar.total, mar.recebido, mar.faturado_com_nota, mar.faturado_sem_nota], [3, 352.5, 269.95, 50, 250]);
  const ar = await consultar(page, 'a_receber', {});
  assert.deepEqual(ar.ordens.map(o => [o.numero, o.dias_desde_a_data]), [[3, 38], [4, 18], [6, -8]]); // sem a histórica
  const s = await consultar(page, 'totais_por_servico', { de: '2026-01-01', ate: '2026-12-31' });
  assert.deepEqual(s.servicos[0], { servico: 'Modelagem', quantidade: 1, valor: 250 });
  assert.deepEqual(s.servicos.find(x => x.servico === 'Plotagem'), { servico: 'Plotagem', quantidade: 13, metragem: 20.7, valor: 72.45 });
  assert.deepEqual(s.servicos.find(x => /externo/.test(x.servico)), { servico: 'Serv. modelagem externo', horas: 2.5, valor: 75 });
  const q = async a => (await consultar(page, 'ordens', { de: '2025-01-01', ate: '2026-12-31', ...a })).ordens?.map(o => o.numero);
  assert.deepEqual(await q({ situacao: 'paga' }), [5, 2]); assert.deepEqual(await q({ situacao: 'a_receber' }), [6, 4, 3]);
  assert.deepEqual(await q({ nota: 'com' }), [6, 4, 2]); assert.deepEqual(await q({ busca: 'cem009' }), [2]);
  assert.deepEqual(await q({ cliente: 'aurora' }), [6, 3]); assert.deepEqual(await q({ cliente: 'Cliente 4' }), [5]);
  assert.match((await consultar(page, 'ordens', { de: '2026-01-01', ate: '2026-12-31', cliente: 'zebra' })).erro, /nenhum cliente/);
  await g.fechar();
});
teste('ordens: até 200, com o total de todas', async () => {
  const muitas = Object.fromEntries(Array.from({ length: 230 }, (_, i) => os(i + 1, '2026-03-01', 'c1', [it(servicos.s9, 1)])).map(o => [o.id, o]));
  const { page, g } = await abrir('#/resumo', { dados: { ...DADOS, ordens: muitas } });
  const r = await consultar(page, 'ordens', { de: '2026-03-01', ate: '2026-03-31' });
  assert.equal(r.ordens.length, 200); assert.equal(r.total_de_ordens, 230); assert.equal(r.valor_total, 3450); assert.match(r.aviso, /200.*230/);
  await g.fechar();
});
teste('Filtro de privacidade', async () => {
  const { page, g } = await abrir('#/resumo');
  const f = l => page.evaluate(async l => { const IA = await import('./js/ia.js'); return l.map(t => { const x = IA.criarFiltro(); const p = x.proteger(t); return [p, x.restaurar(p)]; }); }, l);
  const casos = [
    ['Malharia Sul Indústria Têxtil Ltda', 'Cliente 1'], ['malharia  sul', 'Cliente 1'], ['Malharia Sulista', 'Malharia Sulista'], ['amalharia sul', 'amalharia sul'],
    ['confeccoes aurora', 'Cliente 2'], ['Joana Pereira', 'Cliente 4'], ['JOANA PEREIRA 12345678909', 'Cliente 4 [dado 1]'], ['Aurora', 'Aurora'],
    ['cpf 123.456.789-09', 'cpf [dado 1]'], ['12345678909', '[dado 1]'], ['cnpj 11222333000181', '[dado 1]'], ['liga (47) 99911-2233.', 'liga ([dado 1].'], ['liga 47 9 9911 2233, ok', 'liga [dado 1], ok'],
    ['+55 47 3344-5566', '[dado 1]'], ['a@b.com, sim', '[dado 1], sim'], ['7f3e1c2a-1111-2222-3333-444455556666', '[dado 1]'], ['na Rua das Palmeiras, 450 - Galpão 2', 'na [dado 1]'], ['Rua Nova Trento 120, 3 plotagens', '[dado 1], 3 plotagens'],
    ['Pix: chave-da-gabi', '[dado 1]'], ['CEP 89010-100', 'CEP [dado 1]'],
    ['3 plotagens de 1,90 em 25/12/2026 e 10 em 2026-12-26', '3 plotagens de 1,90 em 25/12/2026 e 10 em 2026-12-26'], ['R$ 1.500,00 e 12.345.678,90, OS 0012, ref CEM009, tam 38 40 42 44', 'R$ 1.500,00 e 12.345.678,90, OS 0012, ref CEM009, tam 38 40 42 44'],
  ];
  const r = await f(casos.map(c => c[0]));
  assert.deepEqual(r.map(x => x[0]), casos.map(c => c[1]));
  r.forEach(([p, volta], i) => { if (!/^Cliente/.test(p)) assert.equal(volta, casos[i][0]); }); // no aparelho, volta como foi escrito
  await g.fechar();
});
teste('Sem chave: criar, editar e gerar PDF continuam iguais, e a IA explica como ativar', async () => {
  const { page, g } = await abrir('#/ordem/nova', { chave: false, celular: false });
  assert.equal(await page.locator('#ia-caixa').count(), 0);
  assert.match(await page.textContent('.ia-dica'), /Ativar a IA/);
  await page.fill('#f-cliente input', 'malharia'); await page.press('#f-cliente input', 'Enter');
  await page.fill('.i-serv input', 'encaixe'); await page.press('.i-serv input', 'Enter');
  await page.fill('.item [data-f=quant]', '1:30');
  assert.match(limpo(await page.textContent('#totais')), /R\$ 22,50/);
  await page.click('#pdf');
  const baixar = page.waitForEvent('download'); await page.click('[data-a=baixar]');
  assert.equal((await baixar).suggestedFilename(), 'OS_0007_Malharia_Sul.pdf');
  assert.deepEqual((await g.gravacoes())[0].dados.itens, [it(servicos.s9, 1.5)]);
  await page.goto(URL_APP + '#/ordem/o3'); await page.fill('.item [data-f=quant]', '4'); await page.click('#salvar');
  assert.equal((await g.gravacoes()).at(-1).dados.itens[0].quant, 4);
  await page.goto(URL_APP + '#/ia'); await page.waitForSelector('#ia-criar');
  assert.equal(g.pedidos.length, 0);
  await g.fechar();
});
teste('Ajustes: salvar, testar e apagar a chave; fora do backup', async () => {
  const { page, g } = await abrir('#/ajustes', { chave: false });
  await page.click('#ia-mao summary'); await page.fill('#ia-chave', 'abc'); await page.click('#ia-salvar'); assert.match(await page.textContent('#ia-status'), /não parece uma chave/);
  g.respostas = [texto('ok')];
  await page.fill('#ia-chave', ` ${CHAVE}\n`); await page.click('#ia-salvar');
  await page.waitForSelector('#ia-status:has-text("termina em 1234")');
  assert.equal(await page.inputValue('#ia-chave'), '');
  await page.click('#ia-testar'); await page.waitForSelector('#ia-status:has-text("Funcionando")');
  const d = page.waitForEvent('download'); await page.click('#b-exportar');
  assert.ok(!(await readFile(await (await d).path(), 'utf8')).includes(CHAVE));
  g.respostas = [erro(400, 'API key not valid.')]; await page.click('#ia-testar'); await page.waitForSelector('#ia-status:has-text("não é válida")');
  await page.click('#ia-apagar');
  assert.equal(await page.evaluate(() => localStorage.getItem('os-gemini-chave')), null);
  assert.deepEqual(await g.gravacoes(), []);
  await g.fechar();
});
const copiado = v => ({ content: `window.__copiado = ${JSON.stringify(v)}; Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => { if (window.__copiado === null) throw new Error('negado'); return window.__copiado; } } });` });
teste('Criar e colar a chave: ativa na própria tela; texto errado, recusa e sem permissão', async () => {
  const { page, g } = await abrir('#/ia', { chave: false, antes: copiado('oi, tudo bem?') });
  const guardada = () => page.evaluate(() => localStorage.getItem('os-gemini-chave'));
  assert.equal(await page.getAttribute('#ia-criar', 'href'), 'https://aistudio.google.com/apikey');
  await page.click('#ia-colar'); await page.waitForSelector('#ia-status:has-text("Não achei uma chave")');
  await page.evaluate(() => { window.__copiado = null; });
  await page.click('#ia-colar'); await page.waitForSelector('#ia-status:has-text("Segure o dedo")'); assert.ok(await page.isVisible('#ia-chave'));
  assert.equal(g.pedidos.length, 0); assert.equal(await guardada(), null);
  await page.evaluate(k => { window.__copiado = `Minha chave: ${k}\n`; }, CHAVE);
  g.respostas = [erro(400, 'API key not valid.')];
  await page.click('#ia-colar'); await page.waitForSelector('#ia-status:has-text("não aceitou")'); assert.equal(await guardada(), null);
  g.respostas = [texto('ok')];
  await page.click('#ia-colar'); await page.waitForSelector('#ia-pergunta'); assert.equal(await guardada(), CHAVE);
  await g.fechar();
});
teste('Trocar a chave por uma recusada mantém a antiga; sem internet, salva e avisa', async () => {
  const { page, g } = await abrir('#/ajustes');
  g.respostas = [erro(400, 'API key not valid.')];
  await page.click('#ia-mao summary'); await page.fill('#ia-chave', 'AIzaOutraOutraOutraOutraOutra'); await page.click('#ia-salvar');
  await page.waitForSelector('#ia-status:has-text("não aceitou")');
  assert.equal(await page.evaluate(() => localStorage.getItem('os-gemini-chave')), CHAVE);
  g.pedidos.length = 0; g.respostas = ['sem-internet'];
  await page.fill('#ia-chave', CHAVE); await page.click('#ia-salvar');
  await page.waitForSelector('#toast:has-text("foi salva, mas não consegui testar")');
  await g.fechar();
});
teste('Colar no app Android: usa o plugin; app antigo cai no campo à mão', async () => {
  const cap = nomes => ({ content: `window.Capacitor = { isNativePlatform: () => true, PluginHeaders: ${JSON.stringify(nomes.map(name => ({ name })))}, nativePromise: async p => p === 'Copiado' ? { texto: '${CHAVE}' } : { versionCode: 1, versionName: '1.1' } }; Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => { throw new Error('negado'); } } });` });
  let { page, g } = await abrir('#/ia', { chave: false, antes: cap(['Copiado']) });
  g.respostas = [texto('ok')]; await page.click('#ia-colar'); await page.waitForSelector('#ia-pergunta'); await g.fechar();
  ({ page, g } = await abrir('#/ia', { chave: false, antes: cap([]) }));
  await page.click('#ia-colar'); await page.waitForSelector('#ia-status:has-text("Segure o dedo")'); await g.fechar();
});
const VOZ = () => { window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { setTimeout(() => { this.onresult({ results: [[{ transcript: '1 encaixe' }]] }); this.onend(); }, 50); } stop() {} }; };
teste('Voz no navegador: na OS já interpreta; na conversa só preenche; sem suporte avisa', async () => {
  let { page, g } = await abrir('#/ordem/nova', { antes: VOZ });
  g.respostas = [texto({ itens: [{ codigo: '9', quantidade: 1 }] })];
  await page.click('#ia-mic'); await page.waitForSelector('#ia-avisos'); await g.fechar();
  ({ page, g } = await abrir('#/ia', { antes: VOZ }));
  await page.click('#ia-mic'); await page.waitForFunction(() => document.querySelector('#ia-pergunta').value === '1 encaixe');
  assert.equal(g.pedidos.length, 0); await g.fechar();
  ({ page, g } = await abrir('#/ia', { antes: () => { window.SpeechRecognition = window.webkitSpeechRecognition = undefined; } }));
  await page.click('#ia-mic'); await page.waitForSelector('#toast:has-text("não entende voz")'); await g.fechar();
});
teste('Voz no app Android: plugin, cancelar, app antigo; voltar não perde o que foi digitado', async () => {
  // Ao voltar da janela de voz o app procura versão nova: aqui sempre há uma, e ela não pode recarregar a tela
  const cap = (versao) => `const sw = new EventTarget(); sw.controller = {}; sw.register = async () => ({ update: async () => { sw.dispatchEvent(new Event('controllerchange')); } });
  Object.defineProperty(navigator, 'serviceWorker', { value: sw }); window.Capacitor = { isNativePlatform: () => true, PluginHeaders: ${versao === 'antigo' ? "[{name:'Emissor'}]" : "[{name:'Voz'}]"}, nativePromise: async (p, m) => {
    if (p === 'Voz') { document.dispatchEvent(new Event('visibilitychange')); await new Promise(r => setTimeout(r, 100)); document.dispatchEvent(new Event('visibilitychange')); return { texto: window.__fala }; }
    if (p === 'Atualizador') return { versionCode: 1, versionName: '1.1' }; return {}; } };`;
  let { page, g } = await abrir('#/ordem/nova', { antes: { content: cap() } });
  await page.fill('#f-obs', 'já digitado'); await page.fill('#ia-texto', 'para a Malharia Sul');
  await page.evaluate(() => { window.__fala = ''; }); await page.click('#ia-mic'); await page.waitForTimeout(250);
  assert.equal(await page.inputValue('#f-obs'), 'já digitado'); assert.equal(await page.inputValue('#ia-texto'), 'para a Malharia Sul');
  g.aceitar = false; await page.evaluate(() => { window.__fala = '1 encaixe'; }); await page.click('#ia-mic');
  await page.waitForFunction(() => document.querySelector('#ia-texto').value === 'para a Malharia Sul 1 encaixe');
  assert.equal(await page.inputValue('#f-obs'), 'já digitado'); assert.equal(g.pedidos.length, 0); await g.fechar();
  ({ page, g } = await abrir('#/ia', { antes: { content: cap('antigo') } }));
  await page.click('#ia-mic'); await page.waitForSelector('#toast:has-text("atualize o app Android")'); await g.fechar();
});

// Cada teste tem a própria aba isolada: rodam 4 por vez
let ruins = 0;
const fila = testes.filter(([nome]) => !process.argv[2] || nome.toLowerCase().includes(process.argv[2].toLowerCase()));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let t; (t = fila.shift());) {
    try { await t[1](); console.log('✔', t[0]); } catch (e) { ruins++; console.log('✘', t[0], '\n', e.stack.slice(0, 1500)); }
  }
}));
await navegador.close(); servidor.close();
console.log(ruins ? `${ruins} com falha` : 'Tudo certo');
process.exit(ruins ? 1 : 0);
