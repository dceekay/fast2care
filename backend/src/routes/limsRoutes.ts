import express, { type NextFunction, type Request, type Response } from "express";
import type { Pool, RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import type { AppConfig } from "../config.js";
import {
  DEFAULT_ROLE_PERMISSIONS,
  hashPassword,
  signAuthToken,
  verifyAuthToken,
  verifyPassword,
  type AuthTokenPayload,
  type PermissionKey,
  type StaffRole,
} from "../utils/auth.js";

type AuthedRequest = Request & { auth?: AuthTokenPayload };

function parseJsonSafe<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string") return (raw as T) ?? fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapUserRow(row: RowDataPacket) {
  return {
    id: String(row.id),
    username: String(row.username),
    fullName: String(row.full_name),
    phone: String(row.phone ?? ""),
    role: row.role as StaffRole,
    permissions: parseJsonSafe<PermissionKey[]>(row.permissions_json, []),
    isActive: Boolean(row.is_active),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function mapTemplateRow(row: RowDataPacket) {
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    category: String(row.category),
    formType: String(row.form_type),
    specimen: String(row.specimen),
    reportTitle: String(row.report_title),
    priceNgn: Number(row.price_ngn),
    turnaroundTime: String(row.turnaround_time),
    fields: parseJsonSafe(row.fields_json, []),
    notes: String(row.notes ?? ""),
    isActive: Boolean(row.is_active),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapPatientRow(row: RowDataPacket) {
  return {
    id: String(row.id),
    mrn: String(row.mrn),
    fullName: String(row.full_name),
    gender: String(row.gender),
    age: row.age !== null && row.age !== undefined ? Number(row.age) : null,
    phone: String(row.phone ?? ""),
    address: String(row.address ?? ""),
    referringHospital: String(row.referring_hospital ?? ""),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function mapMedicineRow(row: RowDataPacket) {
  return {
    id: String(row.id),
    sku: String(row.sku),
    barcode: row.barcode ? String(row.barcode) : undefined,
    photoDataUrl: row.photo_data_url ? String(row.photo_data_url) : undefined,
    name: String(row.name),
    category: String(row.category),
    unit: String(row.unit),
    batchNumber: String(row.batch_number),
    expiryDate: String(row.expiry_date),
    nafdacNo: String(row.nafdac_no ?? ""),
    stockQty: Number(row.stock_qty),
    reorderLevel: Number(row.reorder_level),
    costPriceNgn: Number(row.cost_price_ngn),
    sellingPriceNgn: Number(row.selling_price_ngn),
    discountEligible: Boolean(row.discount_eligible),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapSaleRow(row: RowDataPacket) {
  return {
    id: String(row.id),
    receiptNo: String(row.receipt_no),
    items: parseJsonSafe(row.items_json, []),
    subtotalNgn: Number(row.subtotal_ngn),
    discountNgn: Number(row.discount_ngn),
    netTotalNgn: Number(row.net_total_ngn),
    paymentMethod: String(row.payment_method),
    customerName: String(row.customer_name),
    customerPhone: String(row.customer_phone ?? ""),
    dispensedBy: String(row.dispensed_by),
    syncStatus: "synced" as const,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function createLimsRouter(pool: Pool, config: AppConfig) {
  const router = express.Router();

  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!token) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    const payload = verifyAuthToken(token, config.jwtSecret);
    if (!payload) {
      res.status(401).json({ error: "Session expired or invalid token" });
      return;
    }
    req.auth = payload;
    next();
  };

  const requirePerm =
    (perm: PermissionKey | PermissionKey[]) =>
    (req: AuthedRequest, res: Response, next: NextFunction) => {
      const perms = req.auth?.permissions ?? [];
      const ok = Array.isArray(perm) ? perm.some((p) => perms.includes(p)) : perms.includes(perm);
      if (!ok) {
        res.status(403).json({ error: "Insufficient permissions" });
        return;
      }
      next();
    };

  // --- AUTH ---
  router.post("/auth/login", async (req, res, next) => {
    try {
      const body = z
        .object({
          username: z.string().min(1),
          password: z.string().min(1),
          rememberMe: z.boolean().optional().default(true),
        })
        .parse(req.body);

      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM staff_users WHERE LOWER(username) = LOWER(?) LIMIT 1",
        [body.username.trim()],
      );
      const row = rows[0];
      if (!row || !verifyPassword(body.password, String(row.password_hash))) {
        res.status(401).json({ error: "Incorrect username or password." });
        return;
      }
      if (!row.is_active) {
        res.status(403).json({ error: "This staff account is disabled." });
        return;
      }
      const user = mapUserRow(row);
      const ttl = body.rememberMe ? 5 * 24 * 60 * 60 : 12 * 60 * 60;
      const token = signAuthToken(
        {
          sub: user.id,
          username: user.username,
          fullName: user.fullName,
          role: user.role,
          permissions: user.permissions,
        },
        config.jwtSecret,
        ttl,
      );
      res.json({ token, user });
    } catch (err) {
      next(err);
    }
  });

  router.get("/auth/me", requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM staff_users WHERE id = ? LIMIT 1",
        [req.auth!.sub],
      );
      if (!rows[0]) {
        res.status(401).json({ error: "Account not found" });
        return;
      }
      res.json({ user: mapUserRow(rows[0]) });
    } catch (err) {
      next(err);
    }
  });

  // --- RBAC USERS ---
  router.get("/users", requireAuth, requirePerm("users.manage"), async (_req, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM staff_users ORDER BY created_at ASC",
      );
      res.json({ users: rows.map(mapUserRow) });
    } catch (err) {
      next(err);
    }
  });

  router.post("/users", requireAuth, requirePerm("users.manage"), async (req, res, next) => {
    try {
      const body = z
        .object({
          username: z.string().min(3),
          password: z.string().min(6),
          fullName: z.string().min(1),
          phone: z.string().optional().default(""),
          role: z.enum(["admin", "reception", "lab_scientist", "lab_technician", "pharmacist", "auditor"]),
          permissions: z.array(z.string()).optional(),
        })
        .parse(req.body);

      const id = `usr-${Date.now().toString(36)}`;
      const perms = body.permissions?.length
        ? body.permissions
        : DEFAULT_ROLE_PERMISSIONS[body.role];

      await pool.query(
        `INSERT INTO staff_users (id, username, password_hash, full_name, phone, role, permissions_json, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          id,
          body.username.trim().toLowerCase(),
          hashPassword(body.password),
          body.fullName.trim(),
          body.phone.trim(),
          body.role,
          JSON.stringify(perms),
        ],
      );
      const [rows] = await pool.query<RowDataPacket[]>("SELECT * FROM staff_users WHERE id = ?", [id]);
      res.status(201).json({ user: mapUserRow(rows[0]!) });
    } catch (err) {
      next(err);
    }
  });

  router.patch("/users/:id", requireAuth, requirePerm("users.manage"), async (req, res, next) => {
    try {
      const body = z
        .object({
          role: z.enum(["admin", "reception", "lab_scientist", "lab_technician", "pharmacist", "auditor"]).optional(),
          permissions: z.array(z.string()).optional(),
          isActive: z.boolean().optional(),
        })
        .parse(req.body);

      const [existingRows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM staff_users WHERE id = ?",
        [req.params.id],
      );
      if (!existingRows[0]) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      const curr = mapUserRow(existingRows[0]);
      await pool.query(
        "UPDATE staff_users SET role = ?, permissions_json = ?, is_active = ? WHERE id = ?",
        [
          body.role ?? curr.role,
          JSON.stringify(body.permissions ?? curr.permissions),
          body.isActive !== undefined ? (body.isActive ? 1 : 0) : curr.isActive ? 1 : 0,
          req.params.id,
        ],
      );
      const [rows] = await pool.query<RowDataPacket[]>("SELECT * FROM staff_users WHERE id = ?", [
        req.params.id,
      ]);
      res.json({ user: mapUserRow(rows[0]!) });
    } catch (err) {
      next(err);
    }
  });

  // --- PUBLIC & STAFF LAB TEMPLATES ---
  router.get("/public/templates", async (_req, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM lab_templates WHERE is_active = 1 ORDER BY code ASC",
      );
      res.json({ templates: rows.map(mapTemplateRow) });
    } catch (err) {
      next(err);
    }
  });

  router.get("/templates", requireAuth, async (_req, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM lab_templates ORDER BY code ASC",
      );
      res.json({ templates: rows.map(mapTemplateRow) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/templates/seed-bulk",
    requireAuth,
    requirePerm("lab.templates"),
    async (req, res, next) => {
      try {
        const items = z.array(z.record(z.string(), z.unknown())).parse(req.body?.templates ?? []);
        let inserted = 0;
        for (const tpl of items) {
          const [result] = await pool.query(
            `INSERT IGNORE INTO lab_templates
             (id, code, name, category, form_type, specimen, report_title, price_ngn, turnaround_time, fields_json, notes, is_active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              String(tpl.id),
              String(tpl.code),
              String(tpl.name),
              String(tpl.category),
              String(tpl.formType ?? "mixed_report"),
              String(tpl.specimen ?? ""),
              String(tpl.reportTitle ?? tpl.name),
              Number(tpl.priceNgn ?? 0),
              String(tpl.turnaroundTime ?? "2HRS"),
              JSON.stringify(tpl.fields ?? []),
              String(tpl.notes ?? ""),
              tpl.isActive === false ? 0 : 1,
            ],
          );
          if ((result as { affectedRows?: number }).affectedRows) inserted += 1;
        }
        res.json({ inserted });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    "/templates/:id/price",
    requireAuth,
    requirePerm("users.manage"),
    async (req, res, next) => {
      try {
        const { priceNgn } = z.object({ priceNgn: z.number().int().min(0) }).parse(req.body);
        await pool.query("UPDATE lab_templates SET price_ngn = ? WHERE id = ?", [
          priceNgn,
          req.params.id,
        ]);
        const [rows] = await pool.query<RowDataPacket[]>(
          "SELECT * FROM lab_templates WHERE id = ?",
          [req.params.id],
        );
        if (!rows[0]) {
          res.status(404).json({ error: "Template not found" });
          return;
        }
        res.json({ template: mapTemplateRow(rows[0]) });
      } catch (err) {
        next(err);
      }
    },
  );

  // --- PATIENTS & LAB REQUESTS ---
  router.get("/patients", requireAuth, requirePerm("reception.read"), async (_req, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM patients ORDER BY created_at DESC LIMIT 300",
      );
      res.json({ patients: rows.map(mapPatientRow) });
    } catch (err) {
      next(err);
    }
  });

  router.post("/patients", requireAuth, requirePerm("reception.create"), async (req, res, next) => {
    try {
      const body = z
        .object({
          fullName: z.string().min(1),
          gender: z.enum(["male", "female", "other"]).default("male"),
          age: z.number().int().min(0).max(130).nullable().optional(),
          phone: z.string().optional().default(""),
          address: z.string().optional().default("Rijiyar Zaki, Kano"),
          referringHospital: z.string().optional().default("Walk-In Self Request"),
        })
        .parse(req.body);

      const [cntRows] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) AS cnt FROM patients");
      const id = `pt-${Date.now().toString(36)}`;
      const mrn = `F2C-PT-${1001 + Number(cntRows[0]?.cnt ?? 0)}`;
      await pool.query(
        `INSERT INTO patients (id, mrn, full_name, gender, age, phone, address, referring_hospital)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, mrn, body.fullName.trim(), body.gender, body.age ?? null, body.phone, body.address, body.referringHospital],
      );
      const [rows] = await pool.query<RowDataPacket[]>("SELECT * FROM patients WHERE id = ?", [id]);
      res.status(201).json({ patient: mapPatientRow(rows[0]!) });
    } catch (err) {
      next(err);
    }
  });

  router.get("/public/verify/lab/:code", async (req, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT r.*, p.mrn, p.full_name AS p_name, p.gender AS p_gender, p.age AS p_age, p.phone AS p_phone, p.address AS p_address, p.referring_hospital AS p_ref, p.created_at AS p_created,
                t.code AS t_code, t.name AS t_name, t.category AS t_cat, t.form_type AS t_form, t.specimen AS t_spec, t.report_title AS t_title, t.price_ngn AS t_price, t.turnaround_time AS t_tat, t.fields_json AS t_fields, t.notes AS t_notes, t.is_active AS t_active, t.created_at AS t_created, t.updated_at AS t_updated
         FROM lab_requests r
         JOIN patients p ON p.id = r.patient_id
         JOIN lab_templates t ON t.id = r.template_id
         WHERE UPPER(r.request_number) = UPPER(?) OR UPPER(r.id) = UPPER(?)
         LIMIT 1`,
        [req.params.code, req.params.code],
      );
      if (!rows[0]) {
        res.status(404).json({ error: "Report not found" });
        return;
      }
      const r = rows[0];
      res.json({
        request: {
          id: String(r.id),
          requestNumber: String(r.request_number),
          patientId: String(r.patient_id),
          templateId: String(r.template_id),
          status: String(r.status),
          paymentMethod: String(r.payment_method),
          discountNgn: Number(r.discount_ngn),
          clinicalNotes: String(r.clinical_notes ?? ""),
          referringHospital: String(r.referring_hospital ?? ""),
          resultValues: parseJsonSafe(r.result_values_json, {}),
          interpretation: String(r.interpretation ?? ""),
          technicianNote: "",
          criticalAlerts: parseJsonSafe(r.critical_alerts_json, []),
          recordedBy: String(r.recorded_by),
          preparedBy: r.prepared_by ? String(r.prepared_by) : null,
          completedBy: r.completed_by ? String(r.completed_by) : null,
          sampleCollectedAt: r.sample_collected_at ? new Date(r.sample_collected_at).toISOString() : null,
          completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
          createdAt: new Date(r.created_at).toISOString(),
          patient: {
            id: String(r.patient_id),
            mrn: String(r.mrn),
            fullName: String(r.p_name),
            gender: String(r.p_gender),
            age: r.p_age !== null ? Number(r.p_age) : null,
            phone: String(r.p_phone ?? ""),
            address: String(r.p_address ?? ""),
            referringHospital: String(r.p_ref ?? ""),
            createdAt: new Date(r.p_created).toISOString(),
          },
          template: {
            id: String(r.template_id),
            code: String(r.t_code),
            name: String(r.t_name),
            category: String(r.t_cat),
            formType: String(r.t_form),
            specimen: String(r.t_spec),
            reportTitle: String(r.t_title),
            priceNgn: Number(r.t_price),
            turnaroundTime: String(r.t_tat),
            fields: parseJsonSafe(r.t_fields, []),
            notes: String(r.t_notes ?? ""),
            isActive: Boolean(r.t_active),
            createdAt: new Date(r.t_created).toISOString(),
            updatedAt: new Date(r.t_updated).toISOString(),
          },
        },
      });
    } catch (err) {
      next(err);
    }
  });

  // --- OFFLINE-FIRST PHARMACY SYNC ENDPOINTS ---
  router.get("/pharmacy/medicines", requireAuth, requirePerm("pharmacy.read"), async (_req, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM pharmacy_medicines ORDER BY name ASC",
      );
      res.json({ medicines: rows.map(mapMedicineRow) });
    } catch (err) {
      next(err);
    }
  });

  router.get("/pharmacy/sales", requireAuth, requirePerm("pharmacy.read"), async (_req, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM pharmacy_sales ORDER BY created_at DESC LIMIT 200",
      );
      res.json({ sales: rows.map(mapSaleRow) });
    } catch (err) {
      next(err);
    }
  });

  router.post(
    "/pharmacy/sync",
    requireAuth,
    requirePerm("pharmacy.dispense"),
    async (req, res, next) => {
      const conn = await pool.getConnection();
      try {
        const body = z
          .object({
            medicines: z.array(z.record(z.string(), z.unknown())).optional().default([]),
            sales: z.array(z.record(z.string(), z.unknown())).optional().default([]),
          })
          .parse(req.body);

        await conn.beginTransaction();

        for (const m of body.medicines) {
          await conn.query(
            `INSERT INTO pharmacy_medicines
             (id, sku, barcode, photo_data_url, name, category, unit, batch_number, expiry_date, nafdac_no, stock_qty, reorder_level, cost_price_ngn, selling_price_ngn, discount_eligible)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               sku = VALUES(sku), barcode = VALUES(barcode), photo_data_url = VALUES(photo_data_url),
               name = VALUES(name), category = VALUES(category),
               unit = VALUES(unit), batch_number = VALUES(batch_number), expiry_date = VALUES(expiry_date),
               nafdac_no = VALUES(nafdac_no), stock_qty = VALUES(stock_qty), reorder_level = VALUES(reorder_level),
               cost_price_ngn = VALUES(cost_price_ngn), selling_price_ngn = VALUES(selling_price_ngn),
               discount_eligible = VALUES(discount_eligible)`,
            [
              String(m.id),
              String(m.sku),
              String(m.barcode ?? ""),
              typeof m.photoDataUrl === "string" && m.photoDataUrl.length > 0 ? m.photoDataUrl : null,
              String(m.name),
              String(m.category),
              String(m.unit),
              String(m.batchNumber),
              String(m.expiryDate),
              String(m.nafdacNo ?? ""),
              Number(m.stockQty ?? 0),
              Number(m.reorderLevel ?? 10),
              Number(m.costPriceNgn ?? 0),
              Number(m.sellingPriceNgn ?? 0),
              m.discountEligible === false ? 0 : 1,
            ],
          );
        }

        let syncedSales = 0;
        for (const s of body.sales) {
          const [resIns] = await conn.query(
            `INSERT IGNORE INTO pharmacy_sales
             (id, receipt_no, items_json, subtotal_ngn, discount_ngn, net_total_ngn, payment_method, customer_name, customer_phone, dispensed_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              String(s.id),
              String(s.receiptNo),
              JSON.stringify(s.items ?? []),
              Number(s.subtotalNgn ?? 0),
              Number(s.discountNgn ?? 0),
              Number(s.netTotalNgn ?? 0),
              String(s.paymentMethod ?? "cash"),
              String(s.customerName ?? "Walk-In Customer"),
              String(s.customerPhone ?? ""),
              String(s.dispensedBy ?? "Fast2Care Pharmacist"),
            ],
          );
          if ((resIns as { affectedRows?: number }).affectedRows) syncedSales += 1;
        }

        await conn.commit();
        res.json({
          status: "synced",
          syncedMedicines: body.medicines.length,
          syncedSales,
        });
      } catch (err) {
        await conn.rollback();
        next(err);
      } finally {
        conn.release();
      }
    },
  );

  // --- AUDIT LOGS & VERDICTS SYNC ---
  router.get(
    "/audit/overview",
    requireAuth,
    requirePerm(["audit.review", "users.manage"]),
    async (_req, res, next) => {
      try {
        const [logRows] = await pool.query<RowDataPacket[]>(
          "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 300",
        );
        const [verdictRows] = await pool.query<RowDataPacket[]>(
          "SELECT * FROM audit_verdicts ORDER BY created_at DESC LIMIT 300",
        );
        res.json({
          logs: logRows.map((r) => ({
            id: String(r.id),
            category: String(r.category),
            severity: String(r.severity),
            actorName: String(r.actor_name),
            actorRole: String(r.actor_role),
            action: String(r.action),
            summary: String(r.summary),
            amountNgn: r.amount_ngn !== null && r.amount_ngn !== undefined ? Number(r.amount_ngn) : undefined,
            createdAt: new Date(r.created_at).toISOString(),
          })),
          verdicts: verdictRows.map((r) => ({
            id: String(r.id),
            targetType: String(r.target_type),
            targetId: String(r.target_id),
            targetLabel: String(r.target_label),
            status: String(r.status),
            expectedQty: r.expected_qty !== null ? Number(r.expected_qty) : undefined,
            countedQty: r.counted_qty !== null ? Number(r.counted_qty) : undefined,
            variance: r.variance !== null ? Number(r.variance) : undefined,
            note: String(r.note ?? ""),
            auditorName: String(r.auditor_name),
            createdAt: new Date(r.created_at).toISOString(),
          })),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post("/audit/sync", requireAuth, async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const body = z
        .object({
          logs: z.array(z.record(z.string(), z.unknown())).optional().default([]),
          verdicts: z.array(z.record(z.string(), z.unknown())).optional().default([]),
        })
        .parse(req.body);

      await conn.beginTransaction();
      let syncedLogs = 0;
      for (const l of body.logs) {
        const [resIns] = await conn.query(
          `INSERT IGNORE INTO audit_logs
           (id, category, severity, actor_name, actor_role, action, summary, amount_ngn)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(l.id),
            String(l.category ?? "audit"),
            String(l.severity ?? "info"),
            String(l.actorName ?? "Staff"),
            String(l.actorRole ?? "staff"),
            String(l.action ?? "Activity"),
            String(l.summary ?? ""),
            l.amountNgn !== undefined && l.amountNgn !== null ? Number(l.amountNgn) : null,
          ],
        );
        if ((resIns as { affectedRows?: number }).affectedRows) syncedLogs += 1;
      }

      let syncedVerdicts = 0;
      for (const v of body.verdicts) {
        await conn.query(
          `INSERT INTO audit_verdicts
           (id, target_type, target_id, target_label, status, expected_qty, counted_qty, variance, note, auditor_name)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             status = VALUES(status), expected_qty = VALUES(expected_qty),
             counted_qty = VALUES(counted_qty), variance = VALUES(variance),
             note = VALUES(note), auditor_name = VALUES(auditor_name)`,
          [
            String(v.id),
            String(v.targetType),
            String(v.targetId),
            String(v.targetLabel),
            String(v.status),
            v.expectedQty !== undefined && v.expectedQty !== null ? Number(v.expectedQty) : null,
            v.countedQty !== undefined && v.countedQty !== null ? Number(v.countedQty) : null,
            v.variance !== undefined && v.variance !== null ? Number(v.variance) : null,
            String(v.note ?? ""),
            String(v.auditorName ?? "Auditor"),
          ],
        );
        syncedVerdicts += 1;
      }

      await conn.commit();
      res.json({ status: "synced", syncedLogs, syncedVerdicts });
    } catch (err) {
      await conn.rollback();
      next(err);
    } finally {
      conn.release();
    }
  });

  return router;
}
