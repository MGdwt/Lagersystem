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
  cost_center: string;
  requester: string;
  organization: Organization;
  status: PurchaseStatus;
  decision_by: string | null;
}

let database: Database.Database | undefined;
const DEFAULT_PURCHASE_RECIPIENT = "m.gilich@deutsche-windtechnik.com";
const DEFAULT_PURCHASE_EMAIL_BODY = [
  "Ein Einkauf wurde freigegeben.",
  "",
  "Titel: {titel}",
  "Menge: {menge}",
  "Lieferant: {lieferant}",
  "Datum: {datum}",
  "Organisation: {organisation}",
  "Erfasst von: {erfasst_von}",
  "Freigegeben von: {freigegeben_von}",
  "Ticketnummer / Bemerkungen: {notizen}",
  "Kostenstellen: {kostenstelle}",
].join("\n");
const LEGACY_DEFAULT_PURCHASE_EMAIL_BODY = [
  "Ein Einkauf wurde freigegeben.",
  "",
  "Titel: {titel}",
  "Menge: {menge}",
  "Lieferant: {lieferant}",
  "Datum: {datum}",
  "Organisation: {organisation}",
  "Erfasst von: {erfasst_von}",
  "Freigegeben von: {freigegeben_von}",
  "Notizen: {notizen}",
].join("\n");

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
      cost_center TEXT NOT NULL DEFAULT '',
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
    CREATE TABLE IF NOT EXISTS purchase_mail_templates (
      organization TEXT PRIMARY KEY,
      body TEXT NOT NULL
    );
  `);
  const purchaseColumns = database
    .prepare("PRAGMA table_info(purchase_entries)")
    .all() as { name: string }[];
  if (!purchaseColumns.some((column) => column.name === "cost_center")) {
    database.exec(
      "ALTER TABLE purchase_entries ADD COLUMN cost_center TEXT NOT NULL DEFAULT ''",
    );
  }
  const insertRecipient = database.prepare(
    "INSERT OR IGNORE INTO purchase_mail_recipients (organization, email) VALUES (?, ?)",
  );
  const insertTemplate = database.prepare(
    "INSERT OR IGNORE INTO purchase_mail_templates (organization, body) VALUES (?, ?)",
  );
  database
    .prepare("UPDATE purchase_mail_templates SET body = ? WHERE body = ?")
    .run(DEFAULT_PURCHASE_EMAIL_BODY, LEGACY_DEFAULT_PURCHASE_EMAIL_BODY);
  for (const organization of ORGANIZATIONS) {
    insertRecipient.run(organization, DEFAULT_PURCHASE_RECIPIENT);
    insertTemplate.run(organization, DEFAULT_PURCHASE_EMAIL_BODY);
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
    costCenter: row.cost_center,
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
        (title, quantity, supplier, purchase_date, notes, cost_center, requester, organization)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.title,
      input.quantity,
      input.supplier,
      input.date,
      input.notes,
      input.costCenter,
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

export function deletePurchase(id: number) {
  const result = getDatabase()
    .prepare("DELETE FROM purchase_entries WHERE id = ?")
    .run(id);
  return result.changes > 0;
}

export function getPurchaseMailSettings() {
  const database = getDatabase();
  const recipientRows = database
    .prepare("SELECT organization, email FROM purchase_mail_recipients")
    .all() as { organization: Organization; email: string }[];
  const templateRows = database
    .prepare("SELECT organization, body FROM purchase_mail_templates")
    .all() as { organization: Organization; body: string }[];

  const recipients = {} as Record<Organization, string>;
  for (const row of recipientRows) recipients[row.organization] = row.email;

  const emailBodies = {} as Record<Organization, string>;
  for (const row of templateRows) emailBodies[row.organization] = row.body;

  return { recipients, emailBodies };
}

export function setPurchaseMailSettings(
  recipients: Record<Organization, string>,
  emailBodies: Record<Organization, string>,
) {
  const database = getDatabase();
  const saveSettings = database.transaction(() => {
    const recipientStatement = database.prepare(
      `INSERT INTO purchase_mail_recipients (organization, email)
       VALUES (?, ?)
       ON CONFLICT(organization) DO UPDATE SET email = excluded.email`,
    );
    const templateStatement = database.prepare(
      `INSERT INTO purchase_mail_templates (organization, body)
       VALUES (?, ?)
       ON CONFLICT(organization) DO UPDATE SET body = excluded.body`,
    );
    for (const organization of ORGANIZATIONS) {
      recipientStatement.run(organization, recipients[organization]);
      templateStatement.run(organization, emailBodies[organization]);
    }
  });

  saveSettings();
  return getPurchaseMailSettings();
}
