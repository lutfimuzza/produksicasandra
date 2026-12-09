import multer from "multer";
import sharp from "sharp";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { HttpError, env } from "../lib/core";

export const uploadRoot = path.resolve(env.uploadDir);

const mem = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpe?g|png|webp|gif|avif)$/.test(file.mimetype)) cb(null, true);
    else cb(new HttpError(415, "File harus berupa gambar (jpg, png, webp)"));
  },
});

/** Terima multipart (field file apa pun) dan juga JSON biasa. Field `data` (JSON string) di-merge ke req.body. */
export const acceptForm = [
  mem.any(),
  (req: Request, _res: Response, next: NextFunction) => {
    try {
      if (typeof req.body?.data === "string") {
        const { data, ...rest } = req.body;
        req.body = { ...rest, ...JSON.parse(data) };
      }
      next();
    } catch {
      next(new HttpError(400, "Field 'data' bukan JSON yang valid"));
    }
  },
];

export const fileOf = (req: Request, field: string) =>
  (req.files as Express.Multer.File[] | undefined)?.find((f) => f.fieldname === field);

/** Kompres + resize ke WebP, simpan di /uploads/<folder>/, kembalikan path publik. */
export async function saveImage(file: Express.Multer.File, folder: string, maxSize = 1280) {
  const dir = path.join(uploadRoot, folder);
  await fs.mkdir(dir, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(5).toString("hex")}.webp`;
  await sharp(file.buffer)
    .rotate()
    .resize({ width: maxSize, height: maxSize, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toFile(path.join(dir, name));
  return `/uploads/${folder}/${name}`;
}

export async function removeImage(publicPath?: string | null) {
  if (!publicPath?.startsWith("/uploads/")) return;
  const full = path.join(uploadRoot, publicPath.replace("/uploads/", ""));
  if (full.startsWith(uploadRoot)) await fs.rm(full, { force: true });
}
