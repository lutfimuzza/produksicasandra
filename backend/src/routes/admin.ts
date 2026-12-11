import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { asyncHandler, emptyToUndef, HttpError, idParams, optStr, prisma, validate } from "../lib/core";
import { can, invalidateAuthCache } from "../middleware/auth";
import { acceptForm, fileOf, removeImage, saveImage } from "../middleware/upload";
import { crudRouter } from "../lib/crud";

const router = Router();
const bool = z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean());

// ───────── USERS ─────────
const userBase = z.object({
  name: z.string().trim().min(1).max(120),
  username: z.string().trim().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/, "hanya huruf, angka, . _ -"),
  email: z.string().trim().email(),
  password: z.preprocess(emptyToUndef, z.string().min(6, "minimal 6 karakter").optional()),
  roleId: z.coerce.number().int().positive(),
  isActive: bool.default(true),
  plantIds: z.array(z.coerce.number().int()).default([]),
});
const userInclude = { role: { select: { id: true, name: true, isSuperAdmin: true } }, plantAccess: { include: { plant: { select: { id: true, code: true, name: true } } } } } as const;
const strip = ({ passwordHash, ...u }: any) => u;

router.post(
  "/users/import-erp",
  can("users", "create"),
  asyncHandler(async (_req, res) => {
    const sourceUsers = await prisma.$queryRaw<{ id: number; username: string; password_hash: string | null }[]>`
      SELECT id, username, password_hash
      FROM erp.users
      ORDER BY id
    `;
    const users: { id: number; username: string; passwordHash: string }[] = [];
    const seenUsernames = new Set<string>();
    let skippedInvalid = 0;
    let skippedExisting = 0;

    for (const source of sourceUsers) {
      const username = source.username;
      const passwordHash = source.password_hash;
      if (!/^[a-zA-Z0-9._-]{3,60}$/.test(username) || !passwordHash || passwordHash.length !== 60) {
        skippedInvalid++;
        continue;
      }
      try {
        bcrypt.getRounds(passwordHash);
      } catch {
        skippedInvalid++;
        continue;
      }
      const key = username.toLowerCase();
      if (seenUsernames.has(key)) {
        skippedExisting++;
        continue;
      }
      seenUsernames.add(key);
      users.push({ id: source.id, username, passwordHash });
    }

    const existingUsers = users.length
      ? await prisma.user.findMany({ where: { username: { in: users.map((user) => user.username) } }, select: { username: true } })
      : [];
    const existingUsernames = new Set(existingUsers.map((user) => user.username.toLowerCase()));
    const newUsers = users.filter((user) => !existingUsernames.has(user.username.toLowerCase()));
    skippedExisting += users.length - newUsers.length;

    let imported = 0;
    if (newUsers.length) {
      imported = await prisma.$transaction(async (tx) => {
        let role = await tx.role.findUnique({ where: { name: "ERP Import (Nonaktif)" } });
        if (role) {
          const permissionCount = await tx.roleMenuPermission.count({ where: { roleId: role.id } });
          if (role.isSuperAdmin || permissionCount) throw new HttpError(409, "Role ERP Import sudah memiliki akses; periksa konfigurasi role terlebih dahulu");
        } else {
          role = await tx.role.create({
            data: { name: "ERP Import (Nonaktif)", description: "Akun impor ERP; lengkapi data dan akses sebelum diaktifkan" },
          });
        }

        const result = await tx.user.createMany({
          data: newUsers.map((user) => ({
            name: user.username,
            username: user.username,
            email: `erp-${user.id}@import.invalid`,
            passwordHash: user.passwordHash,
            roleId: role.id,
            isActive: false,
          })),
          skipDuplicates: true,
        });
        return result.count;
      });
      skippedExisting += newUsers.length - imported;
    }

    res.locals.audit = {
      entity: "user",
      entityId: "erp-import",
      summary: `Import user ERP: ${imported} ditambahkan`,
      detail: { imported, skippedExisting, skippedInvalid },
    };
    res.json({ data: { imported, skippedExisting, skippedInvalid } });
  })
);

