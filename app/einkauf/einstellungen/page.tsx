import { redirect } from "next/navigation";
import { getPurchaseUser, isPurchaseApprover } from "@/lib/purchase-auth";
import { getPurchaseRecipients } from "@/lib/purchase-db";
import { ORGANIZATIONS } from "@/lib/purchase-types";
import PurchaseSettingsClient from "./PurchaseSettingsClient";

export default async function PurchaseSettingsPage() {
  const user = await getPurchaseUser();
  if (!user) redirect("/login");
  if (!isPurchaseApprover(user.email)) redirect("/einkauf");

  const recipients = getPurchaseRecipients();
  return (
    <PurchaseSettingsClient
      organizations={ORGANIZATIONS}
      initialRecipients={recipients}
    />
  );
}
