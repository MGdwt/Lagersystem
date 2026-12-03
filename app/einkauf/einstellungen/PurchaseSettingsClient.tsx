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
}: {
  organizations: readonly Organization[];
  initialRecipients: Record<Organization, string>;
}) {
  const [recipients, setRecipients] = useState(initialRecipients);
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
        }),
      });
      const result = (await response.json()) as {
        recipients?: Record<Organization, string>;
        error?: string;
      };
      if (!response.ok || !result.recipients) {
        throw new Error(result.error ?? "Empfänger konnten nicht gespeichert werden.");
      }

      setRecipients(result.recipients);
      toast.success("Empfänger gespeichert");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Empfänger konnten nicht gespeichert werden.",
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
                Empfänger für Einkaufsfreigaben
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
              Nach einer Freigabe wird eine E-Mail über den konfigurierten
              SMTP-Mailserver an die Adresse der jeweiligen Organisation gesendet.
            </p>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={saveRecipients}>
              {organizations.map((organization, index) => {
                const id = `recipient-${index}`;
                return (
                  <div key={organization} className="space-y-1">
                    <label className="text-sm font-medium" htmlFor={id}>
                      {organization}
                    </label>
                    <Input
                      id={id}
                      type="email"
                      autoComplete="email"
                      value={recipients[organization]}
                      onChange={(event) =>
                        setRecipients((current) => ({
                          ...current,
                          [organization]: event.target.value,
                        }))
                      }
                      required
                      maxLength={254}
                    />
                  </div>
                );
              })}
              <Button type="submit" className="w-full" disabled={isSaving}>
                <Save />
                {isSaving ? "Speichern…" : "Empfänger speichern"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
