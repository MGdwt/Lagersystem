import "server-only";

import Database from "better-sqlite3";
import { randomInt } from "node:crypto";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  CO_KG_ORGANIZATIONS,
  ORGANIZATIONS,
  type Organization,
  type PurchaseEntry,
  type PurchaseStatus,
} from "@/lib/purchase-types";

interface PurchaseRow {
  id: number;
  order_number: string;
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
  "Bestellnummer: {order_number}",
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
const PREVIOUS_DEFAULT_PURCHASE_EMAIL_BODY = [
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

function generateOrderNumber() {
  const now = new Date();
  const yearMonth = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const randomCode = String(randomInt(0, 1_000_000)).padStart(6, "0");
  return `${yearMonth}${randomCode}`;
}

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

  const db = new Database(dbPath);
  database = db;
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.exec(`
    CREATE TABLE IF NOT EXISTS purchase_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL,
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
    CREATE TABLE IF NOT EXISTS purchase_pending_mail_recipients (
      organization TEXT PRIMARY KEY,
      emails TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS purchase_mail_templates (
      organization TEXT PRIMARY KEY,
      body TEXT NOT NULL
    );
  `);
  const purchaseColumns = db
    .prepare("PRAGMA table_info(purchase_entries)")
    .all() as { name: string }[];
  if (!purchaseColumns.some((column) => column.name === "order_number")) {
    db.exec("ALTER TABLE purchase_entries ADD COLUMN order_number TEXT");
  }
  if (!purchaseColumns.some((column) => column.name === "cost_center")) {
    db.exec(
      "ALTER TABLE purchase_entries ADD COLUMN cost_center TEXT NOT NULL DEFAULT ''",
    );
  }
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS purchase_entries_order_number ON purchase_entries (order_number)",
  );
  const backfillOrderNumbers = db.transaction(() => {
    const entries = db
      .prepare(
        "SELECT id FROM purchase_entries WHERE order_number IS NULL OR order_number = ''",
      )
      .all() as { id: number }[];
    const updateOrderNumber = db.prepare(
      "UPDATE OR IGNORE purchase_entries SET order_number = ? WHERE id = ?",
    );

    for (const entry of entries) {
      let updated = false;
      for (let attempt = 0; attempt < 100; attempt += 1) {
        if (updateOrderNumber.run(generateOrderNumber(), entry.id).changes === 1) {
          updated = true;
          break;
        }
      }
      if (!updated) {
        throw new Error(`Could not assign a unique order number to purchase ${entry.id}.`);
      }
    }
  });
  backfillOrderNumbers();
  const insertRecipient = db.prepare(
    "INSERT OR IGNORE INTO purchase_mail_recipients (organization, email) VALUES (?, ?)",
  );
  const insertPendingRecipient = db.prepare(
    "INSERT OR IGNORE INTO purchase_pending_mail_recipients (organization, emails) VALUES (?, '')",
  );
  const insertTemplate = db.prepare(
    "INSERT OR IGNORE INTO purchase_mail_templates (organization, body) VALUES (?, ?)",
  );
  const legacyCoKgOrganization = "Deutsche Windtechnik GmbH & Co. KG";
  const migrateLegacyCoKg = db.transaction(() => {
    const copyRecipients = db.prepare(
      `INSERT OR IGNORE INTO purchase_mail_recipients (organization, email)
       SELECT ?, email FROM purchase_mail_recipients WHERE organization = ?`,
    );
    const copyPendingRecipients = db.prepare(
      `INSERT OR IGNORE INTO purchase_pending_mail_recipients (organization, emails)
       SELECT ?, emails FROM purchase_pending_mail_recipients WHERE organization = ?`,
    );
    const copyTemplates = db.prepare(
      `INSERT OR IGNORE INTO purchase_mail_templates (organization, body)
       SELECT ?, body FROM purchase_mail_templates WHERE organization = ?`,
    );

    for (const organization of [
      CO_KG_ORGANIZATIONS.osnabrueck,
      CO_KG_ORGANIZATIONS.ostenfeld,
      CO_KG_ORGANIZATIONS.bremen,
    ]) {
      copyRecipients.run(organization, legacyCoKgOrganization);
      copyPendingRecipients.run(organization, legacyCoKgOrganization);
      copyTemplates.run(organization, legacyCoKgOrganization);
    }

    db
      .prepare("UPDATE purchase_entries SET organization = ? WHERE organization = ?")
      .run(CO_KG_ORGANIZATIONS.ostenfeld, legacyCoKgOrganization);
    db
      .prepare("DELETE FROM purchase_mail_recipients WHERE organization = ?")
      .run(legacyCoKgOrganization);
    db
      .prepare("DELETE FROM purchase_pending_mail_recipients WHERE organization = ?")
      .run(legacyCoKgOrganization);
    db
      .prepare("DELETE FROM purchase_mail_templates WHERE organization = ?")
      .run(legacyCoKgOrganization);
  });
  migrateLegacyCoKg();
  db
    .prepare("UPDATE purchase_mail_templates SET body = ? WHERE body = ?")
    .run(DEFAULT_PURCHASE_EMAIL_BODY, LEGACY_DEFAULT_PURCHASE_EMAIL_BODY);
  db
    .prepare("UPDATE purchase_mail_templates SET body = ? WHERE body = ?")
    .run(DEFAULT_PURCHASE_EMAIL_BODY, PREVIOUS_DEFAULT_PURCHASE_EMAIL_BODY);
  for (const organization of ORGANIZATIONS) {
    insertRecipient.run(organization, DEFAULT_PURCHASE_RECIPIENT);
    insertPendingRecipient.run(organization);
    insertTemplate.run(organization, DEFAULT_PURCHASE_EMAIL_BODY);
  }

