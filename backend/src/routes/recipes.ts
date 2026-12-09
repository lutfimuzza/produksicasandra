import { Router } from "express";
import { z } from "zod";
import { asyncHandler, D, HttpError, idParams, optStr, prisma, round2, Tx, validate, withRetry } from "../lib/core";
import { can } from "../middleware/auth";
import { acceptForm, fileOf, removeImage, saveImage } from "../middleware/upload";
import { convertMaterialQty, loadConversionGraph } from "../lib/units";

const router = Router();

async function isRecipeCodeUsed(tx: Tx, code: string): Promise<boolean> {
  const [master, recipe, erpMatches] = await Promise.all([
    tx.masterRecipe.findUnique({ where: { msku: code }, select: { id: true } }),
    tx.productRecipe.findUnique({ where: { sku: code }, select: { id: true } }),
    tx.$queryRaw<{ used: number | bigint }[]>`
      SELECT
        EXISTS (SELECT 1 FROM erp.barang WHERE msku = ${code} OR sku = ${code})
        OR EXISTS (SELECT 1 FROM erp.data_barang_produksi WHERE msku = ${code} OR sku = ${code})
        OR EXISTS (SELECT 1 FROM erp.data_barang_keseluruhan WHERE msku = ${code} OR sku = ${code})
        AS used
    `,
  ]);
  return Boolean(master || recipe || Number(erpMatches[0]?.used));
}

/** Generate kode unik yang belum digunakan di aplikasi maupun ERP. */
async function nextMsku(tx: Tx): Promise<string> {
  const last = await tx.masterRecipe.findFirst({ orderBy: { msku: "desc" } });
  let candidate = String((last && /^\d+$/.test(last.msku) ? Number(last.msku) : 111666344) + 1);
  while (await isRecipeCodeUsed(tx, candidate)) {
    candidate = String(Number(candidate) + 1);
  }
  return candidate;
}

/** Generate SKU unik turunan yang belum digunakan di aplikasi maupun ERP. */
async function nextSku(tx: Tx, msku: string): Promise<string> {
  let candidate = /^\d+$/.test(msku) ? Number(msku) + 1 : 200000001;
  while (await isRecipeCodeUsed(tx, String(candidate))) {
    candidate++;
  }
  return String(candidate);
}

// ───────── RESEP MASTER (MSKU) ─────────
const masterSchema = z.object({
  msku: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().max(20).optional()),
  name: z.string().trim().min(1).max(150),
  categoryId: z.coerce.number().int().positive(),
  typeId: z.coerce.number().int().positive(),
  description: optStr,
  isActive: z.boolean().optional(),
});

router.get(
  "/master-recipes",
  asyncHandler(async (req, res) => {
    const { search, active } = req.query as Record<string, string>;
    const where: any = {};
    if (active === "true") where.isActive = true;
    if (search) where.OR = [{ msku: { contains: search } }, { name: { contains: search } }];
    const rows = await prisma.masterRecipe.findMany({
      where,
      include: { category: true, type: true, _count: { select: { recipes: true } } },
      orderBy: { id: "desc" },
    });
    res.json({ data: rows });
  })
);

router.post(
  "/master-recipes",
  can("master-recipes", "create"),
  validate({ body: masterSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const row = await withRetry(() =>
      prisma.$transaction(async (tx) => {
        const msku = b.msku || (await nextMsku(tx));
        return tx.masterRecipe.create({
          data: { msku, name: b.name, categoryId: b.categoryId, typeId: b.typeId, description: b.description, isActive: b.isActive ?? true },
          include: { category: true, type: true },
        });
      })
    );
    res.locals.audit = { entity: "master-recipe", entityId: row.id, summary: `Membuat Resep Master ${row.msku} - ${row.name}` };
    res.status(201).json({ data: row });
  })
);

router.put(
  "/master-recipes/:id",
  can("master-recipes", "update"),
  validate({ params: idParams, body: masterSchema.partial() }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const row = await prisma.masterRecipe.update({
      where: { id },
      data: req.body,
      include: { category: true, type: true },
    });
    res.locals.audit = { entity: "master-recipe", entityId: id, summary: `Mengubah Resep Master ${row.msku} - ${row.name}` };
    res.json({ data: row });
  })
);

router.delete(
  "/master-recipes/:id",
  can("master-recipes", "delete"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const row = await prisma.masterRecipe.delete({ where: { id } });
    res.locals.audit = { entity: "master-recipe", entityId: id, summary: `Menghapus Resep Master ${row.msku}` };
    res.json({ data: { id } });
  })
);

// ───────── RESEP BARANG PRODUKSI (SKU) ─────────
const bomItemSchema = z.object({
  materialId: z.coerce.number().int().positive(),
  qty: z.coerce.number().positive(),
  unitId: z.coerce.number().int().positive(),
});

const recipeSchema = z.object({
  sku: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().max(20).optional()),
  masterId: z.coerce.number().int().positive(),
  colorId: z.coerce.number().int().positive(),
  sizeId: z.coerce.number().int().positive(),
  name: z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().max(200).optional()),
  isActive: z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean().default(true)),
  items: z.array(bomItemSchema).min(1, "minimal 1 bahan baku pada BOM"),
});

const recipeInclude = {
  master: { include: { category: true, type: true } },
  color: true,
  size: true,
  items: { include: { material: { include: { unit: true, conversions: { include: { unit: true } }, plant: { select: { id: true, code: true, name: true } } } }, unit: true } },
} as const;

