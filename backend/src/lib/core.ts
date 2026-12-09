import "dotenv/config";
import { PrismaClient, Prisma } from "@prisma/client";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { z, ZodTypeAny } from "zod";

export const prisma = new PrismaClient();
export const D = (v: Prisma.Decimal.Value) => new Prisma.Decimal(v);
export type Tx = Prisma.TransactionClient;

export const env = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: process.env.JWT_SECRET ?? "dev-secret-change-me",
  jwtExpires: process.env.JWT_EXPIRES_IN ?? "12h",
  corsOrigin: (process.env.CORS_ORIGIN ?? "http://localhost:3000").split(","),
  uploadDir: process.env.UPLOAD_DIR ?? "uploads",
};

export class HttpError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

/** Validasi body/query/params dengan Zod. Hasil parse menggantikan nilai asli. */
export function validate(schemas: { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny }): RequestHandler {
  return (req, _res, next) => {
    try {
      if (schemas.params) req.params = schemas.params.parse(req.params) as any;
      if (schemas.query) (req as any).validQuery = schemas.query.parse(req.query);
      if (schemas.body) req.body = schemas.body.parse(req.body);
      next();
    } catch (e) {
      next(e);
    }
  };
}

export const idParams = z.object({ id: z.coerce.number().int().positive() });
export const emptyToUndef = (v: unknown) => (v === "" || v === null ? undefined : v);
export const optStr = z.preprocess(emptyToUndef, z.string().trim().optional());
export const numCoerce = z.coerce.number();

/** Jalankan fn; ulangi jika terjadi bentrok unique (P2002) mis. nomor transaksi balapan. */
export async function withRetry<T>(fn: () => Promise<T>, tries = 4): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e: any) {
      if (e?.code === "P2002" && i < tries - 1) continue;
      throw e;
    }
  }
}

export const round2 = (d: Prisma.Decimal) => d.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
export const round4 = (d: Prisma.Decimal) => d.toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP);

const ymd = (d = new Date()) => d.toISOString().slice(0, 10).replace(/-/g, "");

/** Nomor berurut harian: PREFIX-YYYYMMDD-0001 (dilindungi unique + withRetry). */
export async function nextDailyNo(
  tx: Tx,
  prefix: string,
  find: (starts: string) => Promise<string | undefined>
) {
  const base = `${prefix}-${ymd()}-`;
  const last = await find(base);
  const n = last ? Number(last.slice(base.length)) + 1 : 1;
  return base + String(n).padStart(4, "0");
}