  return db;
}

function toPurchaseEntry(row: PurchaseRow): PurchaseEntry {
  return {
    id: row.id,
    orderNumber: row.order_number,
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
  input: Omit<PurchaseEntry, "id" | "orderNumber" | "status" | "decisionBy">,
) {
  const database = getDatabase();
  const insertPurchase = database.prepare(
    `INSERT INTO purchase_entries
      (order_number, title, quantity, supplier, purchase_date, notes, cost_center, requester, organization)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(order_number) DO NOTHING`,
  );

  let purchaseId: number | undefined;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const result = insertPurchase.run(
      generateOrderNumber(),
      input.title,
      input.quantity,
      input.supplier,
      input.date,
      input.notes,
      input.costCenter,
      input.requester,
      input.organization,
    );
    if (result.changes === 1) {
      purchaseId = Number(result.lastInsertRowid);
      break;
    }
  }
  if (purchaseId === undefined) {
    throw new Error("Could not generate a unique order number.");
  }

  const entry = getPurchase(purchaseId);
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
  const pendingRecipientRows = database
    .prepare("SELECT organization, emails FROM purchase_pending_mail_recipients")
    .all() as { organization: Organization; emails: string }[];
  const templateRows = database
    .prepare("SELECT organization, body FROM purchase_mail_templates")
    .all() as { organization: Organization; body: string }[];

  const recipients = {} as Record<Organization, string>;
  for (const row of recipientRows) recipients[row.organization] = row.email;

  const pendingRecipients = {} as Record<Organization, string>;
  for (const row of pendingRecipientRows) {
    pendingRecipients[row.organization] = row.emails;
  }

  const emailBodies = {} as Record<Organization, string>;
  for (const row of templateRows) emailBodies[row.organization] = row.body;

  return { recipients, pendingRecipients, emailBodies };
}

export function setPurchaseMailSettings(
  recipients: Record<Organization, string>,
  pendingRecipients: Record<Organization, string>,
  emailBodies: Record<Organization, string>,
) {
  const database = getDatabase();
  const saveSettings = database.transaction(() => {
    const recipientStatement = database.prepare(
      `INSERT INTO purchase_mail_recipients (organization, email)
       VALUES (?, ?)
       ON CONFLICT(organization) DO UPDATE SET email = excluded.email`,
    );
    const pendingRecipientStatement = database.prepare(
      `INSERT INTO purchase_pending_mail_recipients (organization, emails)
       VALUES (?, ?)
       ON CONFLICT(organization) DO UPDATE SET emails = excluded.emails`,
    );
    const templateStatement = database.prepare(
      `INSERT INTO purchase_mail_templates (organization, body)
       VALUES (?, ?)
       ON CONFLICT(organization) DO UPDATE SET body = excluded.body`,
    );
    for (const organization of ORGANIZATIONS) {
      recipientStatement.run(organization, recipients[organization]);
      pendingRecipientStatement.run(
        organization,
        pendingRecipients[organization],
      );
      templateStatement.run(organization, emailBodies[organization]);
    }
  });

  saveSettings();
  return getPurchaseMailSettings();
}
