"use client";

import { useState } from "react";
import Link from "next/link";
import { ShoppingCart, ArrowLeft, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LogoutButton } from "@/components/LogoutButton";

interface PurchaseEntry {
  id: number;
  title: string;
  quantity: number;
  supplier: string;
  date: string;
  notes: string;
}

function getToday() {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function SupplierLink({ supplier }: { supplier: string }) {
  const isLink = /^https?:\/\//i.test(supplier);

  if (!isLink) return <span>{supplier}</span>;

  return (
    <a
      href={supplier}
      target="_blank"
      rel="noopener noreferrer"
      className="text-primary underline underline-offset-2"
    >
      {supplier}
    </a>
  );
}

export default function EinkaufClient() {
  const [title, setTitle] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [supplier, setSupplier] = useState("");
  const [date, setDate] = useState(getToday);
  const [notes, setNotes] = useState("");
  const [entries, setEntries] = useState<PurchaseEntry[]>([]);

  function addEntry(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsedQuantity = Number(quantity);
    if (!title.trim() || !quantity.trim() || !supplier.trim() || !date) {
      toast.error("Eingabe prüfen", {
        description: "Titel, Menge, Lieferant und Datum sind erforderlich.",
      });
      return;
    }
    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 1) {
      toast.error("Ungültige Menge", {
        description: "Die Menge muss mindestens 1 sein.",
      });
      return;
    }

    setEntries((current) =>
      [
        {
          id: Date.now(),
          title: title.trim(),
          quantity: parsedQuantity,
          supplier: supplier.trim(),
          date,
          notes: notes.trim(),
        },
        ...current,
      ].slice(0, 20),
    );

    toast.success("Einkauf erfasst", {
      description: `${parsedQuantity} × ${title.trim()} von ${supplier.trim()}`,
    });
    setTitle("");
    setQuantity("1");
    setSupplier("");
    setNotes("");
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
                <Badge variant="outline" className="border-primary/20 bg-primary/5 text-primary">
                  Einkauf
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            <form className="space-y-3" onSubmit={addEntry} noValidate>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground" htmlFor="title">
                  Titel *
                </label>
                <Input
                  id="title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Artikelname oder IPN"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-muted-foreground" htmlFor="quantity">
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
                  <label className="text-xs text-muted-foreground" htmlFor="date">
                    Datum *
                  </label>
                  <Input
                    id="date"
                    type="date"
                    value={date}
                    readOnly
                    required
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-muted-foreground" htmlFor="supplier">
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
                <label className="text-xs text-muted-foreground" htmlFor="notes">
                  Notizen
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
                <Button type="submit" className="flex-1">
                  <Plus />
                  Erfassen
                </Button>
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
            {entries.length === 0 ? (
              <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
                Noch keine Einkäufe erfasst.
              </p>
            ) : (
              <div className="space-y-2">
                {entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold">{entry.title}</div>
                        <div className="text-sm text-muted-foreground">
                          <SupplierLink supplier={entry.supplier} />
                          {entry.date ? ` · ${entry.date}` : ""}
                        </div>
                      </div>
                      <Badge variant="secondary">{entry.quantity} ×</Badge>
                    </div>
                    {entry.notes && (
                      <p className="mt-2 text-sm text-muted-foreground">{entry.notes}</p>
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
