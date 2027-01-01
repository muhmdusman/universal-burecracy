import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { OfflineVault } from "@/components/vault/vault";

export const metadata: Metadata = { title: "Offline vault", description: "Install ClearPath, save corridor packs for offline use, keep plans on this device and beam them to your phone by QR." };

export default function VaultPage() {
  return (
    <>
      <PageHeader eyebrow="Offline survival vault" title="Your plans, on your device, even offline">
        Install the app, save the packs for your corridor before you travel, and beam a plan from laptop to phone with a QR code. No account, no sync server.
      </PageHeader>
      <PageBody>
        <OfflineVault />
      </PageBody>
    </>
  );
}