router.get(
  "/users",
  can("users", "view"),
  asyncHandler(async (_req, res) => {
    const rows = await prisma.user.findMany({ include: userInclude, orderBy: { name: "asc" } });
    res.json({ data: rows.map(strip) });
  })
);

router.post(
  "/users",
  can("users", "create"),
  ...acceptForm,
  validate({ body: userBase.refine((v) => !!v.password, { message: "password wajib diisi", path: ["password"] }) }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const avatarFile = fileOf(req, "avatar");
    const avatar = avatarFile ? await saveImage(avatarFile, "avatars", 400) : null;
    const user = await prisma.$transaction(async (tx) => {
      const role = await tx.role.findUnique({ where: { id: b.roleId } });
      if (!role) throw new HttpError(400, "Role tidak ditemukan");
      if (role.isSuperAdmin && !req.user!.isSuperAdmin) throw new HttpError(403, "Hanya Super Admin yang dapat memberi role Super Admin");
      return tx.user.create({
        data: {
          name: b.name, username: b.username, email: b.email, roleId: b.roleId, isActive: b.isActive, avatar,
          passwordHash: await bcrypt.hash(b.password, 10),
          plantAccess: { create: [...new Set<number>(b.plantIds)].map((plantId) => ({ plantId })) },
        },
        include: userInclude,
      });
    });
    res.locals.audit = { entity: "user", entityId: user.id, summary: `Membuat user '${user.username}'`, detail: { ...b, password: "***" } };
    res.status(201).json({ data: strip(user) });
  })
);

router.put(
  "/users/:id",
  can("users", "update"),
  ...acceptForm,
  validate({ params: idParams, body: userBase.partial() }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const b = req.body;
    const avatarFile = fileOf(req, "avatar");
    const old = await prisma.user.findUnique({ where: { id }, include: { role: true } });
    if (!old) throw new HttpError(404, "User tidak ditemukan");
    if (old.role.isSuperAdmin && !req.user!.isSuperAdmin) throw new HttpError(403, "Tidak boleh mengubah akun Super Admin");
    if (id === req.user!.id && b.isActive === false) throw new HttpError(400, "Tidak dapat menonaktifkan akun sendiri");
    const avatar = avatarFile ? await saveImage(avatarFile, "avatars", 400) : undefined;
    const user = await prisma.$transaction(async (tx) => {
      if (b.roleId) {
        const role = await tx.role.findUnique({ where: { id: b.roleId } });
        if (!role) throw new HttpError(400, "Role tidak ditemukan");
        if (role.isSuperAdmin && !req.user!.isSuperAdmin) throw new HttpError(403, "Hanya Super Admin yang dapat memberi role Super Admin");
      }
      if (b.plantIds) {
        await tx.userPlantAccess.deleteMany({ where: { userId: id } });
        await tx.userPlantAccess.createMany({ data: [...new Set<number>(b.plantIds)].map((plantId) => ({ userId: id, plantId })) });
      }
      return tx.user.update({
        where: { id },
        data: {
          name: b.name, username: b.username, email: b.email, roleId: b.roleId, isActive: b.isActive,
          ...(avatar ? { avatar } : {}),
          ...(b.password ? { passwordHash: await bcrypt.hash(b.password, 10) } : {}),
        },
        include: userInclude,
      });
    });
    if (avatar) await removeImage(old.avatar);
    invalidateAuthCache(id);
    res.locals.audit = { entity: "user", entityId: id, summary: `Mengubah user '${user.username}'${b.password ? " (reset password)" : ""}`, detail: { ...b, password: b.password ? "***" : undefined } };
    res.json({ data: strip(user) });
  })
);

router.delete(
  "/users/:id",
  can("users", "delete"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user!.id) throw new HttpError(400, "Tidak dapat menghapus akun sendiri");
    const u = await prisma.user.delete({ where: { id } });
    await removeImage(u.avatar);
    res.locals.audit = { entity: "user", entityId: id, summary: `Menghapus user '${u.username}'` };
    res.json({ data: { id } });
  })
);

