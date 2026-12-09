import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { HttpError } from "../lib/core";

export function notFound(_req: Request, _res: Response, next: NextFunction) {
  next(new HttpError(404, "Endpoint tidak ditemukan"));
}

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      message: "Validasi gagal: " + err.issues.map((i) => `${i.path.join(".") || "input"} ${i.message}`).join("; "),
      errors: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message, details: err.details });
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return res.status(409).json({ message: `Data duplikat pada ${JSON.stringify(err.meta?.target ?? "field unik")}` });
    if (err.code === "P2003" || err.code === "P2014")
      return res.status(409).json({ message: "Data masih dipakai oleh data lain sehingga tidak dapat dihapus/diubah" });
    if (err.code === "P2025") return res.status(404).json({ message: "Data tidak ditemukan" });
  }
  if (err?.name === "MulterError") return res.status(400).json({ message: `Upload gagal: ${err.message}` });
  console.error(err);
  res.status(500).json({ message: "Terjadi kesalahan pada server" });
}
