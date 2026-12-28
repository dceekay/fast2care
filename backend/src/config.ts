import "dotenv/config";
import { z } from "zod";

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CORS_ORIGINS: z.string().optional(),
  DB_HOST: z.string().default("127.0.0.1"),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_USER: z.string().default("root"),
  DB_PASSWORD: z.string().default(""),
  DB_NAME: z.string().default("fast2care"),
  JWT_SECRET: z.string().min(8).default("fast2care-kano-local-dev-secret-2026"),
});

export type AppConfig = ReturnType<typeof loadConfig>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const parsed = configSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid server configuration: ${parsed.error.message}`);
  }

  const origins = parsed.data.CORS_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (parsed.data.NODE_ENV === "production" && !origins?.length) {
    throw new Error("CORS_ORIGINS must be configured in production.");
  }

  return {
    environment: parsed.data.NODE_ENV,
    port: parsed.data.PORT,
    corsOrigins: origins?.length ? origins : ["http://localhost:5173", "http://127.0.0.1:5173"],
    db: {
      host: parsed.data.DB_HOST,
      port: parsed.data.DB_PORT,
      user: parsed.data.DB_USER,
      password: parsed.data.DB_PASSWORD,
      database: parsed.data.DB_NAME,
    },
    jwtSecret: parsed.data.JWT_SECRET,
  };
}
