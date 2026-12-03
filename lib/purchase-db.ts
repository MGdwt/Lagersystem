import "server-only";

import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import type { PurchaseEntry, PurchaseStatus } from "@/lib/purchase-types";

interface PurchaseRow {
  id: number;
  title: string;
  quantity: number;
  supplier: string;
  purchase_date: string;
  notes: string;
  requester: string;
  organization: string;
  status: PurchaseStatus;
  decision_by: string | null;
}

let database: Database.Database | undefined;

function getDatabase() {
  if (database) return database;

  const configuredPath = process.env.PURCHASE_DB_PATH?.trim();
  const defaultPath = join(
    homedir(),
    ".it-support-scanner",
    "purchases.sqlite",
  );
  const dbPath = resolve(configuredPath || defaultPath);
  mkdirSync(dirname(dbPath), { recursive: true });

  database = new Database(dbPath);
  database.pragma("journal_mode = WAL");
  database.pragma("busy_timeout = 5000");
  database.exec(`
    CREATE TABLE IF NOT EXISTS purchase_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      supplier TEXT NOT NULL,
      purchase_date TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      requester TEXT NOT NULL,
      organization TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'offen'
        CHECK (status IN ('offen', 'freigegeben', 'abgelehnt')),
      decision_by TEXT
    );
    CREATE INDEX IF NOT EXISTS purchase_entries_status_id
      ON purchase_entries (status, id DESC);
  `);

  return database;
}

function toPurchaseEntry(row: PurchaseRow): PurchaseEntry {
  return {
    id: row.id,
    title: row.title,
    quantity: row.quantity,
    supplier: row.supplier,
    date: row.purchase_date,
    notes: row.notes,
    requester: row.requester,
    organization: row.organization,
    status: row.status,
    ...(row.decision_by ? { decisionBy: row.decision_by } : {}),
  };
}

export function listPurchases() {
  const rows = getDatabase()
    .prepare("SELECT * FROM purchase_entries ORDER BY id DESC")
    .all() as PurchaseRow[];

  return rows.map(toPurchaseEntry);
}

export function getPurchase(id: number) {
  const row = getDatabase()
    .prepare("SELECT * FROM purchase_entries WHERE id = ?")
    .get(id) as PurchaseRow | undefined;

  return row ? toPurchaseEntry(row) : null;
}

export function createPurchase(
  input: Omit<PurchaseEntry, "id" | "status" | "decisionBy">,
) {
  const result = getDatabase()
    .prepare(
      `INSERT INTO purchase_entries
        (title, quantity, supplier, purchase_date, notes, requester, organization)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.title,
      input.quantity,
      input.supplier,
      input.date,
      input.notes,
      input.requester,
      input.organization,
    );

  const entry = getPurchase(Number(result.lastInsertRowid));
  if (!entry) throw new Error("Der gespeicherte Einkauf konnte nicht geladen werden.");
  return entry;
}

export function decidePurchase(
  id: number,
  status: Exclude<PurchaseStatus, "offen">,
  approverEmail: string,
) {
  const result = getDatabase()
    .prepare(
      `UPDATE purchase_entries
       SET status = ?, decision_by = ?
       WHERE id = ? AND status = 'offen'`,
    )
    .run(status, approverEmail, id);

  if (result.changes === 0) return null;
  return getPurchase(id);
}
