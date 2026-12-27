# Ordens de Serviço

App (site + aplicativo instalável) para criar ordens de serviço de modelagem, gerar o PDF
para o cliente e manter tudo sincronizado entre celular e computador.

- **Funciona no celular e no computador**: é um PWA. Abra o site e "instale" na tela inicial.
- **Funciona sem internet**: tudo fica salvo no aparelho e sincroniza quando a internet voltar.
- **PDF no próprio aparelho**: no celular abre o compartilhar (WhatsApp, e-mail…); no computador abre ou baixa.
- **Login com Google**: só os e-mails autorizados nas regras do Firestore acessam os dados.
- **Dados no Firebase (Firestore)**, sincronizados em tempo real entre todos os aparelhos.
  Este repositório só tem o código; nenhum dado de cliente fica aqui.

## Como os valores são calculados (igual à planilha antiga)

| Serviço | Total do item |
|---|---|
| Com **valor por metro** (ex.: Plotagem) | quantidade × faixa × valor metro |
| **Por hora** (ex.: Serv. modelagem externo) | horas × valor hora (pode digitar `1:30`) |
| Demais | quantidade × valor unitário |

Os preços vêm do cadastro de serviços (Ajustes → Serviços e preços) e podem ser alterados em cada OS.

## IA (opcional)

Com uma chave grátis do Gemini (em **Ajustes → 🤖 IA**: *Criar chave grátis* abre o site do Google, *Colar e ativar* salva e testa), dá para montar uma OS falando ou escrevendo
(ela abre preenchida para conferir; nada é gravado antes de tocar em Salvar) e fazer perguntas sobre as ordens
em **Resumo → Perguntar para a IA**. A IA só entende e consulta: quem faz as contas é o app.

A chave fica só no `localStorage` do aparelho: não vai para o Firestore, o backup nem este repositório.

| Vai para o Google | Nunca vai |
|---|---|
| o texto falado ou escrito, já filtrado | nome, CNPJ/CPF, endereço, telefone e e-mail dos clientes cadastrados |
| serviços e preços do cadastro | anotações internas |
| das OS consultadas: número, serviços, complementos e observações (filtrados), quantidades, valores, datas e situação | Pix, dados de pagamento e dados da empresa |
| | quem criou ou alterou cada registro |

O cliente vai como `Cliente <código>` e o nome só volta na tela. O filtro reconhece os nomes cadastrados e os formatos
de documento, telefone, e-mail, CEP e endereço; um nome pela metade ou de quem não está no cadastro vai como foi escrito.
No plano grátis, o Google pode usar o que recebe para melhorar os produtos dele.

No **Fechamento do mês**, o comentário da IA é opcional e leva só os totais, com os clientes como código.
A **cobrança** (Resumo → Cobrar) não usa a IA: a mensagem é montada no aparelho e aberta no WhatsApp para conferir e enviar.

## Publicar (GitHub Pages)

1. No GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   branch `main`, pasta `/ (root)`. Salvar.
2. Em ~1 minuto o app fica em `https://<usuario>.github.io/os-app/`.

## Configurar o Firebase (uma vez)

1. Em <https://console.firebase.google.com> crie um projeto (o Google Analytics pode ficar desligado).
2. **Authentication → Começar → Google → Ativar**. Em *Configurações → Domínios autorizados*,
   adicione `<usuario>.github.io`.
3. **Firestore Database → Criar banco de dados** (local `southamerica-east1`, modo produção).
   Na aba **Regras**, cole as regras com a lista de e-mails autorizados e publique.
   (As regras não ficam neste repositório para não expor os e-mails.)
4. **Configurações do projeto → Seus apps → Web (`</>`)**: registre o app e copie o
   `firebaseConfig` para `js/firebase-config.js`.

Os valores do `firebaseConfig` não são secretos; quem protege os dados são as regras do Firestore.

## Estrutura

```
index.html            tela principal
css/app.css           visual
js/app.js             telas (ordens, clientes, serviços, resumo, ajustes)
js/store.js           dados (Firebase), login e modo offline
js/firebase-config.js configuração do projeto Firebase
js/calc.js            cálculos e formatação
js/pdf.js             geração do PDF
js/ia.js              IA (Gemini): montar OS por texto/voz, perguntas, filtro de privacidade
js/graficos.js        gráficos do fechamento do mês e da cobrança (HTML, sem biblioteca)
js/nativo.js          ponte com o app Android (voz, biometria, compartilhar, atualização)
app-android/          app Android (Capacitor); o GitHub Actions compila e publica em Releases
testes/               testes no navegador (Playwright), com dados de exemplo
sw.js                 funcionamento offline (aumente VERSAO ao publicar mudanças)
vendor/               Firebase (empacotado), jsPDF e jsPDF-AutoTable
```

Sem build: são arquivos estáticos. Para testar localmente: `python3 -m http.server` e abrir
`http://localhost:8000`.

Testes da IA (precisa do Playwright instalado): `node testes/ia.mjs`. O login, o banco e o Gemini são simulados;
nenhum dado real é usado.
