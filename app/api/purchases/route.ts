import { NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { getPurchaseUser } from "@/lib/purchase-auth";
import { createPurchase, listPurchases } from "@/lib/purchase-db";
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
  requester: z.enum(PEOPLE),
  organization: z.enum(ORGANIZATIONS),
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
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    logger.error("Purchase could not be created", error);
    return NextResponse.json(
      { error: "Einkauf konnte nicht gespeichert werden." },
      { status: 500 },
    );
  }
}
