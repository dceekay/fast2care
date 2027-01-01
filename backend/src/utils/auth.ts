import crypto from "node:crypto";

export type StaffRole =
  | "admin"
  | "reception"
  | "lab_scientist"
  | "lab_technician"
  | "radiologist"
  | "pharmacist"
  | "auditor";

export type PermissionKey =
  | "reception.read"
  | "reception.create"
  | "lab.read"
  | "lab.create"
  | "lab.result"
  | "lab.approve"
  | "lab.templates"
  | "radiology.read"
  | "radiology.result"
  | "radiology.approve"
  | "pharmacy.read"
  | "pharmacy.dispense"
  | "audit.review"
  | "users.manage";

export const DEFAULT_ROLE_PERMISSIONS: Record<StaffRole, PermissionKey[]> = {
  admin: [
    "reception.read",
    "reception.create",
    "lab.read",
    "lab.create",
    "lab.result",
    "lab.approve",
    "lab.templates",
    "radiology.read",
    "radiology.result",
    "radiology.approve",
    "pharmacy.read",
    "pharmacy.dispense",
    "audit.review",
    "users.manage",
  ],
  reception: ["reception.read", "reception.create", "lab.create"],
  lab_scientist: ["lab.read", "lab.result", "lab.approve", "lab.templates"],
  lab_technician: ["lab.read", "lab.result"],
  radiologist: ["radiology.read", "radiology.result", "radiology.approve"],
  pharmacist: ["pharmacy.read", "pharmacy.dispense"],
  auditor: ["audit.review"],
};

export interface AuthTokenPayload {
  sub: string;
  username: string;
  fullName: string;
  role: StaffRole;
  permissions: PermissionKey[];
  exp: number;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, originalHex] = storedHash.split(":");
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

function b64urlEncode(input: string): string {
  return Buffer.from(input, "utf8")
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function b64urlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}

export function signAuthToken(
  payload: Omit<AuthTokenPayload, "exp">,
  secret: string,
  ttlSeconds = 60 * 60 * 24 * 5,
): string {
  const header = b64urlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const fullPayload: AuthTokenPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = b64urlEncode(JSON.stringify(fullPayload));
  const signature = crypto
    .createHmac("sha256", secret)
    .update(`${header}.${body}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${header}.${body}.${signature}`;
}

export function verifyAuthToken(token: string, secret: string): AuthTokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    if (!header || !body || !sig) return null;
    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${header}.${body}`)
      .digest("base64")
      .replace(/=/g, "")
      .replace(/\+/g, "-")
      .replace(/\//g, "_");
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(b64urlDecode(body)) as AuthTokenPayload;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}
