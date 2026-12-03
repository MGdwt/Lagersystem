"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCircle2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LogoutButton } from "@/components/LogoutButton";
import {
  APPROVERS,
  isApprover,
  PURCHASE_STORAGE_KEY,
  type PurchaseEntry,
} from "@/lib/purchase-types";

function formatDate(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}.${month}.${year}`;
}

function SupplierLink({ supplier }: { supplier: string }) {
  if (!/^https?:\/\//i.test(supplier)) return <span>{supplier}</span>;

  return (
    <a
      href={supplier}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-block max-w-full break-all text-primary underline underline-offset-2"
    >
      {supplier}
    </a>
  );
}

export default function FreigabeClient() {
  const [entries, setEntries] = useState<PurchaseEntry[]>([]);
  const [selectedApprover, setSelectedApprover] = useState("");

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      try {
        const stored = localStorage.getItem(PURCHASE_STORAGE_KEY);
        if (stored) setEntries(JSON.parse(stored) as PurchaseEntry[]);
      } catch {
        toast.error("Einkäufe konnten nicht geladen werden.");
      }
    }, 0);

    return () => window.clearTimeout(timeout);
  }, []);

  function saveEntries(nextEntries: PurchaseEntry[]) {
    setEntries(nextEntries);
    localStorage.setItem(PURCHASE_STORAGE_KEY, JSON.stringify(nextEntries));
  }

  function decide(id: number, status: "freigegeben" | "abgelehnt") {
    if (!selectedApprover || !isApprover(selectedApprover)) {
      toast.error("Freigabe nicht möglich", {
        description: "Wähle eine berechtigte Person aus.",
      });
      return;
    }

    const nextEntries = entries.map((entry) =>
      entry.id === id
        ? { ...entry, status, decisionBy: selectedApprover }
        : entry,
    );
    saveEntries(nextEntries);
    toast.success(status === "freigegeben" ? "Freigegeben" : "Abgelehnt", {
      description: `Entscheidung von ${selectedApprover}.`,
    });
  }

  const openEntries = entries.filter((entry) => entry.status === "offen");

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
          </CardHeader>
          <CardContent>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground" htmlFor="approver">
                Freigabe durch *
              </label>
              <select
                id="approver"
                value={selectedApprover}
                onChange={(event) => setSelectedApprover(event.target.value)}
                className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
              >
                <option value="">Berechtigte Person auswählen</option>
                {APPROVERS.map((person) => (
                  <option key={person} value={person}>
                    {person}
                  </option>
                ))}
              </select>
            </div>
          </CardContent>
        </Card>

        <Card className="border-black/10">
          <CardHeader>
            <CardTitle className="text-base">
              Offene Freigaben · {openEntries.length}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {openEntries.length === 0 ? (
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
                        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                          <div>
                            <dt className="text-xs text-muted-foreground">Menge</dt>
                            <dd className="font-medium">{entry.quantity} ×</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">Lieferant</dt>
                            <dd className="min-w-0 break-all">
                              <SupplierLink supplier={entry.supplier} />
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">Datum</dt>
                            <dd>{formatDate(entry.date)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">Erfasst von</dt>
                            <dd>{entry.requester}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-muted-foreground">Organisation</dt>
                            <dd>{entry.organization}</dd>
                          </div>
                        </dl>
                        {entry.notes && (
                          <div className="mt-3 rounded-md bg-muted/50 px-3 py-2">
                            <div className="text-xs text-muted-foreground">Notizen</div>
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
                      >
                        <Check />
                        Freigeben
                      </Button>
                      <Button
                        variant="destructive"
                        className="flex-1"
                        onClick={() => decide(entry.id, "abgelehnt")}
                      >
                        <X />
                        Ablehnen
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
                      <Badge
                        variant={entry.status === "freigegeben" ? "default" : "destructive"}
                      >
                        {entry.status === "freigegeben" ? "Freigegeben" : "Abgelehnt"}
                      </Badge>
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
