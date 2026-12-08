import { redirect } from "next/navigation";
import { getPurchaseUser, isPurchaseApprover } from "@/lib/purchase-auth";
import { getPurchaseMailSettings } from "@/lib/purchase-db";
import { ORGANIZATIONS } from "@/lib/purchase-types";
import PurchaseSettingsClient from "./PurchaseSettingsClient";

export default async function PurchaseSettingsPage() {
  const user = await getPurchaseUser();
  if (!user) redirect("/login");
  if (!isPurchaseApprover(user.email)) redirect("/einkauf");

  const { recipients, pendingRecipients, emailBodies } =
    getPurchaseMailSettings();
  return (
    <PurchaseSettingsClient
      organizations={ORGANIZATIONS}
      initialRecipients={recipients}
      initialPendingRecipients={pendingRecipients}
      initialEmailBodies={emailBodies}
    />
  );
}
