# Ordens de Serviço

App (site + aplicativo instalável) para criar ordens de serviço de modelagem, gerar o PDF
para o cliente e manter tudo sincronizado entre celular e computador.

- **Funciona no celular e no computador**: é um PWA. Abra o site e "instale" na tela inicial.
- **Funciona sem internet**: tudo fica salvo no aparelho e sincroniza quando a internet voltar.
- **PDF no próprio aparelho**: no celular abre o compartilhar (WhatsApp, e-mail…); no computador abre ou baixa.
- **Sincronização com GitHub**: cada cliente, serviço e OS vira um arquivo JSON num repositório
  **privado** (`os-dados`). Este repositório (`os-app`) só tem o código, nenhum dado de cliente.

## Como os valores são calculados (igual à planilha antiga)

| Serviço | Total do item |
|---|---|
| Com **valor por metro** (ex.: Plotagem) | quantidade × faixa × valor metro |
| **Por hora** (ex.: Serv. modelagem externo) | horas × valor hora (pode digitar `1:30`) |
| Demais | quantidade × valor unitário |

Os preços vêm do cadastro de serviços (Ajustes → Serviços e preços) e podem ser alterados em cada OS.

## Publicar (GitHub Pages)

1. No GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   branch `main`, pasta `/ (root)`. Salvar.
2. Em ~1 minuto o app fica em `https://<usuario>.github.io/os-app/`.

## Conectar ao repositório de dados

No app: **Ajustes → Sincronização com o GitHub**. Crie um token *fine-grained* em
<https://github.com/settings/personal-access-tokens/new>:

- *Repository access*: **Only select repositories** → `os-dados`
- *Permissions → Repository permissions → Contents*: **Read and write**

Cole o token em cada aparelho (celular e computador). O token fica salvo só naquele aparelho.
Quando o token vencer, gere outro e cole de novo.

## Estrutura

```
index.html            tela principal
css/app.css           visual
js/app.js             telas (ordens, clientes, serviços, resumo, ajustes)
js/store.js           dados salvos no aparelho
js/sync.js            sincronização com o GitHub
js/calc.js            cálculos e formatação
js/pdf.js             geração do PDF
sw.js                 funcionamento offline (aumente VERSAO ao publicar mudanças)
vendor/               jsPDF e jsPDF-AutoTable (geração de PDF)
```

Sem build: são arquivos estáticos. Para testar localmente: `python3 -m http.server` e abrir
`http://localhost:8000`.
