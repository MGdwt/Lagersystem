import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isPurchaseApprover } from "@/lib/purchase-auth";
import EinkaufClient from "./EinkaufClient";

export default async function EinkaufPage() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) redirect("/login");

  return <EinkaufClient canApprove={isPurchaseApprover(session.user.email)} />;
}
