import "server-only";

import { auth } from "@/lib/auth";
import { headers } from "next/headers";

const APPROVER_EMAILS = [
  "m.gilich@deutsche-windtechnik.com",
  "felix.petersen@deutsche-windtechnik.com",
  "l.prigge@deutsche-windtechnik.com",
];

export async function getPurchaseUser() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  return session?.user ?? null;
}

export function isPurchaseApprover(email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  return APPROVER_EMAILS.some(
    (approverEmail) => approverEmail.toLowerCase() === normalizedEmail,
  );
}
