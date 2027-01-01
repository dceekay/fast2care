import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql, { type Pool } from "mysql2/promise";
import type { AppConfig } from "../config.js";
import { DEFAULT_ROLE_PERMISSIONS, hashPassword, type StaffRole } from "../utils/auth.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createDbPool(config: AppConfig): Pool {
  return mysql.createPool({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    waitForConnections: true,
    connectionLimit: 10,
    namedPlaceholders: true,
  });
}

const SEED_STAFF: readonly {
  id: string;
  username: string;
  fullName: string;
  phone: string;
  role: StaffRole;
}[] = [
  { id: "usr-admin-01", username: "admin", fullName: "General Manager (Admin)", phone: "0904 547 8249", role: "admin" },
  { id: "usr-reception-01", username: "reception", fullName: "Amina Sani (Reception)", phone: "0904 547 8249", role: "reception" },
  { id: "usr-scientist-01", username: "scientist", fullName: "MLS Ibrahim Musa", phone: "0813 416 3228", role: "lab_scientist" },
  { id: "usr-tech-01", username: "tech", fullName: "Zainab Abdullahi (Lab Tech)", phone: "0813 416 3228", role: "lab_technician" },
  { id: "usr-radiology-01", username: "radiologist", fullName: "Dr. Hauwa Aliyu (Radiologist)", phone: "0904 547 8249", role: "radiologist" },
  { id: "usr-pharmacy-01", username: "pharmacy", fullName: "Pharm. Fatima Bello", phone: "0813 416 3228", role: "pharmacist" },
  { id: "usr-auditor-01", username: "auditor", fullName: "Mal. Kabir Danjuma (Auditor)", phone: "0904 547 8249", role: "auditor" },
];

export async function initDatabase(pool: Pool): Promise<void> {
  const schemaPath = path.resolve(__dirname, "../../sql/schema.sql");
  const sql = fs
    .readFileSync(schemaPath, "utf8")
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");
  const statements = sql
    .split(/;/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const stmt of statements) {
    await pool.query(stmt);
  }

  // Non-destructive column upgrades for existing local MySQL installations
  const [cols] = await pool.query<mysql.RowDataPacket[]>(
    "SHOW COLUMNS FROM pharmacy_medicines WHERE Field IN ('barcode', 'photo_data_url', 'low_stock_alerted')",
  );
  const existingCols = new Set(cols.map((c) => String(c.Field)));
  if (!existingCols.has("barcode")) {
    await pool.query("ALTER TABLE pharmacy_medicines ADD COLUMN barcode VARCHAR(64) NOT NULL DEFAULT '' AFTER sku");
  }
  if (!existingCols.has("photo_data_url")) {
    await pool.query("ALTER TABLE pharmacy_medicines ADD COLUMN photo_data_url MEDIUMTEXT NULL AFTER barcode");
  }
  if (!existingCols.has("low_stock_alerted")) {
    await pool.query("ALTER TABLE pharmacy_medicines ADD COLUMN low_stock_alerted TINYINT(1) NOT NULL DEFAULT 0 AFTER reorder_level");
  }

  // Ensure default 6 staff accounts exist (non-destructive INSERT IGNORE)
  const defaultPassHash = hashPassword("fast2care123");
  for (const s of SEED_STAFF) {
    await pool.query(
      `INSERT IGNORE INTO staff_users (id, username, password_hash, full_name, phone, role, permissions_json, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        s.id,
        s.username,
        defaultPassHash,
        s.fullName,
        s.phone,
        s.role,
        JSON.stringify(DEFAULT_ROLE_PERMISSIONS[s.role]),
      ],
    );
  }

  // Keep seeded staff accounts aligned with strict role permissions
  for (const s of SEED_STAFF) {
    await pool.query("UPDATE staff_users SET permissions_json = ? WHERE id = ?", [
      JSON.stringify(DEFAULT_ROLE_PERMISSIONS[s.role]),
      s.id,
    ]);
  }
}
