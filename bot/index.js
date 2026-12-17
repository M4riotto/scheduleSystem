/**
 * ClientDesk — Bot de WhatsApp (Baileys)
 *
 * Rotas:
 *   GET  /health        público  → { status, ready }
 *   GET  /api/status    privado  → { ready, phone, qrDataUrl }
 *   POST /api/send      privado  → { phone, message } → { success }
 *   POST /api/reset     privado  → desconecta e gera novo QR
 *
 * Privado = header X-API-KEY igual a SECRET_TOKEN (comparação em tempo constante).
 * Sem express/axios/cors: só node:http, para caber folgado na Discloud.
 */
"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

try { process.loadEnvFile(path.join(__dirname, ".env")); } catch { /* sem .env: usa as variáveis do ambiente */ }

const pino = require("pino");
const QRCode = require("qrcode");
const {
  default: makeWASocket,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  DisconnectReason,
  Browsers,
} = require("@whiskeysockets/baileys");

// ===================== Configuração =====================
const PORT = Number(process.env.PORT) || 8080;
const SECRET_TOKEN = (process.env.SECRET_TOKEN || "").trim();
const CORS_ORIGINS = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const AUTH_DIR = path.resolve(__dirname, process.env.AUTH_DIR || "auth");
const SEND_DELAY_MS = Math.max(Number(process.env.SEND_DELAY_MS) || 1200, 300);
const RATE_LIMIT_PER_MIN = Math.max(Number(process.env.RATE_LIMIT_PER_MIN) || 120, 10);
const MAX_BODY_BYTES = 64 * 1024;
const MAX_MESSAGE_CHARS = 4000;
const MAX_QUEUE = 300;
const LOG_LEVEL = process.env.LOG_LEVEL || "warn";

if (SECRET_TOKEN.length < 24) {
  console.error("❌ Defina SECRET_TOKEN no .env com pelo menos 24 caracteres (o mesmo WHATSAPP_SECRET_TOKEN do Next).");
  process.exit(1);
}

const logger = pino({ level: LOG_LEVEL });
const baileysLogger = pino({ level: "silent" });

// ===================== Sessão do WhatsApp =====================
const session = {
  sock: null,
  ready: false,
  qr: null,
  qrDataUrl: null,
  phone: null,
  reconnectTimer: null,
  resetting: false,
  attempts: 0,
};

async function startWhatsapp() {
  clearTimeout(session.reconnectTimer);
  session.reconnectTimer = null;

  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);

    let version;
    try {
      ({ version } = await fetchLatestBaileysVersion());
    } catch { /* usa a versão embutida da biblioteca */ }

    const sock = makeWASocket({
      ...(version ? { version } : {}),
      logger: baileysLogger,
      auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, baileysLogger) },
      printQRInTerminal: false,
      browser: Browsers.appropriate("Chrome"),
      syncFullHistory: false,
      markOnlineOnConnect: false,
      generateHighQualityLinkPreview: false,
      shouldSyncHistoryMessage: () => false,
      getMessage: async () => undefined,
    });
    session.sock = sock;

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
      if (qr) {
        session.ready = false;
        session.qr = qr;
        session.qrDataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 300 }).catch(() => null);
        console.log("📲 Novo QR Code gerado — leia pelo painel (WhatsApp → Aparelhos conectados).");
      }

      if (connection === "open") {
        session.ready = true;
        session.qr = null;
        session.qrDataUrl = null;
        session.attempts = 0;
        session.phone = sock.user?.id ? sock.user.id.split(":")[0].split("@")[0] : null;
        console.log(`✅ WhatsApp conectado: ${session.phone ?? "?"}`);
      }

      if (connection === "close") {
        session.ready = false;
        const statusCode = Number(lastDisconnect?.error?.output?.statusCode || 0);
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        console.log(`⚠️ WhatsApp desconectado (código ${statusCode}).`);

        if (loggedOut) {
          session.phone = null;
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        }
        if (!session.resetting) scheduleReconnect(loggedOut ? 1000 : undefined);
      }
    });
  } catch (error) {
    console.error("❌ Erro ao iniciar o WhatsApp:", error.message);
    session.ready = false;
    if (!session.resetting) scheduleReconnect();
  }
}

/** Reconexão com espera crescente (3s, 6s, 12s … até 60s) */
function scheduleReconnect(fixedDelay) {
  clearTimeout(session.reconnectTimer);
  session.attempts += 1;
  const delay = fixedDelay ?? Math.min(3000 * 2 ** Math.min(session.attempts - 1, 5), 60_000);
  session.reconnectTimer = setTimeout(startWhatsapp, delay);
}

async function resetWhatsapp() {
  session.resetting = true;
  clearTimeout(session.reconnectTimer);
  try {
    if (session.sock) {
      await session.sock.logout().catch(() => {});
      session.sock.end?.(undefined);
    }
  } catch { /* ignora */ }
  session.sock = null;
  session.ready = false;
  session.qr = null;
  session.qrDataUrl = null;
  session.phone = null;
  fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  session.resetting = false;
  session.attempts = 0;
  setTimeout(startWhatsapp, 1000);
}

