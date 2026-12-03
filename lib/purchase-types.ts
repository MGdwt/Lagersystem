export const APPROVERS = ["Maxim", "Leve", "Felix"] as const;

export type PurchaseStatus = "offen" | "freigegeben" | "abgelehnt";

export interface PurchaseEntry {
  id: number;
  title: string;
  quantity: number;
  supplier: string;
  date: string;
  notes: string;
  requester: string;
  status: PurchaseStatus;
  decisionBy?: string;
}

export const PURCHASE_STORAGE_KEY = "it-lager-purchases";

export function isApprover(name: string) {
  return (APPROVERS as readonly string[]).includes(name);
}
