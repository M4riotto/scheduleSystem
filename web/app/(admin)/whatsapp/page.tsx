import { pageRequireAdmin } from "@/lib/auth-guards";
import { PageHeading } from "@/app/_components/shared/ui-bits";
import { WhatsappPanel } from "./whatsapp-panel";

export const metadata = { title: "WhatsApp" };

export default async function WhatsappPage() {
  await pageRequireAdmin();
  return (
    <>
      <PageHeading title="WhatsApp" description="Conexão do bot que envia cobranças, avisos de chamados, códigos de assinatura e alertas." />
      <WhatsappPanel />
    </>
  );
}
