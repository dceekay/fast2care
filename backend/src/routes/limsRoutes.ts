import express, { type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { randomUUID } from "node:crypto";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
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

  // Real-time Server-Sent Events (SSE) hub for instant Reception <-> Lab/Radiology <-> Admin alerts
  type SseClient = { userId: string; role: StaffRole; res: Response };
  const sseClients = new Set<SseClient>();

  const broadcastSse = (roles: readonly StaffRole[] | "all", event: {
    type: string;
    title: string;
    body: string;
    url?: string;
    pendingLabCount?: number;
    pendingRadiologyCount?: number;
    department?: "lab" | "radiology";
    requestNumber?: string;
  }) => {
    const payload = `data: ${JSON.stringify({ ...event, ts: new Date().toISOString() })}\n\n`;
    for (const client of sseClients) {
      if (roles === "all" || roles.includes(client.role)) {
        try {
          client.res.write(payload);
        } catch {
          sseClients.delete(client);
        }
      }
    }
  };

  const notifyRoles = async (
    executor: Pick<Pool, "query">,
    roles: readonly StaffRole[],
    input: { type: string; title: string; body: string },
  ) => {
    if (roles.length === 0) return;
    const placeholders = roles.map(() => "?").join(",");
    const [users] = await executor.query<RowDataPacket[]>(
      `SELECT id FROM staff_users WHERE role IN (${placeholders}) AND is_active = 1`,
      [...roles],
    );
    for (const u of users) {
      const notifId = `ntf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      await executor.query(
        `INSERT INTO staff_notifications (id, recipient_user_id, type, title, body)
         VALUES (?, ?, ?, ?, ?)`,
        [notifId, String(u.id), input.type, input.title, input.body],
      );
    }
  };

  const getPendingCounts = async (
    executor: Pick<Pool, "query">,
  ): Promise<{ pendingLabCount: number; pendingRadiologyCount: number }> => {
    const [rows] = await executor.query<RowDataPacket[]>(
      `SELECT
         SUM(CASE WHEN t.category = 'Radiology' THEN 1 ELSE 0 END) AS rad_cnt,
         SUM(CASE WHEN t.category <> 'Radiology' THEN 1 ELSE 0 END) AS lab_cnt
       FROM lab_requests r
       JOIN lab_templates t ON t.id = r.template_id
       WHERE r.status = 'pending'`,
    );
    return {
      pendingLabCount: Number(rows[0]?.lab_cnt ?? 0),
      pendingRadiologyCount: Number(rows[0]?.rad_cnt ?? 0),
    };
  };

  router.get("/events/stream", async (req, res) => {
    const rawToken =
      typeof req.query.token === "string"
        ? req.query.token.trim()
        : (req.headers.authorization?.startsWith("Bearer ")
            ? req.headers.authorization.slice(7).trim()
            : "");
    const payload = rawToken ? verifyAuthToken(rawToken, config.jwtSecret) : null;
    if (!payload) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const client: SseClient = { userId: payload.sub, role: payload.role, res };
    sseClients.add(client);

    const counts = await getPendingCounts(pool).catch(() => ({
      pendingLabCount: 0,
      pendingRadiologyCount: 0,
    }));
    res.write(
      `data: ${JSON.stringify({
        type: "connected",
        ...counts,
        ts: new Date().toISOString(),
      })}\n\n`,
    );

    const heartbeat = setInterval(() => {
      try {
        res.write(": ping\n\n");
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(client);
      }
    }, 25000);

    req.on("close", () => {
      clearInterval(heartbeat);
      sseClients.delete(client);
    });
  });
  const highValueSaleThresholdNgn = 250_000;

  const notifyAdmins = async (
    conn: PoolConnection,
    notification: { type: "low_stock" | "high_sale"; title: string; body: string },
  ) => {
    const [admins] = await conn.query<RowDataPacket[]>(
      "SELECT id FROM staff_users WHERE role = 'admin' AND is_active = 1",
    );
    for (const admin of admins) {
      await conn.query(
        `INSERT INTO staff_notifications (id, recipient_user_id, type, title, body)
         VALUES (?, ?, ?, ?, ?)`,
        [`notif-${randomUUID()}`, String(admin.id), notification.type, notification.title, notification.body],
      );
    }
  };

  const recordShiftAudit = async (
    conn: PoolConnection,
    input: { actorName: string; action: string; summary: string; severity?: "info" | "warning" },
  ) => {
    await conn.query(
      `INSERT INTO audit_logs (id, category, severity, actor_name, actor_role, action, summary)
       VALUES (?, 'auth', ?, ?, 'pharmacist', ?, ?)`,
      [`act-${randomUUID()}`, input.severity ?? "info", input.actorName, input.action, input.summary],
    );
  };

  const ensurePharmacyShift = async (userId: string, fullName: string) => {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const [lockRows] = await conn.query<RowDataPacket[]>(
        "SELECT GET_LOCK('fast2care_pharmacy_shift_handoff', 5) AS acquired",
      );
      if (Number(lockRows[0]?.acquired) !== 1) {
        throw new Error("Could not safely acquire the pharmacy shift handoff lock.");
      }
      const [rows] = await conn.query<RowDataPacket[]>(
        "SELECT * FROM pharmacy_shifts WHERE status IN ('active', 'on_break') ORDER BY started_at DESC",
      );
      const openShifts = rows;
      const otherShifts = openShifts.filter((row) => String(row.staff_user_id) !== userId);
      for (const prior of otherShifts) {
        const priorName = String(prior.staff_name);
        await conn.query(
          "UPDATE pharmacy_shifts SET status = 'closed', ended_at = CURRENT_TIMESTAMP, end_reason = 'handoff' WHERE id = ? AND status IN ('active', 'on_break')",
          [String(prior.id)],
        );
        await recordShiftAudit(conn, {
          actorName: priorName,
          action: "Pharmacy Shift Handed Over",
          summary: `${priorName}'s shift was closed because ${fullName} signed in.`,
        });
      }

      const own = openShifts.find((row) => String(row.staff_user_id) === userId);
      let shiftId = own ? String(own.id) : `shift-${randomUUID()}`;
      const sameDay = own && asDate(own.started_at).toDateString() === new Date().toDateString();
      const hasBeenInactive = own && String(own.status) === "active"
        && Date.now() - asDate(own.last_activity_at).getTime() > 30 * 60 * 1000;
      if (own && sameDay && !hasBeenInactive) {
        if (String(own.status) === "on_break") {
          await conn.query(
            "UPDATE pharmacy_shifts SET status = 'active', last_activity_at = CURRENT_TIMESTAMP, break_started_at = NULL WHERE id = ?",
            [shiftId],
          );
          await recordShiftAudit(conn, {
            actorName: fullName,
            action: "Pharmacy Shift Resumed",
            summary: `${fullName} resumed the pharmacy shift.`,
          });
        } else {
          await conn.query(
            "UPDATE pharmacy_shifts SET last_activity_at = CURRENT_TIMESTAMP WHERE id = ?",
            [shiftId],
          );
        }
      } else {
        if (own) {
          await conn.query(
            "UPDATE pharmacy_shifts SET status = 'closed', ended_at = CURRENT_TIMESTAMP, end_reason = 'inactivity' WHERE id = ?",
            [String(own.id)],
          );
          await recordShiftAudit(conn, {
            actorName: fullName,
            action: "Pharmacy Shift Auto-Closed",
            summary: `${fullName}'s prior shift was closed when a new shift started.`,
            severity: "warning",
          });
        }
        shiftId = `shift-${randomUUID()}`;
        await conn.query(
          `INSERT INTO pharmacy_shifts (id, staff_user_id, staff_name, status)
           VALUES (?, ?, ?, 'active')`,
          [shiftId, userId, fullName],
        );
        await recordShiftAudit(conn, {
          actorName: fullName,
          action: "Pharmacy Shift Started",
          summary: `${fullName} started a pharmacy shift.`,
        });
      }

      const [currentRows] = await conn.query<RowDataPacket[]>(
        "SELECT * FROM pharmacy_shifts WHERE id = ? LIMIT 1",
        [shiftId],
      );
      await conn.commit();
      return currentRows[0] ?? null;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      await conn.query("SELECT RELEASE_LOCK('fast2care_pharmacy_shift_handoff')").catch(() => {});
      conn.release();
    }
  };

  const asDate = (value: unknown) => (value instanceof Date ? value : new Date(String(value)));

  const mapShift = (row: RowDataPacket | null) =>
    row
      ? {
          id: String(row.id),
          userId: String(row.staff_user_id),
          fullName: String(row.staff_name),
          status: String(row.status),
          startedAt: asDate(row.started_at).toISOString(),
          lastActiveAt: asDate(row.last_activity_at).toISOString(),
          breakStartedAt: row.break_started_at ? asDate(row.break_started_at).toISOString() : undefined,
          endedAt: row.ended_at ? asDate(row.ended_at).toISOString() : undefined,
          endReason: row.end_reason ? String(row.end_reason) : undefined,
        }
      : null;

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

  // --- AUTH (Anti-Bot + Strict Rate Limiting + Brute-Force Lockout) ---
  const loginRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 15,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many sign-in attempts from this network. Please wait 15 minutes." },
  });

  const failedLogins = new Map<string, { count: number; lockedUntil: number }>();

  router.post("/auth/login", loginRateLimiter, async (req, res, next) => {
    try {
      const body = z
        .object({
          username: z.string().min(1).max(80),
          password: z.string().min(1).max(160),
          rememberMe: z.boolean().optional().default(true),
          botCheck: z
            .object({
              honeypot: z.string().optional(),
              elapsedMs: z.number().optional(),
              humanVerified: z.boolean().optional(),
            })
            .optional(),
        })
        .parse(req.body);

      const clientIp = req.ip || req.socket.remoteAddress || "unknown";
      const cleanUser = body.username.trim().toLowerCase();
      const lockKey = `${clientIp}:${cleanUser}`;
      const now = Date.now();

      // 1. Server-side honeypot & rapid automated POST detection
      const botTrap =
        (body.botCheck?.honeypot && body.botCheck.honeypot.trim().length > 0) ||
        (typeof body.botCheck?.elapsedMs === "number" && body.botCheck.elapsedMs < 400);
      if (botTrap) {
        await pool
          .query(
            `INSERT INTO audit_logs (id, category, severity, actor_name, actor_role, action, summary)
             VALUES (?, 'auth', 'flag', ?, 'unknown', 'Automated Bot Blocked', ?)`,
            [
              `act-${randomUUID()}`,
              cleanUser || "Unknown Bot",
              `Blocked automated sign-in attempt from ${clientIp} (honeypot/timing check).`,
            ],
          )
          .catch(() => {});
        res.status(403).json({ error: "Automated sign-in attempt blocked by security policy." });
        return;
      }

      // 2. Brute-force lockout check
      const prior = failedLogins.get(lockKey);
      if (prior && prior.lockedUntil > now) {
        const waitSec = Math.ceil((prior.lockedUntil - now) / 1000);
        res.status(429).json({
          error: `Account temporarily locked due to multiple failed sign-in attempts. Try again in ${waitSec}s.`,
        });
        return;
      }

      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM staff_users WHERE LOWER(username) = LOWER(?) LIMIT 1",
        [body.username.trim()],
      );
      const row = rows[0];
      if (!row || !verifyPassword(body.password, String(row.password_hash))) {
        const nextCount = (prior?.count ?? 0) + 1;
        const lockedUntil = nextCount >= 5 ? now + 5 * 60 * 1000 : 0;
        failedLogins.set(lockKey, { count: nextCount, lockedUntil });
        if (lockedUntil > 0) {
          await pool
            .query(
              `INSERT INTO audit_logs (id, category, severity, actor_name, actor_role, action, summary)
               VALUES (?, 'auth', 'flag', ?, 'unknown', 'Brute-Force Attempt Blocked', ?)`,
              [
                `act-${randomUUID()}`,
                cleanUser,
                `5 consecutive failed login attempts for @${cleanUser} from ${clientIp}. Locked for 5 minutes.`,
              ],
            )
            .catch(() => {});
        }
        res.status(401).json({ error: "Incorrect username or password." });
        return;
      }
      if (!row.is_active) {
        res.status(403).json({ error: "This staff account is disabled." });
        return;
      }
      failedLogins.delete(lockKey);
      const user = mapUserRow(row);
      await pool.query(
        `INSERT INTO audit_logs (id, category, severity, actor_name, actor_role, action, summary)
         VALUES (?, 'auth', 'info', ?, ?, 'Staff Sign In', ?)` ,
        [`act-${randomUUID()}`, user.fullName, user.role, `${user.fullName} (@${user.username}) signed into the portal.`],
      );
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
      const pharmacyShift = user.role === "pharmacist"
        ? mapShift(await ensurePharmacyShift(user.id, user.fullName))
        : null;
      res.json({ token, user, pharmacyShift });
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

  router.post("/pharmacy/shift/start", requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      if (req.auth!.role !== "pharmacist") {
        res.status(403).json({ error: "Only pharmacists can start a pharmacy shift." });
        return;
      }
      const shift = await ensurePharmacyShift(req.auth!.sub, req.auth!.fullName);
      res.json({ shift: mapShift(shift) });
    } catch (err) {
      next(err);
    }
  });

  router.get("/pharmacy/shift", requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      if (req.auth!.role !== "pharmacist") {
        res.status(403).json({ error: "Only pharmacists have pharmacy shifts." });
        return;
      }
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM pharmacy_shifts WHERE staff_user_id = ? ORDER BY started_at DESC LIMIT 1",
        [req.auth!.sub],
      );
      const shift = rows[0] ?? null;
      if (
        shift &&
        String(shift.status) === "active" &&
        Date.now() - asDate(shift.last_activity_at).getTime() > 30 * 60 * 1000
      ) {
        const conn = await pool.getConnection();
        try {
          const [result] = await conn.query(
            "UPDATE pharmacy_shifts SET status = 'closed', ended_at = CURRENT_TIMESTAMP, end_reason = 'inactivity' WHERE id = ? AND status = 'active'",
            [String(shift.id)],
          );
          if ((result as { affectedRows?: number }).affectedRows) {
            await recordShiftAudit(conn, {
              actorName: String(shift.staff_name),
              action: "Pharmacy Shift Auto-Closed",
              summary: `${String(shift.staff_name)}'s shift was auto-closed after 30 minutes without activity.`,
              severity: "warning",
            });
          }
        } finally {
          conn.release();
        }
        res.json({ shift: { ...mapShift(shift), status: "closed", endReason: "inactivity" } });
        return;
      }
      res.json({ shift: mapShift(shift) });
    } catch (err) {
      next(err);
    }
  });

  router.post("/pharmacy/shift/activity", requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      if (req.auth!.role !== "pharmacist") {
        res.status(403).json({ error: "Only pharmacists can update pharmacy shift activity." });
        return;
      }
      await pool.query(
        "UPDATE pharmacy_shifts SET last_activity_at = CURRENT_TIMESTAMP WHERE staff_user_id = ? AND status = 'active'",
        [req.auth!.sub],
      );
      res.json({ status: "active" });
    } catch (err) {
      next(err);
    }
  });

  router.post("/pharmacy/shift/end", requireAuth, async (req: AuthedRequest, res, next) => {
    try {
      if (req.auth!.role !== "pharmacist") {
        res.status(403).json({ error: "Only pharmacists can end pharmacy shifts." });
        return;
      }
      const body = z.object({ reason: z.enum(["break", "end", "inactivity", "handoff"]) }).parse(req.body);
      const isBreak = body.reason === "break";
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [rows] = await conn.query<RowDataPacket[]>(
          "SELECT * FROM pharmacy_shifts WHERE staff_user_id = ? AND status IN ('active', 'on_break') ORDER BY started_at DESC LIMIT 1 FOR UPDATE",
          [req.auth!.sub],
        );
        const shift = rows[0];
        if (shift) {
          await conn.query(
            isBreak
              ? "UPDATE pharmacy_shifts SET status = 'on_break', break_started_at = CURRENT_TIMESTAMP WHERE id = ?"
              : "UPDATE pharmacy_shifts SET status = 'closed', ended_at = CURRENT_TIMESTAMP, end_reason = ? WHERE id = ?",
            isBreak ? [String(shift.id)] : [body.reason, String(shift.id)],
          );
          await recordShiftAudit(conn, {
            actorName: req.auth!.fullName,
            action: isBreak ? "Pharmacy Break Started" : "Pharmacy Shift Ended",
            summary: isBreak
              ? `${req.auth!.fullName} signed out for a break.`
              : `${req.auth!.fullName}'s shift ended by ${body.reason}.`,
            severity: body.reason === "inactivity" ? "warning" : "info",
          });
        }
        await conn.commit();
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
      res.json({ status: isBreak ? "on_break" : "closed" });
    } catch (err) {
      next(err);
    }
  });

  router.get(
    "/notifications",
    requireAuth,
    requirePerm("users.manage"),
    async (req: AuthedRequest, res, next) => {
      try {
        const [rows] = await pool.query<RowDataPacket[]>(
          `SELECT id, type, title, body, created_at
           FROM staff_notifications
           WHERE recipient_user_id = ? AND read_at IS NULL
           ORDER BY created_at DESC LIMIT 50`,
          [req.auth!.sub],
        );
        res.json({
          notifications: rows.map((row) => ({
            id: String(row.id),
            type: String(row.type),
            title: String(row.title),
            body: String(row.body),
            createdAt: asDate(row.created_at).toISOString(),
          })),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/notifications/:id/read",
    requireAuth,
    requirePerm("users.manage"),
    async (req: AuthedRequest, res, next) => {
      try {
        await pool.query(
          "UPDATE staff_notifications SET read_at = CURRENT_TIMESTAMP WHERE id = ? AND recipient_user_id = ? AND read_at IS NULL",
          [req.params.id, req.auth!.sub],
        );
        res.json({ status: "read" });
      } catch (err) {
        next(err);
      }
    },
  );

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
          role: z.enum(["admin", "reception", "lab_scientist", "lab_technician", "radiologist", "pharmacist", "auditor"]),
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
          role: z.enum(["admin", "reception", "lab_scientist", "lab_technician", "radiologist", "pharmacist", "auditor"]).optional(),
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

  router.get(
    "/lab/requests",
    requireAuth,
    requirePerm(["reception.read", "lab.read", "lab.result", "radiology.read", "radiology.result", "audit.review", "users.manage"]),
    async (_req, res, next) => {
      try {
        const [rows] = await pool.query<RowDataPacket[]>(
          `SELECT r.*, p.mrn, p.full_name AS p_name, p.gender AS p_gender, p.age AS p_age, p.phone AS p_phone, p.address AS p_address, p.referring_hospital AS p_ref, p.created_at AS p_created,
                  t.code AS t_code, t.name AS t_name, t.category AS t_cat, t.form_type AS t_form, t.specimen AS t_spec, t.report_title AS t_title, t.price_ngn AS t_price, t.turnaround_time AS t_tat, t.fields_json AS t_fields, t.notes AS t_notes, t.is_active AS t_active, t.created_at AS t_created, t.updated_at AS t_updated
           FROM lab_requests r
           JOIN patients p ON p.id = r.patient_id
           JOIN lab_templates t ON t.id = r.template_id
           ORDER BY r.created_at DESC
           LIMIT 200`,
        );
        const requests = rows.map((r) => ({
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
          technicianNote: String(r.technician_note ?? ""),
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
        }));
        const pendingLabCount = requests.filter((x) => x.status === "pending" && x.template.category !== "Radiology").length;
        const pendingRadiologyCount = requests.filter((x) => x.status === "pending" && x.template.category === "Radiology").length;
        res.json({ requests, pendingLabCount, pendingRadiologyCount });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/lab/requests",
    requireAuth,
    requirePerm(["reception.create", "lab.create", "users.manage"]),
    async (req: AuthedRequest, res, next) => {
      const conn = await pool.getConnection();
      try {
        const body = z
          .object({
            patient: z.object({
              id: z.string().min(1),
              mrn: z.string().min(1),
              fullName: z.string().min(1),
              gender: z.string().default("male"),
              age: z.number().nullable().optional(),
              phone: z.string().optional().default(""),
              address: z.string().optional().default("Rijiyar Zaki, Kano"),
              referringHospital: z.string().optional().default("Walk-In Self Request"),
            }),
            orders: z.array(
              z.object({
                id: z.string().min(1),
                requestNumber: z.string().min(1),
                templateId: z.string().min(1),
                templateName: z.string().optional().default("Lab Test"),
                category: z.string().optional().default("Laboratory"),
                paymentMethod: z.string().default("cash"),
                discountNgn: z.number().optional().default(0),
                clinicalNotes: z.string().optional().default(""),
                referringHospital: z.string().optional().default(""),
                recordedBy: z.string().optional().default("Reception"),
              }),
            ),
          })
          .parse(req.body);

        await conn.beginTransaction();

        await conn.query(
          `INSERT INTO patients (id, mrn, full_name, gender, age, phone, address, referring_hospital)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), phone = VALUES(phone), age = VALUES(age)`,
          [
            body.patient.id,
            body.patient.mrn,
            body.patient.fullName,
            body.patient.gender,
            body.patient.age ?? null,
            body.patient.phone,
            body.patient.address,
            body.patient.referringHospital,
          ],
        );

        for (const o of body.orders) {
          await conn.query(
            `INSERT IGNORE INTO lab_requests
             (id, request_number, patient_id, template_id, status, payment_method, discount_ngn, clinical_notes, referring_hospital, result_values_json, interpretation, technician_note, critical_alerts_json, recorded_by)
             VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, '{}', '', '', '[]', ?)`,
            [
              o.id,
              o.requestNumber,
              body.patient.id,
              o.templateId,
              o.paymentMethod,
              o.discountNgn,
              o.clinicalNotes,
              o.referringHospital || body.patient.referringHospital,
              o.recordedBy || req.auth?.fullName || "Reception",
            ],
          );
        }

        const radOrders = body.orders.filter((o) => o.category === "Radiology");
        const labOrders = body.orders.filter((o) => o.category !== "Radiology");
        const counts = await getPendingCounts(conn);

        if (labOrders.length > 0) {
          const names = labOrders.map((o) => o.templateName).join(", ");
          await notifyRoles(conn, ["lab_scientist", "lab_technician", "admin"], {
            type: "lab_request_new",
            title: `New Lab Request — ${body.patient.fullName}`,
            body: `${labOrders.length} test(s): ${names}. Collect sample to stop alarm.`,
          });
        }

        if (radOrders.length > 0) {
          const names = radOrders.map((o) => o.templateName).join(", ");
          await notifyRoles(conn, ["radiologist", "admin"], {
            type: "radiology_request_new",
            title: `New Radiology Scan — ${body.patient.fullName}`,
            body: `${radOrders.length} scan(s): ${names}. Start scan to stop alarm.`,
          });
        }

        await conn.commit();

        if (labOrders.length > 0) {
          broadcastSse(["lab_scientist", "lab_technician", "admin"], {
            type: "lab.request.created",
            department: "lab",
            title: `New Lab Request — ${body.patient.fullName}`,
            body: `${labOrders.length} test(s): ${labOrders.map((o) => o.templateName).join(", ")}.`,
            url: "/portal/laboratory",
            ...counts,
            requestNumber: labOrders[0]?.requestNumber,
          });
        }

        if (radOrders.length > 0) {
          broadcastSse(["radiologist", "admin"], {
            type: "lab.request.created",
            department: "radiology",
            title: `New Radiology Scan — ${body.patient.fullName}`,
            body: `${radOrders.length} scan(s): ${radOrders.map((o) => o.templateName).join(", ")}.`,
            url: "/portal/radiology",
            ...counts,
            requestNumber: radOrders[0]?.requestNumber,
          });
        }

        res.status(201).json({ status: "created", count: body.orders.length, ...counts });
      } catch (err) {
        await conn.rollback();
        next(err);
      } finally {
        conn.release();
      }
    },
  );

  router.patch(
    "/lab/requests/:id/collect",
    requireAuth,
    requirePerm(["lab.result", "radiology.result", "users.manage"]),
    async (req: AuthedRequest, res, next) => {
      try {
        await pool.query(
          `UPDATE lab_requests
           SET status = 'sample_collected', sample_collected_at = NOW(), prepared_by = COALESCE(prepared_by, ?)
           WHERE id = ? OR request_number = ?`,
          [req.auth?.fullName ?? "Clinical Staff", req.params.id, req.params.id],
        );
        const counts = await getPendingCounts(pool);
        const title = `Sample / Scan Started — ${req.params.id}`;
        const notifBody = `Updated by ${req.auth?.fullName ?? "Staff"}.`;
        await notifyRoles(pool, ["reception", "admin"], {
          type: "lab_sample_collected",
          title,
          body: notifBody,
        });
        broadcastSse(["lab_scientist", "lab_technician", "radiologist", "reception", "admin"], {
          type: "lab.sample.collected",
          title,
          body: notifBody,
          url: "/portal/reception/orders",
          ...counts,
          requestNumber: String(req.params.id),
        });
        res.json({ status: "sample_collected", ...counts });
      } catch (err) {
        next(err);
      }
    },
  );

  router.patch(
    "/lab/requests/:id/results",
    requireAuth,
    requirePerm(["lab.result", "lab.approve", "radiology.result", "radiology.approve", "users.manage"]),
    async (req: AuthedRequest, res, next) => {
      try {
        const body = z
          .object({
            status: z.enum(["in_progress", "pending_approval", "completed"]),
            resultValues: z.record(z.string(), z.unknown()).optional().default({}),
            interpretation: z.string().optional().default(""),
            technicianNote: z.string().optional().default(""),
            criticalAlerts: z.array(z.string()).optional().default([]),
            patientName: z.string().optional().default("Patient"),
            templateName: z.string().optional().default("Lab Test"),
            requestNumber: z.string().optional().default(String(req.params.id)),
          })
          .parse(req.body);

        await pool.query(
          `UPDATE lab_requests
           SET status = ?, result_values_json = ?, interpretation = ?, technician_note = ?, critical_alerts_json = ?,
               prepared_by = COALESCE(prepared_by, ?),
               sample_collected_at = COALESCE(sample_collected_at, NOW()),
               completed_by = CASE WHEN ? = 'completed' THEN ? ELSE completed_by END,
               completed_at = CASE WHEN ? = 'completed' THEN NOW() ELSE completed_at END
           WHERE id = ? OR request_number = ?`,
          [
            body.status,
            JSON.stringify(body.resultValues),
            body.interpretation,
            body.technicianNote,
            JSON.stringify(body.criticalAlerts),
            req.auth?.fullName ?? "Lab Staff",
            body.status,
            req.auth?.fullName ?? "MLS Scientist",
            body.status,
            req.params.id,
            req.params.id,
          ],
        );

        const counts = await getPendingCounts(pool);

        if (body.status === "pending_approval") {
          const title = `Awaiting Sign-Off — ${body.requestNumber}`;
          const notifBody = `${body.templateName} for ${body.patientName} is ready for approval.`;
          await notifyRoles(pool, ["lab_scientist", "radiologist", "admin"], {
            type: "lab_pending_approval",
            title,
            body: notifBody,
          });
          broadcastSse(["lab_scientist", "radiologist", "admin"], {
            type: "lab.pending_approval",
            title,
            body: notifBody,
            url: "/portal/laboratory",
            ...counts,
            requestNumber: body.requestNumber,
          });
        } else if (body.status === "completed") {
          const title = `Result Ready — ${body.patientName}`;
          const notifBody = `${body.templateName} (${body.requestNumber}) has been signed and is ready for the patient.`;
          await notifyRoles(pool, ["reception", "admin", "auditor"], {
            type: "lab_report_ready",
            title,
            body: notifBody,
          });
          broadcastSse(["reception", "admin", "auditor", "lab_scientist", "lab_technician", "radiologist"], {
            type: "lab.report.ready",
            title,
            body: notifBody,
            url: "/portal/reception/orders",
            ...counts,
            requestNumber: body.requestNumber,
          });
        }

        res.json({ status: body.status, ...counts });
      } catch (err) {
        next(err);
      }
    },
  );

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

  router.get("/pharmacy/intakes", requireAuth, requirePerm(["pharmacy.read", "audit.review", "users.manage"]), async (_req, res, next) => {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT * FROM pharmacy_stock_intakes ORDER BY created_at DESC LIMIT 300",
      );
      res.json({
        intakes: rows.map((row) => ({
          id: String(row.id),
          grnNumber: String(row.grn_number),
          medicineId: String(row.medicine_id),
          sku: String(row.sku),
          medicineName: String(row.medicine_name),
          unit: String(row.unit),
          intakeType: String(row.intake_type),
          previousQty: Number(row.previous_qty),
          unitsAdded: Number(row.units_added),
          newQty: Number(row.new_qty),
          dateAdded: String(row.date_added),
          batchNumber: String(row.batch_number ?? ""),
          expiryDate: String(row.expiry_date ?? ""),
          supplierName: String(row.supplier_name ?? ""),
          invoiceRef: String(row.invoice_ref ?? ""),
          unitCostNgn: Number(row.unit_cost_ngn),
          totalCostNgn: Number(row.total_cost_ngn),
          notes: String(row.notes ?? ""),
          receivedBy: String(row.received_by),
          syncStatus: "synced" as const,
          createdAt: new Date(row.created_at).toISOString(),
        })),
      });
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
            stockIntakes: z.array(z.record(z.string(), z.unknown())).optional().default([]),
          })
          .parse(req.body);

        await conn.beginTransaction();

        const incomingIds = body.medicines.map((medicine) => String(medicine.id ?? "")).filter(Boolean);
        const existingStock = new Map<string, { stockQty: number; reorderLevel: number; alerted: boolean }>();
        if (incomingIds.length > 0) {
          const placeholders = incomingIds.map(() => "?").join(",");
          const [stockRows] = await conn.query<RowDataPacket[]>(
            `SELECT id, stock_qty, reorder_level, low_stock_alerted FROM pharmacy_medicines WHERE id IN (${placeholders})`,
            incomingIds,
          );
          for (const row of stockRows) {
            existingStock.set(String(row.id), {
              stockQty: Number(row.stock_qty),
              reorderLevel: Number(row.reorder_level),
              alerted: Boolean(row.low_stock_alerted),
            });
          }
        }

        for (const m of body.medicines) {
          const medicineId = String(m.id);
          const stockQty = Number(m.stockQty ?? 0);
          const reorderLevel = Number(m.reorderLevel ?? 10);
          const previousStock = existingStock.get(medicineId);
          const crossedIntoLowStock =
            stockQty <= reorderLevel &&
            (!previousStock || !previousStock.alerted);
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
              medicineId,
              String(m.sku),
              String(m.barcode ?? ""),
              typeof m.photoDataUrl === "string" && m.photoDataUrl.length > 0 ? m.photoDataUrl : null,
              String(m.name),
              String(m.category),
              String(m.unit),
              String(m.batchNumber),
              String(m.expiryDate),
              String(m.nafdacNo ?? ""),
              stockQty,
              reorderLevel,
              Number(m.costPriceNgn ?? 0),
              Number(m.sellingPriceNgn ?? 0),
              m.discountEligible === false ? 0 : 1,
            ],
          );
          if (crossedIntoLowStock) {
            await notifyAdmins(conn, {
              type: "low_stock",
              title: `Low stock: ${String(m.name ?? "Medicine")}`,
              body: `${String(m.name ?? "Medicine")} has ${stockQty} ${String(m.unit ?? "units")} left (reorder level: ${reorderLevel}).`,
            });
            await conn.query("UPDATE pharmacy_medicines SET low_stock_alerted = 1 WHERE id = ?", [medicineId]);
          } else if (stockQty > reorderLevel && previousStock?.alerted) {
            await conn.query("UPDATE pharmacy_medicines SET low_stock_alerted = 0 WHERE id = ?", [medicineId]);
          }
        }

        let syncedSales = 0;
        for (const s of body.sales) {
          const createdDate =
            typeof s.createdAt === "string" && !Number.isNaN(Date.parse(s.createdAt))
              ? new Date(s.createdAt)
              : new Date();
          const [resIns] = await conn.query(
            `INSERT IGNORE INTO pharmacy_sales
             (id, receipt_no, items_json, subtotal_ngn, discount_ngn, net_total_ngn, payment_method, customer_name, customer_phone, dispensed_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
              createdDate,
            ],
          );
          if ((resIns as { affectedRows?: number }).affectedRows) {
            syncedSales += 1;
            const saleTotal = Number(s.netTotalNgn ?? 0);
            if (saleTotal >= highValueSaleThresholdNgn) {
              await notifyAdmins(conn, {
                type: "high_sale",
                title: `High-value sale: ₦${saleTotal.toLocaleString("en-NG")}`,
                body: `Receipt ${String(s.receiptNo ?? "")} was recorded by ${String(s.dispensedBy ?? "the pharmacy team")} for ₦${saleTotal.toLocaleString("en-NG")}.`,
              });
            }
          }
        }

        let syncedIntakes = 0;
        for (const intake of body.stockIntakes) {
          const createdDate =
            typeof intake.createdAt === "string" && !Number.isNaN(Date.parse(intake.createdAt))
              ? new Date(intake.createdAt)
              : new Date();
          const [resIntake] = await conn.query(
            `INSERT IGNORE INTO pharmacy_stock_intakes
             (id, grn_number, medicine_id, sku, medicine_name, unit, intake_type, previous_qty, units_added, new_qty, date_added, batch_number, expiry_date, supplier_name, invoice_ref, unit_cost_ngn, total_cost_ngn, notes, received_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              String(intake.id),
              String(intake.grnNumber),
              String(intake.medicineId),
              String(intake.sku ?? ""),
              String(intake.medicineName ?? ""),
              String(intake.unit ?? "Pack"),
              String(intake.intakeType ?? "restock"),
              Number(intake.previousQty ?? 0),
              Number(intake.unitsAdded ?? 0),
              Number(intake.newQty ?? 0),
              String(intake.dateAdded ?? createdDate.toISOString().slice(0, 10)),
              String(intake.batchNumber ?? ""),
              String(intake.expiryDate ?? ""),
              String(intake.supplierName ?? ""),
              String(intake.invoiceRef ?? ""),
              Number(intake.unitCostNgn ?? 0),
              Number(intake.totalCostNgn ?? 0),
              String(intake.notes ?? ""),
              String(intake.receivedBy ?? "Admin"),
              createdDate,
            ],
          );
          if ((resIntake as { affectedRows?: number }).affectedRows) {
            syncedIntakes += 1;
          }
        }

        await conn.commit();
        res.json({
          status: "synced",
          syncedMedicines: body.medicines.length,
          syncedSales,
          syncedIntakes,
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

  // --- EXPENSES & FACILITY SUPPLIES SYNC ---
  router.get(
    "/ops/expenses",
    requireAuth,
    requirePerm(["users.manage", "audit.review"]),
    async (_req, res, next) => {
      try {
        const [rows] = await pool.query<RowDataPacket[]>(
          "SELECT * FROM facility_expenses ORDER BY expense_date DESC, created_at DESC LIMIT 300",
        );
        res.json({
          expenses: rows.map((r) => ({
            id: String(r.id),
            voucherNo: String(r.voucher_no),
            date: String(r.expense_date),
            category: String(r.category),
            title: String(r.title),
            reason: String(r.reason),
            amountNgn: Number(r.amount_ngn),
            paymentMethod: String(r.payment_method),
            paidTo: String(r.paid_to ?? ""),
            recordedBy: String(r.recorded_by),
            syncStatus: "synced" as const,
            createdAt: new Date(r.created_at).toISOString(),
          })),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    "/ops/supplies",
    requireAuth,
    requirePerm(["users.manage", "audit.review"]),
    async (_req, res, next) => {
      try {
        const [rows] = await pool.query<RowDataPacket[]>(
          "SELECT * FROM facility_supplies ORDER BY name ASC",
        );
        res.json({
          supplies: rows.map((r) => ({
            id: String(r.id),
            code: String(r.code),
            name: String(r.name),
            category: String(r.category),
            department: String(r.department),
            unit: String(r.unit),
            stockQty: Number(r.stock_qty),
            reorderLevel: Number(r.reorder_level),
            unitCostNgn: Number(r.unit_cost_ngn),
            lastRestockedAt: String(r.last_restocked_at ?? ""),
            updatedAt: new Date(r.updated_at).toISOString(),
          })),
        });
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    "/ops/sync",
    requireAuth,
    requirePerm("users.manage"),
    async (req, res, next) => {
      const conn = await pool.getConnection();
      try {
        const body = z
          .object({
            expenses: z.array(z.record(z.string(), z.unknown())).optional().default([]),
            supplies: z.array(z.record(z.string(), z.unknown())).optional().default([]),
          })
          .parse(req.body);

        await conn.beginTransaction();
        let syncedExpenses = 0;
        for (const e of body.expenses) {
          const createdDate =
            typeof e.createdAt === "string" && !Number.isNaN(Date.parse(e.createdAt))
              ? new Date(e.createdAt)
              : new Date();
          const [ins] = await conn.query(
            `INSERT IGNORE INTO facility_expenses
             (id, voucher_no, expense_date, category, title, reason, amount_ngn, payment_method, paid_to, recorded_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              String(e.id),
              String(e.voucherNo),
              String(e.date ?? createdDate.toISOString().slice(0, 10)),
              String(e.category ?? "Other"),
              String(e.title ?? "Expense"),
              String(e.reason ?? ""),
              Number(e.amountNgn ?? 0),
              String(e.paymentMethod ?? "cash"),
              String(e.paidTo ?? ""),
              String(e.recordedBy ?? "Admin"),
              createdDate,
            ],
          );
          if ((ins as { affectedRows?: number }).affectedRows) syncedExpenses += 1;
        }

        for (const s of body.supplies) {
          await conn.query(
            `INSERT INTO facility_supplies
             (id, code, name, category, department, unit, stock_qty, reorder_level, unit_cost_ngn, last_restocked_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               name = VALUES(name), category = VALUES(category), department = VALUES(department),
               unit = VALUES(unit), stock_qty = VALUES(stock_qty), reorder_level = VALUES(reorder_level),
               unit_cost_ngn = VALUES(unit_cost_ngn), last_restocked_at = VALUES(last_restocked_at)`,
            [
              String(s.id),
              String(s.code),
              String(s.name),
              String(s.category ?? "Other"),
              String(s.department ?? "General Facility"),
              String(s.unit ?? "Pack"),
              Number(s.stockQty ?? 0),
              Number(s.reorderLevel ?? 3),
              Number(s.unitCostNgn ?? 0),
              String(s.lastRestockedAt ?? ""),
            ],
          );
        }

        await conn.commit();
        res.json({ status: "synced", syncedExpenses, syncedSupplies: body.supplies.length });
      } catch (err) {
        await conn.rollback();
        next(err);
      } finally {
        conn.release();
      }
    },
  );

  return router;
}
