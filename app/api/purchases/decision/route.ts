import { NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { getPurchaseUser, isPurchaseApprover } from "@/lib/purchase-auth";
import {
  decidePurchase,
  getPurchase,
  getPurchaseMailSettings,
} from "@/lib/purchase-db";
import { sendPurchaseApprovalEmail } from "@/lib/purchase-mail";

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
    if (entry) {
      if (parsed.data.status !== "freigegeben") {
        return NextResponse.json({ entry });
      }

      try {
        const { recipients, emailBodies } = getPurchaseMailSettings();
        const recipient = recipients[entry.organization];
        await sendPurchaseApprovalEmail(
          entry,
          recipient,
          user.email.trim().toLowerCase(),
          emailBodies[entry.organization],
        );
        return NextResponse.json({ entry, emailSent: true });
      } catch (error) {
        logger.error("Purchase approved, but notification email failed", error, {
          purchaseId: entry.id,
        });
        return NextResponse.json({
          entry,
          emailSent: false,
          emailError:
            "Die Freigabe wurde gespeichert, aber die E-Mail konnte nicht gesendet werden. Bitte Admin kontaktieren.",
        });
      }
    }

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
