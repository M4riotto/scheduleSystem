# ClientDesk

Sistema para gerenciar seus clientes: **empresas → vários projetos**, link e valor combinado, contratos com assinatura eletrônica, faturas pagas pela **InfinitePay**, cobrança automática toda manhã, **Área do Cliente** com chamados (protocolo `CH-XXXXXX`), avisos no **WhatsApp**, monitoramento dos links e prazo de atendimento.

```
schedule/
├── web/              → Next.js 16 (Vercel)
├── bot/              → Bot de WhatsApp (Baileys, Discloud) — 4 rotas, sem Express
└── cron-dispatcher/  → bloco para colar no clients.json do seu cron-dispatcher
```

## 1. Banco de dados

Crie um banco **novo** no Neon (não use o do KronoFit: o `db push` apagaria as tabelas dele).
Coloque a URL em `web/.env` → `DATABASE_URL` e rode:

```bash
cd web
npm install
npm run db:push
ADMIN_EMAIL=voce@email.com ADMIN_PASSWORD='SenhaForte123' ADMIN_NAME='Seu Nome' npm run db:seed
npm run dev
```

> No PowerShell: `$env:ADMIN_EMAIL="..."; $env:ADMIN_PASSWORD="..."; npm run db:seed` (ou preencha ADMIN_* no `.env`).

Acesse http://localhost:3000 → login → **/painel**.

## 2. Bot de WhatsApp

```bash
cd bot
npm install
npm start
```

Abra **Painel → WhatsApp** e leia o QR Code. O `SECRET_TOKEN` do bot é o `WHATSAPP_SECRET_TOKEN` do Next (os dois `.env` já saem iguais).

| Rota | Acesso | Função |
|---|---|---|
| `GET /health` | público | status simples |
| `GET /api/status` | `X-API-KEY` | conectado? número, QR Code (data URL) |
| `POST /api/send` | `X-API-KEY` | `{ phone, message }` |
| `POST /api/reset` | `X-API-KEY` | desconecta e gera novo QR |

Segurança: token só pelo header (comparação em tempo constante), **CORS pelo `.env` (`CORS_ORIGINS`)**, limite por IP, corpo máx. 64 KB, fila de envio com intervalo, validação de telefone/mensagem.

**Discloud:** envie a pasta `bot` em .zip **sem** `node_modules` e `auth` (já estão no `.discloudignore`). Ajuste `ID` no `discloud.config` (subdomínio) e as variáveis do `.env`. A URL final (`https://ID.discloud.app`) vai em `WHATSAPP_BOT_URL` do Next.

## 3. Automações (cron)

| Job | Quando | O que faz |
|---|---|---|
| `daily` | 07:00 | gera faturas recorrentes, marca vencidas, régua de cobrança (D-3, D0, D+1, D+5), suspende após N dias, avisa contratos vencendo, limpa dados antigos, manda resumo para você |
| `monitor` | a cada 5 min | verifica os links dos projetos; avisa queda/retorno |
| `sla` | de hora em hora | avisa chamados sem resposta perto do prazo / atrasados |

- `ENABLE_INTERNAL_CRON=true` → o próprio Next agenda (use local).
- `ENABLE_INTERNAL_CRON=false` → desligado; quem chama é o **cron-dispatcher** (use na Vercel).

Cole `cron-dispatcher/clientdesk.client.json` dentro do array do `clients.json` do seu dispatcher, trocando `baseUrl` e `token` (= `CRON_SECRET_TOKEN`). O dispatcher já envia o header `X-API-KEY`; a rota **não** aceita token pela URL.

Teste manual: `curl -X POST -H "X-API-KEY: $CRON_SECRET_TOKEN" "http://localhost:3000/api/cron/trigger?job=daily&force=1"`
Execuções ficam em **Painel → Automações** (e há botão "Rodar agora").

## 4. Deploy na Vercel

1. Importe o repositório, **Root Directory = `web`**.
2. Cadastre todas as variáveis do `web/.env` (com as URLs de produção):
   - `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` = `https://seu-dominio`
   - `INFINITEPAY_REDIRECT_URL` e `INFINITEPAY_WEBHOOK_URL` podem ficar vazios: são montados a partir de `NEXT_PUBLIC_APP_URL` (o `?secret=` do webhook é adicionado sozinho). O webhook só funciona com URL pública (não funciona em localhost).
   - `ENABLE_INTERNAL_CRON=false`
   - `WHATSAPP_BOT_URL` = URL da Discloud
3. Deploy. Depois rode `npm run db:push` e `npm run db:seed` apontando para o banco de produção.

## 5. Fluxo do dia a dia

1. **Clientes → Novo cliente**: empresa + **responsável** (nome, WhatsApp, e-mail de login — vazios herdam os dados da empresa). Ao salvar, o login é criado e o cliente recebe **e-mail + WhatsApp** com a senha temporária e o link da Área do Cliente. (Outros contatos: botão da chave na lista de contatos.)
2. **Projetos**: link, valor, ciclo (mensal/trimestral/…), dia de vencimento, prazo de atendimento, monitorar link.
3. **Contratos**: suba o PDF → o cliente recebe aviso → assina na Área do Cliente (desenho + código de 6 dígitos no WhatsApp) → o PDF ganha uma página de termo com hash SHA-256, IP e data. Qualquer pessoa confere em `/verificar?codigo=CTR-XXXXXX`.
4. **Faturas** são geradas sozinhas (7 dias antes do vencimento) ou à mão. Toda fatura nova já gera o **link da InfinitePay** e vai **direto para o WhatsApp e o e-mail do cliente** ("Nova fatura disponível"); depois a régua lembra em D-3, D0, D+1, D+5 (no máximo 1 aviso por dia). O link carrega o código da fatura: quando o cliente paga, o **webhook confirma na InfinitePay e dá baixa sozinho**, e o cliente recebe a confirmação. Sem contato cadastrado, a cobrança vai para o telefone/e-mail da empresa.
5. **Chamados**: o cliente abre pela Área do Cliente; você recebe no WhatsApp; cada resposta/mudança de status avisa o cliente. Busque qualquer protocolo (`CH-`, `FAT-`, `CTR-`, `PRJ-`) na busca do topo.

## Segurança

- Better Auth: sessão de 7 dias, cookies seguros, **rate limit no banco** (login 5/min, recuperação 3/5 min), cadastro público bloqueado.
- Todas as server actions checam papel **no banco** (`requireAdmin` / `requireClient`); o cliente só enxerga registros da própria empresa.
- Validação com **Zod** em tudo (CPF/CNPJ com dígito verificador, telefone, valores, URLs http/https).
- Arquivos privados no Cloudinary, entregues por rota que checa permissão (link assinado de 5 min); tipo real do arquivo conferido pelos bytes.
- Webhook InfinitePay: secret obrigatório, comparação em tempo constante, pagamento confirmado na API e valor conferido; baixa idempotente.
- Monitoramento bloqueia IPs internos (anti-SSRF). Headers: CSP, HSTS, X-Frame-Options, nosniff.
