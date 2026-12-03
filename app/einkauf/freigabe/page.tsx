import { redirect } from "next/navigation";
import { getPurchaseUser, isPurchaseApprover } from "@/lib/purchase-auth";
import FreigabeClient from "./FreigabeClient";

export default async function FreigabePage() {
  const user = await getPurchaseUser();
  if (!user) redirect("/login");
  if (!isPurchaseApprover(user.email)) redirect("/einkauf");

  return <FreigabeClient approverName={user.name || user.email} />;
}
