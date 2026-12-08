import { NextResponse } from "next/server";
import { z } from "zod";
import { logger } from "@/lib/logger";
import { getPurchaseUser, isPurchaseApprover } from "@/lib/purchase-auth";
import {
  getPurchaseMailSettings,
  setPurchaseMailSettings,
} from "@/lib/purchase-db";
import { ORGANIZATIONS, type Organization } from "@/lib/purchase-types";

const TEMPLATE_FIELDS = new Set([
  "titel",
  "menge",
  "lieferant",
  "datum",
  "organisation",
  "erfasst_von",
  "freigegeben_von",
  "notizen",
  "kostenstelle",
  "order_number",
]);

const EmailBodySchema = z
  .string()
  .trim()
  .min(1, "Der Mailtext darf nicht leer sein.")
  .max(10000, "Der Mailtext darf höchstens 10.000 Zeichen enthalten.")
  .superRefine((body, context) => {
    const placeholders = body.match(/\{[^{}]*\}/g) ?? [];
    for (const placeholder of placeholders) {
      if (!TEMPLATE_FIELDS.has(placeholder.slice(1, -1))) {
        context.addIssue({
          code: "custom",
          message: `Unbekannter Platzhalter: ${placeholder}`,
        });
      }
    }
  });

function validateEmailRecipients(value: string, context: z.RefinementCtx) {
  if (!value) return;

  const addresses = value.split(",").map((address) => address.trim());
  if (addresses.some((address) => !z.email().safeParse(address).success)) {
    context.addIssue({
      code: "custom",
      message:
        "Bitte gültige E-Mail-Adressen eingeben und durch Kommas trennen.",
    });
  }
}

const RequiredEmailRecipientsSchema = z
  .string()
  .trim()
  .min(1, "Mindestens eine Empfängeradresse ist erforderlich.")
  .max(2000)
  .superRefine(validateEmailRecipients);

const OptionalEmailRecipientsSchema = z
  .string()
  .trim()
  .max(2000)
  .superRefine(validateEmailRecipients);

const PurchaseMailSettingsSchema = z
  .object({
    recipients: z
      .array(
        z.object({
          organization: z.enum(ORGANIZATIONS),
          email: RequiredEmailRecipientsSchema,
        }),
      )
      .length(ORGANIZATIONS.length),
    pendingRecipients: z
      .array(
        z.object({
          organization: z.enum(ORGANIZATIONS),
          emails: OptionalEmailRecipientsSchema,
        }),
      )
      .length(ORGANIZATIONS.length),
    emailBodies: z
      .array(
        z.object({
          organization: z.enum(ORGANIZATIONS),
          body: EmailBodySchema,
        }),
      )
      .length(ORGANIZATIONS.length),
  })
  .superRefine(({ recipients, pendingRecipients, emailBodies }, context) => {
    if (
      new Set(recipients.map((item) => item.organization)).size !==
        ORGANIZATIONS.length ||
      new Set(pendingRecipients.map((item) => item.organization)).size !==
        ORGANIZATIONS.length ||
      new Set(emailBodies.map((item) => item.organization)).size !==
        ORGANIZATIONS.length
    ) {
      context.addIssue({
        code: "custom",
        message:
          "Für jede Organisation müssen Empfänger und Mailtext genau einmal angegeben werden.",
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
    return NextResponse.json(getPurchaseMailSettings());
  } catch (error) {
    logger.error("Purchase mail settings could not be loaded", error);
    return NextResponse.json(
      { error: "Mail-Einstellungen konnten nicht geladen werden." },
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

  const parsed = PurchaseMailSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Bitte alle Organisationen mit Empfänger und Mailtext versehen.",
      },
      { status: 400 },
    );
  }

  const recipients = {} as Record<Organization, string>;
  for (const item of parsed.data.recipients) {
    recipients[item.organization] = item.email;
  }
  const pendingRecipients = {} as Record<Organization, string>;
  for (const item of parsed.data.pendingRecipients) {
    pendingRecipients[item.organization] = item.emails;
  }
  const emailBodies = {} as Record<Organization, string>;
  for (const item of parsed.data.emailBodies) {
    emailBodies[item.organization] = item.body;
  }

  try {
    return NextResponse.json(
      setPurchaseMailSettings(recipients, pendingRecipients, emailBodies),
    );
  } catch (error) {
    logger.error("Purchase mail settings could not be saved", error);
    return NextResponse.json(
      { error: "Mail-Einstellungen konnten nicht gespeichert werden." },
      { status: 500 },
    );
  }
}
