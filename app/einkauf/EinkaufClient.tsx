"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShoppingCart,
  ArrowLeft,
  Plus,
  CheckCircle2,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LogoutButton } from "@/components/LogoutButton";
import { PEOPLE } from "@/lib/scanner-types";
import {
  getSupplierHref,
  ORGANIZATIONS,
  type PurchaseEntry,
} from "@/lib/purchase-types";

function getToday() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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

function formatDate(date: string) {
  if (!date) return "";
  const [year, month, day] = date.split("-");
  return `${day}.${month}.${year}`;
}

export default function EinkaufClient({ canApprove }: { canApprove: boolean }) {
  const [title, setTitle] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [supplier, setSupplier] = useState("");
  const [date] = useState(getToday);
  const [notes, setNotes] = useState("");
  const [costCenter, setCostCenter] = useState("");
  const [requester, setRequester] = useState("");
  const [organization, setOrganization] = useState("");
  const [entries, setEntries] = useState<PurchaseEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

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
          throw new Error(
            result.error ?? "Einkäufe konnten nicht geladen werden.",
          );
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

  async function addEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsedQuantity = Number(quantity);
    if (
      !title.trim() ||
      !quantity.trim() ||
      !supplier.trim() ||
      !date ||
      !costCenter.trim() ||
      !requester ||
      !organization
    ) {
      toast.error("Eingabe prüfen", {
        description:
          "Person, Organisation, Titel, Menge, Lieferant, Datum und Kostenstellen sind erforderlich.",
      });
      return;
    }
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      toast.error("Ungültige Menge", {
        description: "Die Menge muss mindestens 1 sein.",
      });
      return;
    }

    setIsSaving(true);
    try {
      const response = await fetch("/scannerpage/api/purchases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          quantity: parsedQuantity,
          supplier: supplier.trim(),
          date,
          notes: notes.trim(),
          costCenter: costCenter.trim(),
          requester,
          organization,
        }),
      });
      const result = (await response.json()) as {
        entry?: PurchaseEntry;
        notificationEmailError?: string;
        error?: string;
      };
      if (!response.ok || !result.entry) {
        throw new Error(
          result.error ?? "Einkauf konnte nicht gespeichert werden.",
        );
      }

      const entry = result.entry;
      setEntries((current) => [entry, ...current]);

      if (result.notificationEmailError) {
        toast.error("Einkauf erfasst, aber Benachrichtigung fehlgeschlagen", {
          description: result.notificationEmailError,
        });
      } else {
        toast.success("Einkauf erfasst", {
          description: `${parsedQuantity} × ${title.trim()} von ${supplier.trim()}`,
        });
      }
      setTitle("");
      setQuantity("1");
      setSupplier("");
      setNotes("");
      setCostCenter("");
      setRequester("");
      setOrganization("");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Einkauf konnte nicht gespeichert werden.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#fafafa] p-4">
      <div className="mx-auto grid w-full max-w-6xl gap-4 sm:grid-cols-[340px_1fr]">
        <Card className="h-fit border-black/10 bg-[#fafafa] sm:sticky sm:top-4">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base tracking-tight">
                <ShoppingCart className="size-4" />
                Einkauf erfassen
              </CardTitle>
              <div className="flex items-center gap-2">
                <LogoutButton />
                {canApprove && (
                  <Button type="button" variant="ghost" size="icon" asChild>
                    <Link
                      href="/einkauf/einstellungen"
                      aria-label="Empfänger für Freigaben verwalten"
                      title="Empfänger verwalten"
                    >
                      <Settings2 />
                    </Link>
                  </Button>
                )}
                <Badge
                  variant="outline"
                  className="border-primary/20 bg-primary/5 text-primary"
                >
                  Einkauf
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            <form className="space-y-3" onSubmit={addEntry} noValidate>
              <div className="space-y-1">
                <label
                  className="text-xs text-muted-foreground"
                  htmlFor="requester"
                >
                  Person *
                </label>
                <select
                  id="requester"
                  value={requester}
                  onChange={(event) => setRequester(event.target.value)}
                  required
                  className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                >
                  <option value="">Name auswählen</option>
                  {PEOPLE.map((person) => (
                    <option key={person} value={person}>
                      {person}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label
                  className="text-xs text-muted-foreground"
                  htmlFor="organization"
                >
                  Organisation *
                </label>
                <select
                  id="organization"
                  value={organization}
                  onChange={(event) => setOrganization(event.target.value)}
                  required
                  className="border-input h-9 w-full rounded-md border bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                >
                  <option value="">Organisation auswählen</option>
                  {ORGANIZATIONS.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  className="text-xs text-muted-foreground"
                  htmlFor="title"
                >
                  Titel *
                </label>
                <Input
                  id="title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Artikelname"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    className="text-xs text-muted-foreground"
                    htmlFor="quantity"
                  >
                    Menge *
                  </label>
                  <Input
                    id="quantity"
                    type="number"
                    min="1"
                    step="1"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label
                    className="text-xs text-muted-foreground"
                    htmlFor="date"
                  >
                    Datum *
                  </label>
                  <Input id="date" type="date" value={date} readOnly required />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  className="text-xs text-muted-foreground"
                  htmlFor="supplier"
                >
                  Lieferant oder Link *
                </label>
                <Input
                  id="supplier"
                  value={supplier}
                  onChange={(event) => setSupplier(event.target.value)}
                  placeholder="Lieferant oder https://..."
                  required
                />
              </div>

              <div className="space-y-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mb-1 w-full"
                  asChild
                >
                  <a
                    href="https://windtechnik-my.sharepoint.com/:b:/r/personal/lprigge_deutsche-windtechnik_de/_layouts/15/onedrive.aspx?id=%2Fpersonal%2Flprigge%5Fdeutsche%2Dwindtechnik%5Fde%2FDocuments%2FMicrosoft%20Teams%2DChatdateien%2FKostenstellen%20ab%2001%2E09%2E2026%203%2Epdf&parent=%2Fpersonal%2Flprigge%5Fdeutsche%2Dwindtechnik%5Fde%2FDocuments%2FMicrosoft%20Teams%2DChatdateien&share=cQpF3o8PbwuUSJW23CSWt6iiEgUDj%2DXTndcvhPYfMkcIrVbExg"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Kostenstellen-Organigramm
                  </a>
                </Button>
                <label
                  className="text-xs text-muted-foreground"
                  htmlFor="costCenter"
                >
                  Kostenstellen *
                </label>
                <Input
                  id="costCenter"
                  value={costCenter}
                  onChange={(event) => setCostCenter(event.target.value)}
                  placeholder="Kostenstelle eingeben"
                  required
                />
              </div>

              <div className="space-y-1">
                <label
                  className="text-xs text-muted-foreground"
                  htmlFor="notes"
                >
                  Ticketnummer / Bemerkungen
                </label>
                <textarea
                  id="notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  className="border-input min-h-20 w-full resize-y rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]"
                  placeholder="Optional"
                />
              </div>

              <div className="flex gap-2">
                <Button type="submit" className="flex-1" disabled={isSaving}>
                  <Plus />
                  {isSaving ? "Speichern…" : "Erfassen"}
                </Button>
                {canApprove && (
                  <Button type="button" variant="outline" asChild>
                    <Link href="/einkauf/freigabe">
                      <CheckCircle2 />
                      Freigabe
                    </Link>
                  </Button>
                )}
                <Button type="button" variant="outline" asChild>
                  <Link href="/scanner">
                    <ArrowLeft />
                    Lager
                  </Link>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="border-black/10">
          <CardHeader>
            <CardTitle className="text-base">Erfasste Einkäufe</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                Einkäufe werden geladen…
              </p>
            ) : entries.length === 0 ? (
              <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                Noch keine Einkäufe erfasst.
              </p>
            ) : (
              <div className="space-y-2">
                {entries.map((entry) => (
                  <div key={entry.id} className="rounded-lg border p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="text-lg font-semibold leading-tight">
                          {entry.title}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          Bestellnummer: {entry.orderNumber}
                        </div>
                        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                          <div>
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Menge
                            </dt>
                            <dd className="font-medium">{entry.quantity} ×</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Lieferant
                            </dt>
                            <dd className="min-w-0 break-all">
                              <SupplierLink supplier={entry.supplier} />
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Datum
                            </dt>
                            <dd>{formatDate(entry.date)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Kostenstellen
                            </dt>
                            <dd>{entry.costCenter}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Erfasst von
                            </dt>
                            <dd>{entry.requester}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                              Organisation
                            </dt>
                            <dd>{entry.organization}</dd>
                          </div>
                          {entry.decisionBy && entry.status !== "offen" && (
                            <div className="rounded-md bg-muted/50 p-2 sm:col-span-2">
                              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                {entry.status === "freigegeben"
                                  ? "Freigegeben von"
                                  : "Abgelehnt von"}
                              </dt>
                              <dd className="mt-1 font-medium">
                                {entry.decisionBy}
                              </dd>
                            </div>
                          )}
                        </dl>
                      </div>
                      <Badge
                        variant={
                          entry.status === "freigegeben"
                            ? "default"
                            : entry.status === "abgelehnt"
                              ? "destructive"
                              : "secondary"
                        }
                      >
                        {entry.status === "offen"
                          ? "Offen"
                          : entry.status === "freigegeben"
                            ? "Freigegeben"
                            : "Abgelehnt"}
                      </Badge>
                    </div>
                    {entry.notes && (
                      <div className="mt-3 rounded-md bg-muted/50 px-3 py-2">
                        <div className="text-xs text-muted-foreground">
                          Ticketnummer / Bemerkungen
                        </div>
                        <p className="mt-1 text-sm">{entry.notes}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
