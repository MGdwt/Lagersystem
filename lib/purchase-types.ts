export const ORGANIZATIONS = [
  "Deutsche Windtechnik AG",
  "Deutsche Windtechnik GmbH & Co. KG",
  "Deutsche Windtechnik Offshore und Consulting GmbH",
] as const;

export type PurchaseStatus = "offen" | "freigegeben" | "abgelehnt";

export interface PurchaseEntry {
  id: number;
  title: string;
  quantity: number;
  supplier: string;
  date: string;
  notes: string;
  requester: string;
  organization: string;
  status: PurchaseStatus;
  decisionBy?: string;
}
