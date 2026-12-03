import { NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { getPurchaseUser, isPurchaseApprover } from "@/lib/purchase-auth";
import { decidePurchase, getPurchase } from "@/lib/purchase-db";

const DecisionSchema = z.object({
  id: z.number().int().positive(),
  status: z.enum(["freigegeben", "abgelehnt"]),
});

export async function PATCH(request: Request) {
  const user = await getPurchaseUser();
  if (!user) {
    return NextResponse.json({ error: "Anmeldung erforderlich." }, { status: 401 });
  }
  if (!isPurchaseApprover(user.email)) {
    return NextResponse.json(
      { error: "Keine Berechtigung für Freigaben." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const parsed = DecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Freigabe." }, { status: 400 });
  }

  try {
    const entry = decidePurchase(
      parsed.data.id,
      parsed.data.status,
      user.email.trim().toLowerCase(),
    );
    if (entry) return NextResponse.json({ entry });

    const existing = getPurchase(parsed.data.id);
    return NextResponse.json(
      {
        error: existing
          ? "Dieser Einkauf wurde bereits entschieden."
          : "Einkauf nicht gefunden.",
      },
      { status: existing ? 409 : 404 },
    );
  } catch (error) {
    logger.error("Purchase decision failed", error);
    return NextResponse.json(
      { error: "Entscheidung konnte nicht gespeichert werden." },
      { status: 500 },
    );
  }
}
