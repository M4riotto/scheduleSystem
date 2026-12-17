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

function layout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,sans-serif;color:#18181b">
<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;border:1px solid #e4e4e7">
<p style="font-weight:bold;font-size:18px;margin:0 0 20px">${escapeHtml(APP_CONFIG.name)}</p>
${bodyHtml}
<p style="color:#71717a;font-size:12px;margin-top:28px">Mensagem automática — não responda este e-mail.</p>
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
       <p><a href="${escapeHtml(input.resetUrl)}" style="display:inline-block;background:#18181b;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Redefinir senha</a></p>
       <p style="font-size:12px;color:#71717a">Se não foi você, ignore este e-mail.</p>`,
    );
    return send(input.email, `Redefinição de senha — ${APP_CONFIG.name}`, html,
      `Redefina sua senha (válido por 1 hora): ${input.resetUrl}`);
  },

  sendAccessEmail(input: { name: string; email: string; temporaryPassword: string }) {
    const loginUrl = `${APP_CONFIG.url}/login`;
    const html = layout(
      "Seu acesso à Área do Cliente",
      `<p>Olá, <strong>${escapeHtml(input.name)}</strong>! Seu acesso à Área do Cliente foi liberado.</p>
       <p>E-mail: <strong>${escapeHtml(input.email)}</strong><br>Senha temporária: <code style="font-size:16px">${escapeHtml(input.temporaryPassword)}</code></p>
       <p><a href="${loginUrl}" style="display:inline-block;background:#18181b;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Acessar</a></p>
       <p style="font-size:12px;color:#71717a">Troque a senha no primeiro acesso, em "Esqueci minha senha".</p>`,
    );
    return send(input.email, `Seu acesso — ${APP_CONFIG.name}`, html,
      `Acesso liberado. E-mail: ${input.email} | Senha temporária: ${input.temporaryPassword} | ${loginUrl}`);
  },
};
