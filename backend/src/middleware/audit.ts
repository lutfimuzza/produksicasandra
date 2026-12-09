import type { NextFunction, Request, Response } from "express";
import { prisma } from "../lib/core";

declare global {
  namespace Express {
    interface Locals {
      audit?: { entity?: string; entityId?: string | number; summary?: string; action?: string; detail?: unknown };
    }
  }
}

const SENSITIVE = /password|token|secret/i;
function redact(v: unknown, depth = 0): unknown {
  if (v == null || depth > 3) return v;
  if (Array.isArray(v)) return v.slice(0, 30).map((x) => redact(x, depth + 1));
  if (typeof v === "object") {
    return Object.fromEntries(Object.entries(v as object).map(([k, val]) => [k, SENSITIVE.test(k) ? "***" : redact(val, depth + 1)]));
  }
  if (typeof v === "string" && v.length > 300) return v.slice(0, 300) + "…";
  return v;
}

const ACTIONS: Record<string, string> = { POST: "CREATE", PUT: "UPDATE", PATCH: "UPDATE", DELETE: "DELETE" };

/**
 * Audit-log interceptor: setiap mutasi (POST/PUT/PATCH/DELETE) yang selesai dicatat otomatis
 * (siapa, kapan, entitas, ringkasan + payload ter-redact). Handler dapat memperkaya lewat res.locals.audit.
 */
export function auditLog(req: Request, res: Response, next: NextFunction) {
  if (!ACTIONS[req.method]) return next();
  const body = redact(req.body);
  res.on("finish", () => {
    if (!req.user && !req.path.includes("login")) return;
    const a = res.locals.audit ?? {};
    const seg = req.baseUrl.replace(/^\/api\//, "").split("/")[0] || req.path.split("/")[1] || "unknown";
    prisma.auditLog
      .create({
        data: {
          userId: req.user?.id ?? null,
          userName: req.user?.name ?? (req.body?.username as string) ?? null,
          action: a.action ?? ACTIONS[req.method],
          entity: a.entity ?? seg,
          entityId: a.entityId != null ? String(a.entityId) : (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id ?? null),
          summary: a.summary ?? `${req.method} ${req.originalUrl}`.slice(0, 500),
          detail: (a.detail ?? body) as any,
          method: req.method,
          path: req.originalUrl.slice(0, 255),
          statusCode: res.statusCode,
          ip: req.ip ?? null,
        },
      })
      .catch((e) => console.error("[audit] gagal menulis log", e));
  });
  next();
}