// ───────── ROLES ─────────
const permSchema = z.object({
  menuId: z.coerce.number().int(),
  canView: z.boolean().default(false), canCreate: z.boolean().default(false), canUpdate: z.boolean().default(false),
  canDelete: z.boolean().default(false), canApprove: z.boolean().default(false),
});
const roleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: optStr,
  isSuperAdmin: z.boolean().default(false),
  isActive: z.boolean().default(true),
  permissions: z.array(permSchema).default([]),
});

router.get(
  "/roles",
  can(["roles", "users"], "view"),
  asyncHandler(async (_req, res) => {
    const rows = await prisma.role.findMany({ include: { _count: { select: { users: true } }, permissions: true }, orderBy: { id: "asc" } });
    res.json({ data: rows });
  })
);

router.post(
  "/roles",
  can("roles", "create"),
  validate({ body: roleSchema }),
  asyncHandler(async (req, res) => {
    const { permissions, ...rest } = req.body;
    if (rest.isSuperAdmin && !req.user!.isSuperAdmin) throw new HttpError(403, "Hanya Super Admin yang dapat membuat role Super Admin");
    const role = await prisma.$transaction((tx) =>
      tx.role.create({ data: { ...rest, permissions: { create: permissions.filter((p: any) => p.canView || p.canCreate || p.canUpdate || p.canDelete || p.canApprove) } }, include: { permissions: true } })
    );
    res.locals.audit = { entity: "role", entityId: role.id, summary: `Membuat role '${role.name}'` };
    res.status(201).json({ data: role });
  })
);

router.put(
  "/roles/:id",
  can("roles", "update"),
  validate({ params: idParams, body: roleSchema.partial() }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { permissions, ...rest } = req.body;
    const old = await prisma.role.findUnique({ where: { id } });
    if (!old) throw new HttpError(404, "Role tidak ditemukan");
    if ((old.isSuperAdmin || rest.isSuperAdmin) && !req.user!.isSuperAdmin) throw new HttpError(403, "Hanya Super Admin yang dapat mengubah role Super Admin");
    if (old.isSuperAdmin && (rest.isSuperAdmin === false || rest.isActive === false) && id === req.user!.roleId)
      throw new HttpError(400, "Tidak dapat menurunkan/menonaktifkan role Anda sendiri");
    const role = await prisma.$transaction(async (tx) => {
      if (permissions) {
        await tx.roleMenuPermission.deleteMany({ where: { roleId: id } });
        const rows = permissions.filter((p: any) => p.canView || p.canCreate || p.canUpdate || p.canDelete || p.canApprove);
        if (rows.length) await tx.roleMenuPermission.createMany({ data: rows.map((p: any) => ({ ...p, roleId: id })) });
      }
      return tx.role.update({ where: { id }, data: rest, include: { permissions: true } });
    });
    invalidateAuthCache();
    res.locals.audit = { entity: "role", entityId: id, summary: `Mengubah role '${role.name}' (hak akses ${permissions ? "diperbarui" : "tetap"})` };
    res.json({ data: role });
  })
);

router.delete(
  "/roles/:id",
  can("roles", "delete"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const count = await prisma.user.count({ where: { roleId: id } });
    if (count) throw new HttpError(409, `Role masih dipakai ${count} user`);
    const r = await prisma.role.delete({ where: { id } });
    res.locals.audit = { entity: "role", entityId: id, summary: `Menghapus role '${r.name}'` };
    res.json({ data: { id } });
  })
);

// ───────── MENUS ─────────
router.use(
  "/menus",
  crudRouter({
    model: "menu",
    slug: "menus",
    label: "menu",
    nameField: "label",
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    schema: z.object({
      slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/, "huruf kecil, angka, strip"),
      label: z.string().trim().min(1).max(100),
      path: z.preprocess((v) => (v === "" ? null : v), z.string().max(150).nullable().optional()),
      icon: z.string().trim().min(1).max(60).default("Circle"),
      parentId: z.preprocess((v) => (v === "" || v === 0 || v === "0" ? null : v), z.coerce.number().int().nullable().optional()),
      sortOrder: z.coerce.number().int().default(0),
      isActive: z.boolean().optional(),
    }),
  })
);

