"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Save, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LogoutButton } from "@/components/LogoutButton";
import type { Organization } from "@/lib/purchase-types";

export default function PurchaseSettingsClient({
  organizations,
  initialRecipients,
  initialPendingRecipients,
  initialEmailBodies,
}: {
  organizations: readonly Organization[];
  initialRecipients: Record<Organization, string>;
  initialPendingRecipients: Record<Organization, string>;
  initialEmailBodies: Record<Organization, string>;
}) {
  const [recipients, setRecipients] = useState(initialRecipients);
  const [pendingRecipients, setPendingRecipients] = useState(
    initialPendingRecipients,
  );
  const [emailBodies, setEmailBodies] = useState(initialEmailBodies);
  const [isSaving, setIsSaving] = useState(false);

  async function saveRecipients(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSaving(true);

    try {
      const response = await fetch("/scannerpage/api/purchases/recipients", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipients: organizations.map((organization) => ({
            organization,
            email: recipients[organization].trim(),
          })),
          pendingRecipients: organizations.map((organization) => ({
            organization,
            emails: pendingRecipients[organization].trim(),
          })),
          emailBodies: organizations.map((organization) => ({
            organization,
            body: emailBodies[organization],
          })),
        }),
      });
      const result = (await response.json()) as {
        recipients?: Record<Organization, string>;
        pendingRecipients?: Record<Organization, string>;
        emailBodies?: Record<Organization, string>;
        error?: string;
      };
      if (
        !response.ok ||
        !result.recipients ||
        !result.pendingRecipients ||
        !result.emailBodies
      ) {
        throw new Error(result.error ?? "Mail-Einstellungen konnten nicht gespeichert werden.");
      }

      setRecipients(result.recipients);
      setPendingRecipients(result.pendingRecipients);
      setEmailBodies(result.emailBodies);
      toast.success("Mail-Einstellungen gespeichert");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Mail-Einstellungen konnten nicht gespeichert werden.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#fafafa] p-4">
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <Card className="border-black/10">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Settings2 className="size-5" />
                E-Mail-Einstellungen für Einkaufsfreigaben
              </CardTitle>
              <div className="flex items-center gap-2">
                <LogoutButton />
                <Button variant="outline" asChild>
                  <Link href="/einkauf">
                    <ArrowLeft />
                    Zurück
                  </Link>
                </Button>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">
              Empfänger und Nachrichtentext gelten je Organisation. Mehrere
              Adressen durch Kommas trennen. Die Benachrichtigung bei einem
              neuen offenen Einkauf kann leer bleiben, um sie zu deaktivieren.
              E-Mails werden über den konfigurierten SMTP-Mailserver versendet.
            </p>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={saveRecipients}>
              {organizations.map((organization, index) => {
                const id = `recipient-${index}`;
                return (
                  <section key={organization} className="space-y-2 rounded-lg border p-4">
                    <h2 className="font-semibold">{organization}</h2>
                    <label className="text-sm font-medium" htmlFor={`${id}-recipient`}>
                      Empfänger der Freigabe-Mail
                    </label>
                    <Input
                      id={`${id}-recipient`}
                      type="text"
                      value={recipients[organization]}
                      onChange={(event) =>
                        setRecipients((current) => ({
                          ...current,
                          [organization]: event.target.value,
                        }))
                      }
                      required
                      maxLength={2000}
                      placeholder="name@example.com, weitere@example.com"
                    />
                    <label
                      className="text-sm font-medium"
                      htmlFor={`${id}-pending-recipients`}
                    >
                      Benachrichtigung bei neuem offenen Einkauf
                    </label>
                    <Input
                      id={`${id}-pending-recipients`}
                      type="text"
                      value={pendingRecipients[organization]}
                      onChange={(event) =>
                        setPendingRecipients((current) => ({
                          ...current,
                          [organization]: event.target.value,
                        }))
                      }
                      maxLength={2000}
                      placeholder="name@example.com, weitere@example.com"
                    />
                    <label className="text-sm font-medium" htmlFor={`${id}-body`}>
                      Nachrichtentext
                    </label>
                    <textarea
                      id={`${id}-body`}
                      value={emailBodies[organization]}
                      onChange={(event) =>
                        setEmailBodies((current) => ({
                          ...current,
                          [organization]: event.target.value,
                        }))
                      }
                      required
                      maxLength={10000}
                      className="border-input min-h-48 w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                    />
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Platzhalter:{" "}
                      <code>
                        {"{order_number} {titel} {menge} {lieferant} {datum} {organisation} {erfasst_von} {freigegeben_von} {notizen} {kostenstelle}"}
                      </code>
                    </p>
                  </section>
                );
              })}
              <Button type="submit" className="w-full" disabled={isSaving}>
                <Save />
                {isSaving ? "Speichern…" : "Einstellungen speichern"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
