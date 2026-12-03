import { NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { getPurchaseUser, isPurchaseApprover } from "@/lib/purchase-auth";
import {
  getPurchaseRecipients,
  setPurchaseRecipients,
} from "@/lib/purchase-db";
import { ORGANIZATIONS, type Organization } from "@/lib/purchase-types";

const RecipientsSchema = z
  .object({
    recipients: z
      .array(
        z.object({
          organization: z.enum(ORGANIZATIONS),
          email: z.string().trim().email().max(254),
        }),
      )
      .length(ORGANIZATIONS.length),
  })
  .superRefine(({ recipients }, context) => {
    if (new Set(recipients.map((item) => item.organization)).size !== ORGANIZATIONS.length) {
      context.addIssue({
        code: "custom",
        message: "Für jede Organisation muss genau eine Empfängeradresse angegeben werden.",
      });
    }
  });

async function requireApprover() {
  const user = await getPurchaseUser();
  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Anmeldung erforderlich." },
        { status: 401 },
      ),
    };
  }
  if (!isPurchaseApprover(user.email)) {
    return {
      response: NextResponse.json(
        { error: "Keine Berechtigung für diese Einstellungen." },
        { status: 403 },
      ),
    };
  }
  return { response: null };
}

export async function GET() {
  const access = await requireApprover();
  if (access.response) return access.response;

  try {
    return NextResponse.json({ recipients: getPurchaseRecipients() });
  } catch (error) {
    logger.error("Purchase recipients could not be loaded", error);
    return NextResponse.json(
      { error: "Empfänger konnten nicht geladen werden." },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const access = await requireApprover();
  if (access.response) return access.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültige Anfrage." }, { status: 400 });
  }

  const parsed = RecipientsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Bitte alle Organisationen mit einer gültigen E-Mail-Adresse versehen.",
      },
      { status: 400 },
    );
  }

  const recipients = {} as Record<Organization, string>;
  for (const item of parsed.data.recipients) {
    recipients[item.organization] = item.email;
  }

  try {
    return NextResponse.json({ recipients: setPurchaseRecipients(recipients) });
  } catch (error) {
    logger.error("Purchase recipients could not be saved", error);
    return NextResponse.json(
      { error: "Empfänger konnten nicht gespeichert werden." },
      { status: 500 },
    );
  }
}
