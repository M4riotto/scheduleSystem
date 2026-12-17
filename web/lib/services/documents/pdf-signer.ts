import "server-only";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

export interface StampParams {
  originalPdf: Buffer;
  signaturePng: Buffer;
  documentCode: string;
  documentTitle: string;
  signerName: string;
  signerDocument?: string | null;
  signerEmail: string;
  signerPhone?: string | null;
  signedAt: Date;
  ip?: string | null;
  userAgent?: string | null;
  sha256Original: string;
  otpVerified: boolean;
  appName: string;
  verifyUrl: string;
}

/** Quebra um texto longo (ex.: hash) em pedaços que cabem na largura */
function chunk(text: string, size: number): string[] {
  const parts: string[] = [];
  for (let index = 0; index < text.length; index += size) parts.push(text.slice(index, index + size));
  return parts;
}

/** pdf-lib (Helvetica) não desenha caracteres fora do WinAnsi: remove o que não for suportado */
function safe(text: string): string {
  return text.replace(/[^\x20-\x7E -ÿ]/g, "");
}

/**
 * Anexa uma página de "Termo de Assinatura Eletrônica" ao final do PDF,
 * sem sobrepor nada do conteúdo original.
 */
export async function stampSignature(params: StampParams): Promise<Buffer> {
  const pdf = await PDFDocument.load(params.originalPdf, { updateMetadata: false });
  const pages = pdf.getPages();
  const width = pages.length > 0 ? pages[pages.length - 1].getSize().width : 595;
  const page = pdf.addPage([width, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.Courier);
  const signature = await pdf.embedPng(params.signaturePng);

  const margin = 40;
  let y = 790;
  const dark = rgb(0.1, 0.1, 0.12);
  const muted = rgb(0.4, 0.4, 0.45);

  page.drawRectangle({ x: 0, y: 812, width, height: 30, color: rgb(0.09, 0.09, 0.11) });
  page.drawText(safe("TERMO DE ASSINATURA ELETRÔNICA"), { x: margin, y: 822, size: 11, font: bold, color: rgb(1, 1, 1) });
  page.drawText(safe(params.appName), { x: width - margin - bold.widthOfTextAtSize(safe(params.appName), 9), y: 823, size: 9, font: bold, color: rgb(0.85, 0.85, 0.9) });

  const line = (label: string, value: string, valueFont = font) => {
    page.drawText(safe(label), { x: margin, y, size: 9, font: bold, color: dark });
    page.drawText(safe(value), { x: margin + 150, y, size: 9, font: valueFont, color: dark });
    y -= 16;
  };

  y -= 10;
  line("Documento:", `${params.documentCode} - ${params.documentTitle}`.slice(0, 80));
  line("Signatário:", params.signerName);
  if (params.signerDocument) line("CPF/CNPJ:", params.signerDocument);
  line("E-mail:", params.signerEmail);
  if (params.signerPhone) line("Telefone:", params.signerPhone);
  line(
    "Data e hora:",
    `${params.signedAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} (Horário de Brasília)`,
  );
  if (params.ip) line("Endereço IP:", params.ip);
  line("Autenticação:", params.otpVerified ? "Login + código enviado ao WhatsApp do signatário" : "Login com e-mail e senha");
  if (params.userAgent) line("Dispositivo:", params.userAgent.slice(0, 80));

  y -= 6;
  page.drawText(safe("Hash SHA-256 do documento original:"), { x: margin, y, size: 9, font: bold, color: dark });
  y -= 14;
  for (const part of chunk(params.sha256Original, 64)) {
    page.drawText(part, { x: margin, y, size: 8.5, font: mono, color: dark });
    y -= 12;
  }

  y -= 20;
  page.drawText(safe("Assinatura:"), { x: margin, y, size: 9, font: bold, color: dark });
  y -= 80;
  const scaled = signature.scaleToFit(220, 70);
  page.drawImage(signature, { x: margin, y, width: scaled.width, height: scaled.height });
  y -= 6;
  page.drawLine({ start: { x: margin, y }, end: { x: margin + 240, y }, thickness: 0.8, color: muted });
  y -= 12;
  page.drawText(safe(params.signerName), { x: margin, y, size: 9, font, color: muted });

  y -= 40;
  const legal = [
    "O signatário declarou ter lido e concordado com todas as cláusulas deste documento,",
    "assinando-o eletronicamente nos termos da MP nº 2.200-2/2001 (art. 10, § 2º) e da Lei nº 14.063/2020.",
    "A integridade do documento original pode ser conferida comparando seu hash SHA-256 com o valor acima.",
    `Verificação: ${params.verifyUrl}`,
  ];
  for (const text of legal) {
    page.drawText(safe(text), { x: margin, y, size: 8, font, color: muted });
    y -= 12;
  }

  pdf.setTitle(`${params.documentCode} - ${params.documentTitle} (assinado)`);
  pdf.setProducer(params.appName);
  return Buffer.from(await pdf.save());
}
