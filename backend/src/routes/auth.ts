import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { asyncHandler, env, HttpError, prisma, validate } from "../lib/core";
import { authenticate, loadAuthUser } from "../middleware/auth";

const router = Router();

export async function buildSession(userId: number) {
  const au = await loadAuthUser(userId);
  if (!au) throw new HttpError(401, "Akun tidak aktif");
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const plants = await prisma.plant.findMany({ where: { id: { in: au.plantIds }, isActive: true }, orderBy: { code: "asc" } });
  const allMenus = await prisma.menu.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  const visible = new Set<number>();
  const byId = new Map(allMenus.map((m) => [m.id, m]));
  for (const m of allMenus) {
    if (m.path && au.perms[m.slug]?.view) {
      let cur: typeof m | undefined = m;
      while (cur && !visible.has(cur.id)) {
        visible.add(cur.id);
        cur = cur.parentId ? byId.get(cur.parentId) : undefined;
      }
    }
  }
  const menus = allMenus
    .filter((m) => visible.has(m.id))
    .map((m) => ({ id: m.id, slug: m.slug, label: m.label, path: m.path, icon: m.icon, parentId: m.parentId, sortOrder: m.sortOrder, perms: au.perms[m.slug] ?? null }));
  return {
    user: { id: u.id, name: u.name, username: u.username, email: u.email, avatar: u.avatar, roleId: au.roleId, roleName: au.roleName, isSuperAdmin: au.isSuperAdmin },
    plants: plants.map((p) => ({ id: p.id, code: p.code, name: p.name, city: p.city })),
    menus,
    permissions: au.perms,
  };
}

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false, message: { message: "Terlalu banyak percobaan login. Coba lagi nanti." } });

router.post(
  "/login",
  limiter,
  validate({ body: z.object({ username: z.string().trim().min(1), password: z.string().min(1) }) }),
  asyncHandler(async (req, res) => {
    const { username, password } = req.body;
    const user = await prisma.user.findFirst({ where: { OR: [{ username }, { email: username }] } });
    if (!user || !user.isActive || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, "Username atau password salah");
    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const accessToken = jwt.sign({ sub: user.id }, env.jwtSecret, { expiresIn: env.jwtExpires as any });
    const session = await buildSession(user.id);
    res.locals.audit = { action: "LOGIN", entity: "auth", entityId: user.id, summary: `Login ${user.username}`, detail: { username } };
    res.json({ data: { accessToken, ...session } });
  })
);

router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    res.json({ data: await buildSession(req.user!.id) });
  })
);

router.post(
  "/change-password",
  authenticate,
  validate({ body: z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(6, "minimal 6 karakter") }) }),
  asyncHandler(async (req, res) => {
    const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
    if (!(await bcrypt.compare(req.body.currentPassword, u.passwordHash))) throw new HttpError(400, "Password saat ini salah");
    await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(req.body.newPassword, 10) } });
    res.locals.audit = { entity: "user", entityId: u.id, summary: "Mengganti password sendiri", detail: {} };
    res.json({ data: { ok: true } });
  })
);

export default router;
