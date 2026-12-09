import { Router } from "express";
import { z } from "zod";
import { asyncHandler, D, HttpError, nextDailyNo, optStr, prisma, round2, validate, withRetry } from "../lib/core";
import { assertPlantAccess, can, readPlantIds, writePlantId } from "../middleware/auth";

const router = Router();

const stockInclude = {
  plant: { select: { id: true, code: true, name: true, city: true } },
  recipe: {
    include: {
      master: { include: { category: true, type: true } },
      color: true,
      size: true,
    },
  },
} as const;

const withTotal = (r: any) => ({ ...r, totalValue: round2(D(r.stock).mul(r.hppPerUnit)).toString() });

// ───────── DATA BARANG PRODUKSI (PER PLANT) ─────────
router.get(
  "/plant-stocks",
  asyncHandler(async (req, res) => {
    const { search } = req.query as Record<string, string>;
    const where: any = { plantId: { in: readPlantIds(req) } };
    if (search) where.recipe = { OR: [{ name: { contains: search } }, { sku: { contains: search } }, { master: { name: { contains: search } } }] };
    const rows = await prisma.plantStock.findMany({ where, include: stockInclude, orderBy: [{ plantId: "asc" }, { updatedAt: "desc" }] });
    res.json({ data: rows.map(withTotal) });
  })
);

/** Kirim stok dari Data Barang Produksi (plant) -> Data Barang Keseluruhan secara atomik. */
router.post(
  "/plant-stocks/transfer",
  can("plant-stocks", "update"),
  validate({
    body: z.object({
      plantId: z.coerce.number().int().positive(),
      recipeId: z.coerce.number().int().positive(),
      qty: z.coerce.number().int().positive(),
      note: optStr,
    }),
  }),
  asyncHandler(async (req, res) => {
    const { plantId, recipeId, qty, note } = req.body;
    assertPlantAccess(req, plantId);

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM PlantStock WHERE plantId = ${plantId} AND recipeId = ${recipeId} FOR UPDATE`;
      const ps = await tx.plantStock.findUnique({ where: { plantId_recipeId: { plantId, recipeId } }, include: { recipe: true, plant: true } });
      if (!ps || ps.stock < qty) throw new HttpError(422, `Stok di Data Barang Produksi tidak cukup (tersedia ${ps?.stock ?? 0}, diminta ${qty})`);

      await tx.plantStock.update({ where: { id: ps.id }, data: { stock: { decrement: qty } } });

      const existingOverall = await tx.overallStock.findUnique({ where: { plantId_recipeId: { plantId, recipeId } } });
      if (!existingOverall) {
        await tx.overallStock.create({ data: { plantId, recipeId, stock: qty, hppPerUnit: ps.hppPerUnit } });
      } else {
        const newStock = existingOverall.stock + qty;
        const newVal = D(existingOverall.stock).mul(existingOverall.hppPerUnit).add(D(qty).mul(ps.hppPerUnit));
        const avgHpp = newStock > 0 ? round2(newVal.div(newStock)) : D(ps.hppPerUnit);
        await tx.overallStock.update({ where: { id: existingOverall.id }, data: { stock: newStock, hppPerUnit: avgHpp } });
      }

      await tx.stockMovement.create({
        data: {
          type: "KIRIM_KE_KESELURUHAN",
          plantId,
          recipeId,
          qty,
          hppPerUnit: ps.hppPerUnit,
          refType: "TRANSFER_KESELURUHAN",
          note: note || `Setor dari ${ps.plant.name} ke Data Barang Keseluruhan`,
          createdByName: req.user!.name,
        },
      });
      return ps;
    });

    res.locals.audit = {
      entity: "stock-transfer",
      entityId: `${plantId}-${recipeId}`,
      action: "TRANSFER",
      summary: `Kirim ${qty} pcs '${result.recipe.name}' dari ${result.plant.name} ke Data Barang Keseluruhan`,
    };
    res.json({ data: { ok: true } });
  })
);

// ───────── DATA BARANG KESELURUHAN ─────────
router.get(
  "/overall-stocks",
  asyncHandler(async (req, res) => {
    const { search } = req.query as Record<string, string>;
    const where: any = { plantId: { in: readPlantIds(req) } };
    if (search) where.recipe = { OR: [{ name: { contains: search } }, { sku: { contains: search } }, { master: { msku: { contains: search } } }] };
    const rows = await prisma.overallStock.findMany({ where, include: stockInclude, orderBy: [{ plantId: "asc" }, { updatedAt: "desc" }] });
    res.json({ data: rows.map(withTotal) });
  })
);

router.get(
  "/stock-movements",
  asyncHandler(async (req, res) => {
    const rows = await prisma.stockMovement.findMany({
      where: { plantId: { in: readPlantIds(req) } },
      include: { plant: { select: { id: true, code: true, name: true } }, recipe: { select: { id: true, sku: true, name: true } } },
      orderBy: { id: "desc" },
      take: 300,
    });
    res.json({ data: rows });
  })
);

// ───────── KIRIM KE BRANCH (DRAFT / TAHAP LANJUTAN) ─────────
router.get(
  "/branch-shipments",
  asyncHandler(async (req, res) => {
    const rows = await prisma.branchShipment.findMany({
      where: { plantId: { in: readPlantIds(req) } },
      include: {
        plant: { select: { id: true, code: true, name: true } },
        items: { include: { recipe: { select: { id: true, sku: true, name: true } } } },
      },
      orderBy: { id: "desc" },
    });
    res.json({ data: rows });
  })
);

router.post(
  "/branch-shipments",
  can("branch-shipments", "create"),
  validate({
    body: z.object({
      plantId: z.coerce.number().int().optional(),
      branchName: z.string().trim().min(2).max(150),
      notes: optStr,
      items: z.array(z.object({ recipeId: z.coerce.number().int().positive(), qty: z.coerce.number().int().positive() })).min(1),
    }),
  }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const plantId = writePlantId(req, b.plantId);
    const row = await withRetry(() =>
      prisma.$transaction(async (tx) => {
        const code = await nextDailyNo(tx, "BR", async (s) => (await tx.branchShipment.findFirst({ where: { code: { startsWith: s } }, orderBy: { code: "desc" } }))?.code);
        const stocks = await tx.overallStock.findMany({ where: { plantId, recipeId: { in: b.items.map((i: any) => i.recipeId) } } });
        const items = b.items.map((it: any) => ({
          recipeId: it.recipeId,
          qty: it.qty,
          hppPerUnit: stocks.find((s) => s.recipeId === it.recipeId)?.hppPerUnit ?? 0,
        }));
        return tx.branchShipment.create({
          data: { code, plantId, branchName: b.branchName, notes: b.notes, status: "DRAFT", createdByName: req.user!.name, items: { create: items } },
          include: { plant: { select: { id: true, code: true, name: true } }, items: { include: { recipe: true } } },
        });
      })
    );
    res.locals.audit = { entity: "branch-shipment", entityId: row.id, summary: `Membuat draft pengiriman ke branch ${row.branchName} (${row.code})` };
    res.status(201).json({ data: row });
  })
);

export default router;