// ===================== Envio (fila serial) =====================
/** "11999998888" / "+55 (11) 99999-8888" → "5511999998888@s.whatsapp.net" */
function toJid(phone) {
  let digits = String(phone || "").replace(/\D/g, "").replace(/^0+/, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (digits.length < 12 || digits.length > 13) return null;
  return `${digits}@s.whatsapp.net`;
}

const queue = [];
let draining = false;

function enqueueSend(jid, text) {
  return new Promise((resolve) => {
    if (queue.length >= MAX_QUEUE) return resolve({ success: false, error: "Fila cheia, tente novamente." });
    queue.push({ jid, text, resolve });
    void drain();
  });
}

async function drain() {
  if (draining) return;
  draining = true;
  while (queue.length) {
    const job = queue.shift();
    job.resolve(await deliver(job.jid, job.text));
    if (queue.length) await new Promise((r) => setTimeout(r, SEND_DELAY_MS));
  }
  draining = false;
}

async function deliver(jid, text) {
  if (!session.ready || !session.sock) return { success: false, error: "WhatsApp desconectado" };
  try {
    const [check] = await withTimeout(session.sock.onWhatsApp(jid.split("@")[0]), 10_000).catch(() => []);
    if (check && check.exists === false) return { success: false, error: "Número não tem WhatsApp" };
    const target = check?.jid || jid;
    await withTimeout(session.sock.sendMessage(target, { text }), 20_000);
    return { success: true };
  } catch (error) {
    logger.warn({ err: error.message }, "falha no envio");
    return { success: false, error: "Falha ao enviar a mensagem" };
  }
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), ms); }),
  ]).finally(() => clearTimeout(timer));
}

// ===================== HTTP =====================
const tokenHash = crypto.createHash("sha256").update(SECRET_TOKEN).digest();
function isAuthorized(req) {
  const received = req.headers["x-api-key"];
  if (typeof received !== "string" || !received) return false;
  const receivedHash = crypto.createHash("sha256").update(received.trim()).digest();
  return crypto.timingSafeEqual(receivedHash, tokenHash);
}

// Limite por IP (janela de 1 minuto) — protege contra força bruta no token
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now - entry.start > 60_000) {
    hits.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT_PER_MIN;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of hits) if (now - entry.start > 60_000) hits.delete(ip);
}, 60_000).unref();

function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  return (typeof forwarded === "string" && forwarded.split(",")[0].trim()) || req.socket.remoteAddress || "?";
}

function applyCors(req, res) {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin.replace(/\/+$/, "") : "";
  if (origin && (CORS_ORIGINS.includes("*") || CORS_ORIGINS.includes(origin))) {
    res.setHeader("Access-Control-Allow-Origin", CORS_ORIGINS.includes("*") ? "*" : origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-API-KEY");
    res.setHeader("Access-Control-Max-Age", "600");
  }
  return Boolean(origin) && !CORS_ORIGINS.includes("*") && !CORS_ORIGINS.includes(origin);
}

function send(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const type = String(req.headers["content-type"] || "");
    if (!type.includes("application/json")) return reject(Object.assign(new Error("Content-Type deve ser application/json"), { status: 415 }));
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on("data", (chunk) => {
      if (tooLarge) return; // descarta o resto sem guardar na memória
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        reject(Object.assign(new Error("Corpo muito grande"), { status: 413 }));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) return;
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error("JSON inválido"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  const route = `${req.method} ${url.pathname.replace(/\/+$/, "") || "/"}`;

  const blockedOrigin = applyCors(req, res);
  if (req.method === "OPTIONS") {
    res.writeHead(blockedOrigin ? 403 : 204);
    return res.end();
  }

  if (route === "GET /health" || route === "GET /") {
    return send(res, 200, { status: "ok", ready: session.ready });
  }

  if (rateLimited(clientIp(req))) return send(res, 429, { success: false, error: "Muitas requisições" });
  if (blockedOrigin) return send(res, 403, { success: false, error: "Origem não permitida" });
  if (!isAuthorized(req)) return send(res, 401, { success: false, error: "Não autorizado" });

  try {
    switch (route) {
      case "GET /api/status":
        return send(res, 200, { ready: session.ready, phone: session.phone, qrDataUrl: session.ready ? null : session.qrDataUrl });

      case "POST /api/send": {
        const body = await readJson(req);
        const jid = toJid(body.phone);
        const message = typeof body.message === "string" ? body.message.trim() : "";
        if (!jid) return send(res, 400, { success: false, error: "Telefone inválido" });
        if (!message || message.length > MAX_MESSAGE_CHARS) {
          return send(res, 400, { success: false, error: `Mensagem vazia ou acima de ${MAX_MESSAGE_CHARS} caracteres` });
        }
        if (!session.ready) return send(res, 503, { success: false, error: "WhatsApp desconectado" });
        const result = await enqueueSend(jid, message);
        return send(res, result.success ? 200 : 502, result);
      }

      case "POST /api/reset":
        await resetWhatsapp();
        return send(res, 200, { success: true });

      default:
        return send(res, 404, { success: false, error: "Rota não encontrada" });
    }
  } catch (error) {
    return send(res, error.status || 500, { success: false, error: error.status ? error.message : "Erro interno" });
  }
});

server.requestTimeout = 60_000;
server.headersTimeout = 15_000;
server.listen(PORT, () => {
  console.log(`🤖 Bot ouvindo na porta ${PORT} · CORS: ${CORS_ORIGINS.length ? CORS_ORIGINS.join(", ") : "desligado (só servidor→servidor)"}`);
  void startWhatsapp();
});

function shutdown() {
  console.log("Encerrando…");
  server.close();
  try { session.sock?.end?.(undefined); } catch { /* ignora */ }
  setTimeout(() => process.exit(0), 500).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
process.on("unhandledRejection", (error) => logger.error({ err: String(error) }, "unhandledRejection"));
