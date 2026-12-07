import "server-only";

import nodemailer from "nodemailer";
import type { PurchaseEntry } from "@/lib/purchase-types";

function getSmtpConfig() {
  const host = process.env.PURCHASE_SMTP_HOST?.trim();
  const rawPort = process.env.PURCHASE_SMTP_PORT?.trim();
  const from = process.env.PURCHASE_SMTP_FROM?.trim();
  const user = process.env.PURCHASE_SMTP_USER?.trim();
  const password = process.env.PURCHASE_SMTP_PASSWORD;
  const secureValue = process.env.PURCHASE_SMTP_SECURE?.trim().toLowerCase();

  if (!host || !rawPort || !from) {
    throw new Error("Purchase SMTP configuration is incomplete.");
  }

  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Purchase SMTP port is invalid.");
  }
  if (secureValue && secureValue !== "true" && secureValue !== "false") {
    throw new Error("PURCHASE_SMTP_SECURE must be true or false.");
  }
  if (Boolean(user) !== Boolean(password)) {
    throw new Error("Purchase SMTP username and password must be configured together.");
  }

  return {
    host,
    port,
    secure: secureValue ? secureValue === "true" : port === 465,
    from,
    ...(user && password ? { auth: { user, pass: password } } : {}),
  };
}

export async function sendPurchaseApprovalEmail(
  entry: PurchaseEntry,
  recipient: string,
  approver: string,
  bodyTemplate: string,
) {
  const config = getSmtpConfig();
  const transporter = nodemailer.createTransport({
    ...config,
    requireTLS: !config.secure,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  const safeTitle = entry.title.replace(/[\r\n]+/g, " ").trim();
  const subject = `Einkauf freigegeben: ${safeTitle} (${entry.quantity}x)`;
  const values: Record<string, string> = {
    titel: entry.title,
    menge: String(entry.quantity),
    lieferant: entry.supplier,
    datum: entry.date,
    organisation: entry.organization,
    erfasst_von: entry.requester,
    freigegeben_von: approver,
    notizen: entry.notes || "-",
    kostenstelle: entry.costCenter,
  };
  const message = bodyTemplate.replace(
    /\{([a-z_]+)\}/g,
    (placeholder, key: string) => values[key] ?? placeholder,
  );
  const messageWithCostCenter = bodyTemplate.includes("{kostenstelle}")
    ? message
    : `${message}\nKostenstellen: ${entry.costCenter}`;

  try {
    const result = await transporter.sendMail({
      from: config.from,
      to: recipient,
      subject,
      text: messageWithCostCenter,
    });

    if (result.accepted.length === 0 || result.rejected.length > 0) {
      throw new Error("SMTP server did not accept the purchase notification.");
    }
  } finally {
    transporter.close();
  }
}
