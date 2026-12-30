import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import type { Pool } from "mysql2/promise";
import type { AppConfig } from "./config.js";
import { createLimsRouter } from "./routes/limsRoutes.js";

const services = [
  {
    id: "pharmacy",
    name: "Pharmacy",
    description: "Everyday prescriptions, advice, and essential health products.",
  },
  {
    id: "diagnostics",
    name: "Diagnostics",
    description: "Convenient diagnostic services with clear next steps.",
  },
  {
    id: "clinic",
    name: "Clinic",
    description: "Thoughtful care from a team that puts you first.",
  },
] as const;

export function createApp(config: AppConfig, pool?: Pool) {
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error("Origin is not allowed by CORS."));
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      maxAge: 600,
    }),
  );
  app.use(express.json({ limit: "10mb", strict: true }));
  app.use("/api", (_request, response, next) => {
    response.setHeader("Cache-Control", "no-store");
    next();
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 500,
      standardHeaders: "draft-8",
      legacyHeaders: false,
    }),
  );

  app.get("/api/health", async (_request, response) => {
    if (!pool) {
      response.status(200).json({ status: "ok", database: "not_configured" });
      return;
    }
    try {
      await pool.query("SELECT 1");
      response.status(200).json({
        status: "ok",
        database: "connected",
        dbName: config.db.database,
      });
    } catch {
      response.status(503).json({
        status: "degraded",
        database: "disconnected",
        dbName: config.db.database,
      });
    }
  });

  app.get("/api/services", (_request, response) => {
    response.status(200).json({ services });
  });

  if (pool) {
    app.use("/api", createLimsRouter(pool, config));
  }

  app.use((_request, response) => {
    response.status(404).json({ error: "Not found" });
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (config.environment !== "test") {
      console.error("Request failed", error);
    }

    const status =
      typeof error === "object" &&
      error !== null &&
      "status" in error &&
      typeof error.status === "number" &&
      error.status >= 400 &&
      error.status < 500
        ? error.status
        : error instanceof Error && error.name === "ZodError"
          ? 400
          : 500;

    response.status(status).json({
      error: status === 500 ? "Internal server error" : "Invalid request",
    });
  };

  app.use(errorHandler);

  return app;
}