// ───────── PLANTS ─────────
const plantSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(150),
  city: optStr, address: optStr, contact: optStr, picName: optStr,
  isActive: bool.default(true),
  settings: z.any().optional(),
});

router.get(
  "/plants",
  asyncHandler(async (req, res) => {
    const u = req.user!;
    const all = u.isSuperAdmin || u.perms.plants?.view;
    const data = await prisma.plant.findMany({ where: all ? {} : { id: { in: u.plantIds } }, orderBy: { code: "asc" } });
    res.json({ data });
  })
);
router.post(
  "/plants",
  can("plants", "create"),
  ...acceptForm,
  validate({ body: plantSchema }),
  asyncHandler(async (req, res) => {
    const f = fileOf(req, "photo");
    const photo = f ? await saveImage(f, "plants") : null;
    const plant = await prisma.plant.create({ data: { ...req.body, photo } });
    res.locals.audit = { entity: "plant", entityId: plant.id, summary: `Membuat plant '${plant.name}'` };
    res.status(201).json({ data: plant });
  })
);
router.put(
  "/plants/:id",
  can("plants", "update"),
  ...acceptForm,
  validate({ params: idParams, body: plantSchema.partial() }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const old = await prisma.plant.findUnique({ where: { id } });
    if (!old) throw new HttpError(404, "Plant tidak ditemukan");
    const f = fileOf(req, "photo");
    const photo = f ? await saveImage(f, "plants") : undefined;
    const plant = await prisma.plant.update({ where: { id }, data: { ...req.body, ...(photo ? { photo } : {}) } });
    if (photo) await removeImage(old.photo);
    invalidateAuthCache();
    res.locals.audit = { entity: "plant", entityId: id, summary: `Mengubah plant '${plant.name}'` };
    res.json({ data: plant });
  })
);
router.delete(
  "/plants/:id",
  can("plants", "delete"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const p = await prisma.plant.delete({ where: { id: Number(req.params.id) } });
    await removeImage(p.photo);
    res.locals.audit = { entity: "plant", entityId: p.id, summary: `Menghapus plant '${p.name}'` };
    res.json({ data: { id: p.id } });
  })
);

// ───────── APP SETTINGS ─────────
export const publicSettings = Router();
publicSettings.get(
  "/settings/public",
  asyncHandler(async (_req, res) => {
    const rows = await prisma.appSetting.findMany();
    const s = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    res.json({ data: { appName: s.appName ?? "Produksi Casandra", logo: s.logo ?? null } });
  })
);
router.put(
  "/settings",
  can("settings", "update"),
  ...acceptForm,
  validate({ body: z.object({ appName: z.string().trim().min(1).max(80).optional() }) }),
  asyncHandler(async (req, res) => {
    const f = fileOf(req, "logo");
    const entries: Record<string, string> = {};
    if (req.body.appName) entries.appName = req.body.appName;
    if (f) {
      const old = await prisma.appSetting.findUnique({ where: { key: "logo" } });
      entries.logo = await saveImage(f, "app", 512);
      await removeImage(old?.value);
    }
    await prisma.$transaction(Object.entries(entries).map(([key, value]) => prisma.appSetting.upsert({ where: { key }, update: { value }, create: { key, value } })));
    res.locals.audit = { entity: "setting", summary: "Mengubah pengaturan aplikasi", detail: entries };
    res.json({ data: entries });
  })
);

// ───────── AUDIT LOG ─────────
router.get(
  "/audit-logs",
  can("audit-logs", "view"),
  asyncHandler(async (req, res) => {
    const q = req.query as Record<string, string>;
    const page = Math.max(1, Number(q.page) || 1);
    const pageSize = Math.min(100, Number(q.pageSize) || 25);
    const where: any = {};
    if (q.entity) where.entity = q.entity;
    if (q.action) where.action = q.action;
    if (q.userId) where.userId = Number(q.userId);
    if (q.search) where.OR = [{ summary: { contains: q.search } }, { userName: { contains: q.search } }, { path: { contains: q.search } }];
    const [total, data] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({ where, orderBy: { id: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    res.json({ data, meta: { total, page, pageSize } });
  })
);

export default router;