async function computeBomHpp(tx: Tx, items: z.infer<typeof bomItemSchema>[]) {
  const mats = await tx.material.findMany({ where: { id: { in: items.map((i) => i.materialId) } } });
  const graph = await loadConversionGraph(tx);
  let hpp = D(0);
  for (const it of items) {
    const m = mats.find((x) => x.id === it.materialId);
    if (!m) throw new HttpError(400, `Bahan baku id ${it.materialId} tidak ditemukan`);
    const qtyInBase = await convertMaterialQty(tx, m, it.qty, it.unitId, graph);
    hpp = hpp.add(qtyInBase.mul(m.price));
  }
  return round2(hpp);
}

router.get(
  "/product-recipes",
  asyncHandler(async (req, res) => {
    const { search, masterId, active } = req.query as Record<string, string>;
    const where: any = {};
    if (active === "true") where.isActive = true;
    if (masterId) where.masterId = Number(masterId);
    if (search) where.OR = [{ sku: { contains: search } }, { name: { contains: search } }, { master: { msku: { contains: search } } }];
    const rows = await prisma.productRecipe.findMany({ where, include: recipeInclude, orderBy: { id: "desc" } });
    res.json({ data: rows });
  })
);

router.get(
  "/product-recipes/:id",
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const row = await prisma.productRecipe.findUnique({ where: { id: Number(req.params.id) }, include: recipeInclude });
    if (!row) throw new HttpError(404, "Resep barang produksi tidak ditemukan");
    res.json({ data: row });
  })
);

router.post(
  "/product-recipes",
  can("product-recipes", "create"),
  ...acceptForm,
  validate({ body: recipeSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const f = fileOf(req, "photo");
    const photo = f ? await saveImage(f, "recipes") : null;
    const row = await withRetry(() =>
      prisma.$transaction(async (tx) => {
        const [master, color, size] = await Promise.all([
          tx.masterRecipe.findUnique({ where: { id: b.masterId } }),
          tx.color.findUnique({ where: { id: b.colorId } }),
          tx.size.findUnique({ where: { id: b.sizeId } }),
        ]);
        if (!master || !color || !size) throw new HttpError(400, "Resep Master, Warna, atau Ukuran tidak valid");
        const sku = b.sku || (await nextSku(tx, master.msku));
        if (sku === master.msku) throw new HttpError(400, "SKU tidak boleh sama dengan MSKU");
        const name = b.name || [master.name, color.name, size.noPrefix ? null : size.name].filter(Boolean).join(" ");
        const hpp = await computeBomHpp(tx, b.items);
        return tx.productRecipe.create({
          data: {
            sku,
            masterId: b.masterId,
            colorId: b.colorId,
            sizeId: b.sizeId,
            name,
            hpp,
            photo,
            isActive: b.isActive,
            items: { create: b.items },
          },
          include: recipeInclude,
        });
      })
    );
    res.locals.audit = { entity: "product-recipe", entityId: row.id, summary: `Membuat SKU ${row.sku} - ${row.name} (HPP Rp ${row.hpp})` };
    res.status(201).json({ data: row });
  })
);

router.put(
  "/product-recipes/:id",
  can("product-recipes", "update"),
  ...acceptForm,
  validate({ params: idParams, body: recipeSchema }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const b = req.body;
    const f = fileOf(req, "photo");
    const photo = f ? await saveImage(f, "recipes") : undefined;
    const { old, row } = await prisma.$transaction(async (tx) => {
      const old = await tx.productRecipe.findUnique({ where: { id } });
      if (!old) throw new HttpError(404, "Resep barang produksi tidak ditemukan");
      const [master, color, size] = await Promise.all([
        tx.masterRecipe.findUnique({ where: { id: b.masterId } }),
        tx.color.findUnique({ where: { id: b.colorId } }),
        tx.size.findUnique({ where: { id: b.sizeId } }),
      ]);
      if (!master || !color || !size) throw new HttpError(400, "Resep Master, Warna, atau Ukuran tidak valid");
      const sku = b.sku || old.sku;
      if (sku === master.msku) throw new HttpError(400, "SKU tidak boleh sama dengan MSKU");
      const name = b.name || [master.name, color.name, size.noPrefix ? null : size.name].filter(Boolean).join(" ");
      const hpp = await computeBomHpp(tx, b.items);
      await tx.productRecipeItem.deleteMany({ where: { recipeId: id } });
      const row = await tx.productRecipe.update({
        where: { id },
        data: {
          sku,
          masterId: b.masterId,
          colorId: b.colorId,
          sizeId: b.sizeId,
          name,
          hpp,
          isActive: b.isActive,
          ...(photo ? { photo } : {}),
          items: { create: b.items },
        },
        include: recipeInclude,
      });
      return { old, row };
    });
    if (photo) await removeImage(old.photo);
    res.locals.audit = { entity: "product-recipe", entityId: id, summary: `Mengubah SKU ${row.sku} - ${row.name}` };
    res.json({ data: row });
  })
);

router.delete(
  "/product-recipes/:id",
  can("product-recipes", "delete"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const old = await prisma.productRecipe.findUnique({ where: { id } });
    if (!old) throw new HttpError(404, "Resep barang produksi tidak ditemukan");
    await prisma.productRecipe.delete({ where: { id } });
    await removeImage(old.photo);
    res.locals.audit = { entity: "product-recipe", entityId: id, summary: `Menghapus SKU ${old.sku}` };
    res.json({ data: { id } });
  })
);

export default router;
