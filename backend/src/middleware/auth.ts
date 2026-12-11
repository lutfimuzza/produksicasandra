import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { HttpError, env, prisma } from "../lib/core";

export type Action = "view" | "create" | "update" | "delete" | "approve";
export interface PermSet { view: boolean; create: boolean; update: boolean; delete: boolean; approve: boolean }
export interface AuthUser {
  id: number;
  name: string;
  username: string;
  roleId: number;
  roleName: string;
  isSuperAdmin: boolean;
  plantIds: number[]; // plant yang boleh diakses
  perms: Record<string, PermSet>; // slug menu -> hak akses
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const authCache = new Map<number, { user: AuthUser; exp: number }>();
const AUTH_CACHE_TTL_MS = 30_000;

export function invalidateAuthCache(userId?: number) {
  if (userId !== undefined) authCache.delete(userId);
  else authCache.clear();
}

export async function loadAuthUser(userId: number): Promise<AuthUser | null> {
  const cached = authCache.get(userId);
  if (cached && cached.exp > Date.now()) return cached.user;

  const u = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      role: { include: { permissions: { include: { menu: true } } } },
      plantAccess: { include: { plant: true } },
    },
  });
  if (!u || !u.isActive || !u.role.isActive) {
    authCache.delete(userId);
    return null;
  }
  let plantIds: number[];
  if (u.role.isSuperAdmin) {
    plantIds = (await prisma.plant.findMany({ where: { isActive: true }, select: { id: true } })).map((p) => p.id);
  } else {
    plantIds = u.plantAccess.filter((a) => a.plant.isActive).map((a) => a.plantId);
  }
  const perms: Record<string, PermSet> = {};
  if (u.role.isSuperAdmin) {
    const menus = await prisma.menu.findMany();
    for (const m of menus) perms[m.slug] = { view: true, create: true, update: true, delete: true, approve: true };
  } else {
    for (const p of u.role.permissions) {
      perms[p.menu.slug] = { view: p.canView, create: p.canCreate, update: p.canUpdate, delete: p.canDelete, approve: p.canApprove };
    }
  }
  const authUser: AuthUser = { id: u.id, name: u.name, username: u.username, roleId: u.roleId, roleName: u.role.name, isSuperAdmin: u.role.isSuperAdmin, plantIds, perms };
  authCache.set(userId, { user: authUser, exp: Date.now() + AUTH_CACHE_TTL_MS });
  return authUser;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const h = req.headers.authorization;
    if (!h?.startsWith("Bearer ")) throw new HttpError(401, "Token tidak ditemukan");
    let payload: any;
    try {
      payload = jwt.verify(h.slice(7), env.jwtSecret);
    } catch {
      throw new HttpError(401, "Token tidak valid atau kedaluwarsa");
    }
    const user = await loadAuthUser(payload.sub);
    if (!user) throw new HttpError(401, "Akun tidak aktif atau tidak ditemukan");
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

/** RBAC per menu + aksi. Lebih dari satu slug = salah satu cukup (mis. data referensi lintas modul). */
export const can = (slug: string | string[], action: Action) => (req: Request, _res: Response, next: NextFunction) => {
  const u = req.user!;
  const slugs = Array.isArray(slug) ? slug : [slug];
  if (u.isSuperAdmin || slugs.some((s) => u.perms[s]?.[action])) return next();
  next(new HttpError(403, `Anda tidak memiliki hak akses '${action}' untuk modul ini`));
};

/**
 * Plant yang dipakai untuk membaca data. Header `x-plant-id` / query `plantId`:
 * angka = plant spesifik (harus dalam hak akses), "all"/kosong = semua plant yang boleh diakses.
 */
export function readPlantIds(req: Request): number[] {
  const u = req.user!;
  const raw = (req.headers["x-plant-id"] ?? req.query.plantId) as string | undefined;
  if (!raw || raw === "all") return u.plantIds;
  const id = Number(raw);
  if (!u.plantIds.includes(id)) throw new HttpError(403, "Anda tidak memiliki akses ke plant tersebut");
  return [id];
}

/** Plant untuk operasi tulis: wajib satu plant spesifik yang diizinkan. */
export function writePlantId(req: Request, bodyPlantId?: number | null): number {
  const u = req.user!;
  const raw = bodyPlantId ?? (req.headers["x-plant-id"] as string | undefined);
  const id = Number(raw);
  if (!raw || raw === "all" || !Number.isFinite(id)) throw new HttpError(400, "Pilih satu plant aktif terlebih dahulu (bukan 'Semua Plant')");
  if (!u.plantIds.includes(id)) throw new HttpError(403, "Anda tidak memiliki akses ke plant tersebut");
  return id;
}

export function assertPlantAccess(req: Request, plantId: number) {
  if (!req.user!.plantIds.includes(plantId)) throw new HttpError(403, "Anda tidak memiliki akses ke plant tersebut");
}
