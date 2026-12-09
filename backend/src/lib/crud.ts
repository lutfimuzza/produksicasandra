import { Router } from "express";
import { ZodObject, ZodRawShape } from "zod";
import { asyncHandler, HttpError, idParams, prisma, validate } from "../lib/core";
import { can } from "../middleware/auth";

interface CrudOpts {
  model: string;
  slug: string;
  schema: ZodObject<ZodRawShape>;
  searchFields?: string[];
  orderBy?: any;
  include?: any;
  label?: string; // untuk ringkasan audit
  nameField?: string;
}

/**
 * Router CRUD generik untuk data master sederhana.
 * Baca (GET) terbuka untuk semua user terautentikasi (data referensi); tulis dibatasi RBAC menu `slug`.
 */
export function crudRouter(o: CrudOpts) {
  const r = Router();
  const m = () => (prisma as any)[o.model];
  const nameOf = (row: any) => row?.[o.nameField ?? "name"] ?? row?.id;

  r.get(
    "/",
    asyncHandler(async (req, res) => {
      const { search, active } = req.query as Record<string, string | undefined>;
      const where: any = {};
      if (active === "true") where.isActive = true;
      if (search && o.searchFields?.length) where.OR = o.searchFields.map((f) => ({ [f]: { contains: search } }));
      const data = await m().findMany({ where, orderBy: o.orderBy ?? { id: "asc" }, include: o.include, take: 2000 });
      res.json({ data });
    })
  );

  r.get(
    "/:id",
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      const row = await m().findUnique({ where: { id: Number(req.params.id) }, include: o.include });
      if (!row) throw new HttpError(404, "Data tidak ditemukan");
      res.json({ data: row });
    })
  );

  r.post(
    "/",
    can(o.slug, "create"),
    validate({ body: o.schema }),
    asyncHandler(async (req, res) => {
      const row = await m().create({ data: req.body, include: o.include });
      res.locals.audit = { entity: o.model, entityId: row.id, summary: `Membuat ${o.label ?? o.model} '${nameOf(row)}'` };
      res.status(201).json({ data: row });
    })
  );

  r.put(
    "/:id",
    can(o.slug, "update"),
    validate({ params: idParams, body: o.schema.partial() }),
    asyncHandler(async (req, res) => {
      const row = await m().update({ where: { id: Number(req.params.id) }, data: req.body, include: o.include });
      res.locals.audit = { entity: o.model, entityId: row.id, summary: `Mengubah ${o.label ?? o.model} '${nameOf(row)}'` };
      res.json({ data: row });
    })
  );

  r.delete(
    "/:id",
    can(o.slug, "delete"),
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      const row = await m().delete({ where: { id: Number(req.params.id) } });
      res.locals.audit = { entity: o.model, entityId: row.id, summary: `Menghapus ${o.label ?? o.model} '${nameOf(row)}'` };
      res.json({ data: row });
    })
  );
  return r;
}
