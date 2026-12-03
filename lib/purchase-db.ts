import "server-only";

import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  ORGANIZATIONS,
  type Organization,
  type PurchaseEntry,
  type PurchaseStatus,
} from "@/lib/purchase-types";

interface PurchaseRow {
  id: number;
  title: string;
  quantity: number;
  supplier: string;
  purchase_date: string;
  notes: string;
  requester: string;
  organization: Organization;
  status: PurchaseStatus;
  decision_by: string | null;
}

let database: Database.Database | undefined;
const DEFAULT_PURCHASE_RECIPIENT = "m.gilich@deutsche-windtechnik.com";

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
    CREATE TABLE IF NOT EXISTS purchase_mail_recipients (
      organization TEXT PRIMARY KEY,
      email TEXT NOT NULL
    );
  `);
  const insertRecipient = database.prepare(
    "INSERT OR IGNORE INTO purchase_mail_recipients (organization, email) VALUES (?, ?)",
  );
  for (const organization of ORGANIZATIONS) {
    insertRecipient.run(organization, DEFAULT_PURCHASE_RECIPIENT);
  }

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

export function getPurchaseRecipients(): Record<Organization, string> {
  const rows = getDatabase()
    .prepare("SELECT organization, email FROM purchase_mail_recipients")
    .all() as { organization: Organization; email: string }[];

  const recipients = {} as Record<Organization, string>;
  for (const row of rows) recipients[row.organization] = row.email;
  return recipients;
}

export function setPurchaseRecipients(
  recipients: Record<Organization, string>,
) {
  const database = getDatabase();
  const saveRecipients = database.transaction(() => {
    const statement = database.prepare(
      `INSERT INTO purchase_mail_recipients (organization, email)
       VALUES (?, ?)
       ON CONFLICT(organization) DO UPDATE SET email = excluded.email`,
    );
    for (const organization of ORGANIZATIONS) {
      statement.run(organization, recipients[organization]);
    }
  });

  saveRecipients();
  return getPurchaseRecipients();
}
