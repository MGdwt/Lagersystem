"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCircle2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LogoutButton } from "@/components/LogoutButton";
import { getSupplierHref, type PurchaseEntry } from "@/lib/purchase-types";

function formatDate(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}.${month}.${year}`;
}

function SupplierLink({ supplier }: { supplier: string }) {
  const href = getSupplierHref(supplier);
  if (!href) return <span>{supplier}</span>;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-block max-w-full cursor-pointer break-all text-primary underline underline-offset-2"
    >
      {supplier}
    </a>
  );
}

export default function FreigabeClient({
  approverName,
}: {
  approverName: string;
}) {
  const [entries, setEntries] = useState<PurchaseEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingDecision, setPendingDecision] = useState<number | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;

    async function loadEntries() {
      try {
        const response = await fetch("/scannerpage/api/purchases");
        const result = (await response.json()) as {
          entries?: PurchaseEntry[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(result.error ?? "Einkäufe konnten nicht geladen werden.");
        }
        if (active) setEntries(result.entries ?? []);
      } catch (error) {
        if (active) {
          toast.error(
            error instanceof Error
              ? error.message
              : "Einkäufe konnten nicht geladen werden.",
          );
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadEntries();
    return () => {
      active = false;
    };
  }, []);

  async function decide(id: number, status: "freigegeben" | "abgelehnt") {
    setPendingDecision(id);
    try {
      const response = await fetch("/scannerpage/api/purchases/decision", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const result = (await response.json()) as {
        entry?: PurchaseEntry;
        emailSent?: boolean;
        emailError?: string;
        error?: string;
      };
      if (!response.ok || !result.entry) {
        throw new Error(result.error ?? "Entscheidung konnte nicht gespeichert werden.");
      }

      const decidedEntry = result.entry;
      setEntries((current) =>
        current.map((entry) => (entry.id === id ? decidedEntry : entry)),
      );
      if (status === "freigegeben" && !result.emailSent) {
        toast.error("Freigabe gespeichert", {
          description:
            result.emailError ??
            "Die E-Mail konnte nicht gesendet werden. Bitte Admin kontaktieren.",
        });
        return;
      }
      toast.success(status === "freigegeben" ? "Freigegeben" : "Abgelehnt", {
        description: `Entscheidung von ${approverName}.`,
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Entscheidung konnte nicht gespeichert werden.",
      );
    } finally {
      setPendingDecision(null);
    }
  }

  async function deleteEntry(entry: PurchaseEntry) {
    if (!window.confirm(`Einkauf "${entry.title}" wirklich endgültig löschen?`)) {
      return;
    }

    setPendingDeleteId(entry.id);
    try {
      const response = await fetch("/scannerpage/api/purchases", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: entry.id }),
      });
      const result = (await response.json()) as {
        deleted?: boolean;
        error?: string;
      };
      if (!response.ok || !result.deleted) {
        throw new Error(result.error ?? "Einkauf konnte nicht gelöscht werden.");
      }

      setEntries((current) => current.filter((item) => item.id !== entry.id));
      toast.success("Einkauf gelöscht");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Einkauf konnte nicht gelöscht werden.",
      );
    } finally {
      setPendingDeleteId(null);
    }
  }

  const openEntries = entries.filter((entry) => entry.status === "offen");
  const isBusy = pendingDecision !== null || pendingDeleteId !== null;

  return (
    <main className="min-h-screen bg-[#fafafa] p-4">
      <div className="mx-auto w-full max-w-5xl space-y-4">
        <Card className="border-black/10">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <CheckCircle2 className="size-5" />
                Einkäufe freigeben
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
              Angemeldet als Freigabeperson: {approverName}
            </p>
          </CardHeader>
        </Card>

        <Card className="border-black/10">
          <CardHeader>
            <CardTitle className="text-base">
              Offene Freigaben · {openEntries.length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                Einkäufe werden geladen…
              </p>
            ) : openEntries.length === 0 ? (
              <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                Keine offenen Einkäufe.
              </p>
            ) : (
              <div className="space-y-3">
                {openEntries.map((entry) => (
                  <div key={entry.id} className="rounded-lg border p-4">
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="min-w-0">
                        <div className="break-words text-lg font-semibold">{entry.title}</div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          Bestellnummer: {entry.orderNumber}
                        </div>
                        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                          <div className="rounded-md border bg-background/70 p-3">
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Menge</dt>
                            <dd className="mt-1 font-medium">{entry.quantity} ×</dd>
                          </div>
                          <div className="min-w-0 rounded-md border bg-background/70 p-3">
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Lieferant</dt>
                            <dd className="mt-1 min-w-0 break-all">
                              <SupplierLink supplier={entry.supplier} />
                            </dd>
                          </div>
                          <div className="rounded-md border bg-background/70 p-3">
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Datum</dt>
                            <dd className="mt-1">{formatDate(entry.date)}</dd>
                          </div>
                          <div className="rounded-md border bg-background/70 p-3">
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Erfasst von</dt>
                            <dd className="mt-1">{entry.requester}</dd>
                          </div>
                          <div className="rounded-md border bg-background/70 p-3 sm:col-span-2">
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Organisation</dt>
                            <dd className="mt-1">{entry.organization}</dd>
                          </div>
                          <div className="rounded-md border bg-background/70 p-3 sm:col-span-2">
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Kostenstellen</dt>
                            <dd className="mt-1">{entry.costCenter}</dd>
                          </div>
                        </dl>
                        {entry.notes && (
                          <div className="mt-3 rounded-md bg-muted/50 px-3 py-2">
                            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ticketnummer / Bemerkungen</div>
                            <p className="mt-1 text-sm">{entry.notes}</p>
                          </div>
                        )}
                      </div>
                      <Badge variant="secondary">Offen</Badge>
                    </div>
                    <div className="mt-4 flex gap-2">
                      <Button
                        className="flex-1"
                        onClick={() => decide(entry.id, "freigegeben")}
                        disabled={isBusy}
                      >
                        <Check />
                        {pendingDecision === entry.id ? "Speichern…" : "Freigeben"}
                      </Button>
                      <Button
                        variant="destructive"
                        className="flex-1"
                        onClick={() => decide(entry.id, "abgelehnt")}
                        disabled={isBusy}
                      >
                        <X />
                        {pendingDecision === entry.id ? "Speichern…" : "Ablehnen"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => void deleteEntry(entry)}
                        disabled={isBusy}
                        aria-label={`Einkauf ${entry.title} löschen`}
                        title="Einkauf löschen"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {entries.some((entry) => entry.status !== "offen") && (
          <Card className="border-black/10">
            <CardHeader>
              <CardTitle className="text-base">Entschiedene Einkäufe</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {entries
                  .filter((entry) => entry.status !== "offen")
                  .map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{entry.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {entry.quantity} × · {entry.requester} · {entry.decisionBy}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Badge
                          variant={entry.status === "freigegeben" ? "default" : "destructive"}
                        >
                          {entry.status === "freigegeben" ? "Freigegeben" : "Abgelehnt"}
                        </Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => void deleteEntry(entry)}
                          disabled={isBusy}
                          aria-label={`Einkauf ${entry.title} löschen`}
                          title="Einkauf löschen"
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </div>
                  ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </main>
  );
}
