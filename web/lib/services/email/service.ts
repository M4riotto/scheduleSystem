import "server-only";
import nodemailer from "nodemailer";
import { APP_CONFIG } from "@/lib/config/app";
import { env } from "@/lib/env";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

let transporter: nodemailer.Transporter | null | undefined;
function getTransporter() {
  if (transporter !== undefined) return transporter;
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_PORT } = env();
  transporter =
    SMTP_HOST && SMTP_USER && SMTP_PASS
      ? nodemailer.createTransport({
          host: SMTP_HOST,
          port: SMTP_PORT,
          secure: SMTP_PORT === 465,
          auth: { user: SMTP_USER, pass: SMTP_PASS },
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
        })
      : null;
  return transporter;
}

const BRAND = "#1d4ed8"; // azul corporativo da marca

function button(href: string, label: string) {
  return `<a href="${escapeHtml(href)}" style="display:inline-block;background:${BRAND};color:#fff;padding:13px 22px;border-radius:10px;text-decoration:none;font-weight:bold">${escapeHtml(label)}</a>`;
}

function row(label: string, value: string) {
  return `<tr><td style="padding:6px 0;color:#71717a;font-size:13px">${escapeHtml(label)}</td><td style="padding:6px 0;text-align:right;font-weight:bold;font-size:14px">${escapeHtml(value)}</td></tr>`;
}

function layout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f0eee9;font-family:Arial,Helvetica,sans-serif;color:#18181b">
<div style="max-width:560px;margin:0 auto">
<p style="margin:0 0 16px"><img src="${APP_CONFIG.url}/brand/logo-email.png" width="168" height="32" alt="${escapeHtml(APP_CONFIG.name)}" style="display:block;border:0"></p>
<div style="background:#fff;border-radius:16px;padding:28px;border:1px solid #e2dfd7;border-top:4px solid ${BRAND}">
<h1 style="font-size:20px;margin:0 0 16px;color:#1b2433">${escapeHtml(title)}</h1>
${bodyHtml}
</div>
<p style="color:#5c6370;font-size:12px;margin-top:16px;text-align:center">Mensagem automática — não responda este e-mail.${APP_CONFIG.supportEmail ? ` Dúvidas: ${escapeHtml(APP_CONFIG.supportEmail)}` : ""}</p>
</div></body></html>`;
}

async function send(to: string, subject: string, html: string, text: string) {
  const mailer = getTransporter();
  if (!mailer) {
    console.warn(`[email] SMTP não configurado. E-mail "${subject}" não enviado.`);
    return { success: false as const, error: "SMTP não configurado" };
  }
  try {
    await mailer.sendMail({
      from: env().SMTP_FROM || `"${APP_CONFIG.name}" <${env().SMTP_USER}>`,
      to,
      subject,
      html,
      text,
    });
    return { success: true as const };
  } catch (error) {
    console.error("[email] Falha ao enviar:", error);
    return { success: false as const, error: "Falha no envio" };
  }
}

export const emailService = {
  sendPasswordResetEmail(input: { name: string; email: string; resetUrl: string }) {
    const html = layout(
      "Redefinição de senha",
      `<p>Olá, <strong>${escapeHtml(input.name)}</strong>.</p>
       <p>Recebemos um pedido para redefinir sua senha. O link vale por 1 hora.</p>
       <p><a href="${escapeHtml(input.resetUrl)}" style="display:inline-block;background:#1d4ed8;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Redefinir senha</a></p>
       <p style="font-size:12px;color:#71717a">Se não foi você, ignore este e-mail.</p>`,
    );
    return send(input.email, `Redefinição de senha — ${APP_CONFIG.name}`, html,
      `Redefina sua senha (válido por 1 hora): ${input.resetUrl}`);
  },

  sendAccessEmail(input: { name: string; email: string; companyName: string; temporaryPassword: string }) {
    const loginUrl = `${APP_CONFIG.url}/login`;
    const html = layout(
      "Seu acesso à Área do Cliente",
      `<p>Olá, <strong>${escapeHtml(input.name)}</strong>!</p>
       <p>Seu acesso à Área do Cliente${input.companyName ? ` de <strong>${escapeHtml(input.companyName)}</strong>` : ""} foi criado. Por lá você acompanha seus projetos, paga faturas, assina contratos e abre chamados.</p>
       <table style="width:100%;border-collapse:collapse;margin:18px 0;background:#eef3fd;border-radius:10px;padding:8px 14px;display:block">
         <tr><td style="padding:6px 0;color:#71717a;font-size:13px;width:140px">E-mail</td><td style="padding:6px 0;font-weight:bold">${escapeHtml(input.email)}</td></tr>
         <tr><td style="padding:6px 0;color:#71717a;font-size:13px">Senha temporária</td><td style="padding:6px 0;font-family:monospace;font-size:17px;font-weight:bold;letter-spacing:1px">${escapeHtml(input.temporaryPassword)}</td></tr>
       </table>
       <p style="margin:24px 0">${button(loginUrl, "Acessar a Área do Cliente")}</p>
       <p style="font-size:13px;color:#52525b">Link: <a href="${escapeHtml(loginUrl)}" style="color:${BRAND}">${escapeHtml(loginUrl)}</a></p>
       <p style="font-size:12px;color:#71717a">Por segurança, troque a senha no primeiro acesso em “Esqueci minha senha”.</p>`,
    );
    return send(input.email, `Seu acesso à Área do Cliente — ${APP_CONFIG.name}`, html,
      `Olá, ${input.name}! Seu acesso foi criado.\nE-mail: ${input.email}\nSenha temporária: ${input.temporaryPassword}\nAcesse: ${loginUrl}`);
  },

  sendInvoiceEmail(input: {
    to: string;
    name: string;
    title: string;
    intro: string;
    code: string;
    description: string;
    amount: string;
    dueDate: string;
    payUrl: string;
  }) {
    const html = layout(
      input.title,
      `<p>Olá, <strong>${escapeHtml(input.name)}</strong>!</p>
       <p>${escapeHtml(input.intro)}</p>
       <table style="width:100%;border-collapse:collapse;margin:18px 0">
         ${row("Fatura", input.code)}${row("Descrição", input.description)}${row("Vencimento", input.dueDate)}${row("Valor", input.amount)}
       </table>
       <p style="margin:24px 0">${button(input.payUrl, "Pagar com Pix ou cartão")}</p>
       <p style="font-size:12px;color:#71717a">Pagamento processado pela InfinitePay. A baixa é automática e você recebe a confirmação no WhatsApp.</p>`,
    );
    return send(input.to, `${input.title}: ${input.code} — ${input.amount}`, html,
      `${input.intro}\nFatura ${input.code} — ${input.description}\nValor: ${input.amount}\nVencimento: ${input.dueDate}\nPagar: ${input.payUrl}`);
  },
};
