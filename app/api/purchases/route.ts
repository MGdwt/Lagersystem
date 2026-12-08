import { NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { getPurchaseUser, isPurchaseApprover } from "@/lib/purchase-auth";
import {
  createPurchase,
  deletePurchase,
  getPurchaseMailSettings,
  listPurchases,
} from "@/lib/purchase-db";
import { sendPurchasePendingEmail } from "@/lib/purchase-mail";
import { ORGANIZATIONS } from "@/lib/purchase-types";
import { PEOPLE } from "@/lib/scanner-types";

const PurchaseSchema = z.object({
  title: z.string().trim().min(1).max(200),
  quantity: z.number().int().min(1).max(100000),
  supplier: z.string().trim().min(1).max(2048),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
      const date = new Date(`${value}T00:00:00.000Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    }),
  notes: z.string().trim().max(2000).default(""),
  costCenter: z.string().trim().min(1).max(100),
  requester: z.enum(PEOPLE),
  organization: z.enum(ORGANIZATIONS),
});

const DeletePurchaseSchema = z.object({
  id: z.number().int().positive(),
});

export async function GET() {
  const user = await getPurchaseUser();
  if (!user) {
    return NextResponse.json({ error: "Anmeldung erforderlich." }, { status: 401 });
  }

  try {
    return NextResponse.json({ entries: listPurchases() });
  } catch (error) {
    logger.error("Purchases could not be loaded", error);
    return NextResponse.json(
      { error: "Einkäufe konnten nicht geladen werden." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const user = await getPurchaseUser();
  if (!user) {
    return NextResponse.json({ error: "Anmeldung erforderlich." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const parsed = PurchaseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Eingaben prüfen." },
      { status: 400 },
    );
  }

  try {
    const entry = createPurchase(parsed.data);
    let notificationEmailError: string | undefined;
    try {
      const { pendingRecipients } = getPurchaseMailSettings();
      const recipients = pendingRecipients[entry.organization];
      if (recipients.trim()) {
        await sendPurchasePendingEmail(entry, recipients);
      }
    } catch (error) {
      logger.error("Purchase saved, but pending notification email failed", error, {
        purchaseId: entry.id,
      });
      notificationEmailError =
        "Der Einkauf wurde gespeichert, aber die Benachrichtigungs-E-Mail konnte nicht gesendet werden. Bitte Admin kontaktieren.";
    }

    return NextResponse.json(
      { entry, ...(notificationEmailError ? { notificationEmailError } : {}) },
      { status: 201 },
    );
  } catch (error) {
    logger.error("Purchase could not be created", error);
    return NextResponse.json(
      { error: "Einkauf konnte nicht gespeichert werden." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  const user = await getPurchaseUser();
  if (!user) {
    return NextResponse.json({ error: "Anmeldung erforderlich." }, { status: 401 });
  }
  if (!isPurchaseApprover(user.email)) {
    return NextResponse.json(
      { error: "Keine Berechtigung zum Löschen von Einkäufen." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const parsed = DeletePurchaseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültiger Einkauf." }, { status: 400 });
  }

  try {
    if (!deletePurchase(parsed.data.id)) {
      return NextResponse.json(
        { error: "Einkauf nicht gefunden." },
        { status: 404 },
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    logger.error("Purchase could not be deleted", error, {
      purchaseId: parsed.data.id,
    });
    return NextResponse.json(
      { error: "Einkauf konnte nicht gelöscht werden." },
      { status: 500 },
    );
  }
}
