export const CO_KG_ORGANIZATIONS = {
  osnabrueck: "Deutsche Windtechnik GmbH & Co. KG (Osnabrück)",
  ostenfeld: "Deutsche Windtechnik GmbH & Co. KG (Ostenfeld)",
  bremen: "Deutsche Windtechnik GmbH & Co. KG (Hüttenstraße Bremen)",
} as const;

export const ORGANIZATIONS = [
  "Deutsche Windtechnik AG",
  CO_KG_ORGANIZATIONS.osnabrueck,
  CO_KG_ORGANIZATIONS.ostenfeld,
  CO_KG_ORGANIZATIONS.bremen,
  "Deutsche Windtechnik Offshore und Consulting GmbH",
] as const;

export type Organization = (typeof ORGANIZATIONS)[number];
export type PurchaseStatus = "offen" | "freigegeben" | "abgelehnt";

export interface PurchaseEntry {
  id: number;
  orderNumber: string;
  title: string;
  quantity: number;
  supplier: string;
  date: string;
  notes: string;
  costCenter: string;
  requester: string;
  organization: Organization;
  status: PurchaseStatus;
  decisionBy?: string;
}

export function getSupplierHref(supplier: string) {
  const value = supplier.trim();
  if (!value) return null;

  const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(candidate);
    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      (!url.hostname.includes(".") && url.hostname !== "localhost")
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}
