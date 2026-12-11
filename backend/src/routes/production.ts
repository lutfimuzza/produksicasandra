import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { asyncHandler, D, emptyToUndef, HttpError, idParams, nextDailyNo, optStr, prisma, round2, round4, Tx, validate, withRetry } from "../lib/core";
import { assertPlantAccess, can, readPlantIds, writePlantId } from "../middleware/auth";
import { acceptForm, fileOf, removeImage, saveImage } from "../middleware/upload";
import { convertMaterialQty, loadConversionGraph } from "../lib/units";
import { lockMaterials } from "./inventory";

const router = Router();

const prodInclude = {
  plant: { select: { id: true, code: true, name: true } },
  recipe: { include: { master: { include: { category: true, type: true } }, color: true, size: true, items: { include: { material: { include: { unit: true } }, unit: true } } } },
  usages: { include: { material: { include: { unit: true } } } },
  losses: { include: { material: { include: { unit: true } } } },
} as const;

/**
 * Tambah stok ke Data Barang Produksi (PlantStock) secara atomik dengan HPP rata-rata tertimbang
 * jika ada stok sebelumnya, dan catat ke StockMovement.
 */
async function addPlantStock(tx: Tx, plantId: number, recipeId: number, deltaQty: number, hppPerUnit: Prisma.Decimal, prodId: number, note: string, userName: string) {
  if (deltaQty <= 0) return;
  const existing = await tx.plantStock.findUnique({ where: { plantId_recipeId: { plantId, recipeId } } });
  if (!existing) {
    await tx.plantStock.create({ data: { plantId, recipeId, stock: deltaQty, hppPerUnit } });
  } else {
    const newStock = existing.stock + deltaQty;
    const newVal = D(existing.stock).mul(existing.hppPerUnit).add(D(deltaQty).mul(hppPerUnit));
    const avgHpp = newStock > 0 ? round2(newVal.div(newStock)) : hppPerUnit;
    await tx.plantStock.update({ where: { id: existing.id }, data: { stock: newStock, hppPerUnit: avgHpp } });
  }
  await tx.stockMovement.create({
    data: { type: "PRODUKSI_MASUK", plantId, recipeId, qty: deltaQty, hppPerUnit, refType: "PRODUCTION", refId: prodId, note, createdByName: userName },
  });
}

/**
 * Potong bahan baku untuk kebutuhan `qty` unit produksi secara atomik.
 * Menggunakan bahan baku di plant produksi (atau bahan baku pada BOM jika berada di plant yang sama).
 */
async function deductMaterialsForProduction(tx: Tx, prod: any) {
  const items = prod.recipe.items;
  if (!items.length) throw new HttpError(422, "Resep barang produksi tidak memiliki item bahan baku");
  const graph = await loadConversionGraph(tx);
  const materialIds = items.map((i: any) => i.materialId);
  await lockMaterials(tx, materialIds);
  const mats = await tx.material.findMany({ where: { id: { in: materialIds } } });

  let totalMaterialCost = D(0);
  const usageRows: { productionId: number; materialId: number; qtyBase: Prisma.Decimal; unitPrice: Prisma.Decimal; value: Prisma.Decimal }[] = [];

  for (const it of items) {
    const m = mats.find((x) => x.id === it.materialId);
    if (!m) throw new HttpError(400, `Bahan baku id ${it.materialId} tidak ditemukan`);
    const perUnitBase = await convertMaterialQty(tx, m, it.qty, it.unitId, graph);
    const totalNeeded = round4(perUnitBase.mul(prod.qty));
    if (D(m.stock).lt(totalNeeded)) {
      throw new HttpError(422, `Stok bahan '${m.name}' tidak cukup: butuh ${totalNeeded}, tersedia ${m.stock}`);
    }
    const unitPrice = D(m.price);
    const value = round2(totalNeeded.mul(unitPrice));
    totalMaterialCost = totalMaterialCost.add(value);
    await tx.material.update({ where: { id: m.id }, data: { stock: { decrement: totalNeeded } } });
    usageRows.push({ productionId: prod.id, materialId: m.id, qtyBase: totalNeeded, unitPrice, value });
  }

  await tx.productionMaterialUsage.createMany({ data: usageRows });
  const materialCostPerUnit = round2(totalMaterialCost.div(prod.qty));
  const hppPerUnit = round2(materialCostPerUnit.add(prod.laborCostPerUnit).add(prod.otherCostPerUnit));
  const totalHpp = round2(hppPerUnit.mul(prod.qty));

  return tx.production.update({
    where: { id: prod.id },
    data: { materialsDeducted: true, materialCostPerUnit, hppPerUnit, totalHpp },
  });
}

// ───────── LIST & DETAIL ─────────
router.get(
  "/productions",
  asyncHandler(async (req, res) => {
    const { status, search } = req.query as Record<string, string>;
    const where: Prisma.ProductionWhereInput = { plantId: { in: readPlantIds(req) } };
    if (status) where.status = status as any;
    if (search) where.OR = [{ code: { contains: search } }, { recipe: { name: { contains: search } } }, { recipe: { sku: { contains: search } } }];
    const rows = await prisma.production.findMany({ where, include: prodInclude, orderBy: { id: "desc" }, take: 500 });
    res.json({ data: rows });
  })
);

router.get(
  "/productions/:id",
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const p = await prisma.production.findUnique({ where: { id: Number(req.params.id) }, include: prodInclude });
    if (!p) throw new HttpError(404, "Data produksi tidak ditemukan");
    assertPlantAccess(req, p.plantId);
    res.json({ data: p });
  })
);

// ───────── CREATE WORK ORDER ─────────
const createProdSchema = z.object({
  recipeId: z.coerce.number().int().positive(),
  startDate: z.coerce.date(),
  endDate: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.date().optional()),
  qty: z.coerce.number().int().positive(),
  laborCostPerUnit: z.coerce.number().min(0).default(0),
  otherCostTotal: z.coerce.number().min(0).default(0),
  itemStatus: z.enum(["BARANG_BARU", "RESTOK"]).default("BARANG_BARU"),
  notes: optStr,
  plantId: z.coerce.number().int().optional(),
});

router.post(
  "/productions",
  can("productions", "create"),
  validate({ body: createProdSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const plantId = writePlantId(req, b.plantId);
    const row = await withRetry(() =>
      prisma.$transaction(async (tx) => {
        const recipe = await tx.productRecipe.findUnique({ where: { id: b.recipeId }, include: { items: true } });
        if (!recipe) throw new HttpError(400, "Resep barang produksi tidak ditemukan");
        const otherCostPerUnit = round2(D(b.otherCostTotal).div(b.qty));
        const materialCostPerUnit = D(recipe.hpp);
        const hppPerUnit = round2(materialCostPerUnit.add(b.laborCostPerUnit).add(otherCostPerUnit));
        const totalHpp = round2(hppPerUnit.mul(b.qty));
        const code = await nextDailyNo(tx, "WO", async (s) => (await tx.production.findFirst({ where: { code: { startsWith: s } }, orderBy: { code: "desc" } }))?.code);
        return tx.production.create({
          data: {
            code,
            plantId,
            recipeId: b.recipeId,
            startDate: b.startDate,
            endDate: b.endDate,
            qty: b.qty,
            laborCostPerUnit: b.laborCostPerUnit,
            otherCostTotal: b.otherCostTotal,
            otherCostPerUnit,
            materialCostPerUnit,
            hppPerUnit,
            totalHpp,
            itemStatus: b.itemStatus,
            status: "MENUNGGU",
            notes: b.notes,
            createdByName: req.user!.name,
          },
          include: prodInclude,
        });
      })
    );
    res.locals.audit = { entity: "production", entityId: row.id, summary: `Membuat WO Produksi ${row.code} (${row.recipe.name}, qty ${row.qty})` };
    res.status(201).json({ data: row });
  })
);

// ───────── MULAI PRODUKSI (POTONG BAHAN BAKU ATOMIK) ─────────
router.post(
  "/productions/:id/start",
  can("productions", "update"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const updated = await prisma.$transaction(async (tx) => {
      const prod = await tx.production.findUnique({ where: { id }, include: { recipe: { include: { items: true } } } });
      if (!prod) throw new HttpError(404, "Data produksi tidak ditemukan");
      assertPlantAccess(req, prod.plantId);
      if (prod.status !== "MENUNGGU") throw new HttpError(409, "Hanya produksi berstatus Menunggu yang dapat dimulai");
      if (!prod.materialsDeducted) await deductMaterialsForProduction(tx, prod);
      await tx.production.update({ where: { id }, data: { status: "DIKERJAKAN" } });
      return tx.production.findUniqueOrThrow({ where: { id }, include: prodInclude });
    });
    res.locals.audit = { entity: "production", entityId: id, action: "START", summary: `Memulai produksi ${updated.code} & memotong bahan baku` };
    res.json({ data: updated });
  })
);

// ───────── UPDATE PROGRES / SELESAI SEBAGIAN / SELESAI (+ HANDLER SHORTAGE/BAHAN RUSAK) ─────────
const progressSchema = z.object({
  qtyProduced: z.coerce.number().int().min(0),
  markFinished: z.boolean().default(false),
  shortageReason: optStr,
  endDate: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.date().optional()),
});

router.post(
  "/productions/:id/progress",
  can("productions", "update"),
  validate({ params: idParams, body: progressSchema }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { qtyProduced, markFinished, shortageReason, endDate } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      // Lock row produksi agar update qtyProduced bebas double-counting
      await tx.$queryRaw`SELECT id FROM Production WHERE id = ${id} FOR UPDATE`;
      let prod = await tx.production.findUnique({
        where: { id },
        include: { recipe: { include: { items: true } }, usages: true },
      });
      if (!prod) throw new HttpError(404, "Data produksi tidak ditemukan");
      assertPlantAccess(req, prod.plantId);
      if (prod.status === "SELESAI") throw new HttpError(409, "Produksi ini sudah berstatus Selesai");
      if (qtyProduced > prod.qty) throw new HttpError(400, `Jumlah selesai (${qtyProduced}) tidak boleh melebihi target (${prod.qty})`);
      if (qtyProduced < prod.qtyProduced) throw new HttpError(400, `Jumlah selesai tidak boleh mundur dari ${prod.qtyProduced}`);

      // Jika belum sempat diklik "Mulai", potong bahan baku terlebih dahulu secara atomik
      if (!prod.materialsDeducted) {
        await deductMaterialsForProduction(tx, prod);
        prod = await tx.production.findUniqueOrThrow({
          where: { id },
          include: { recipe: { include: { items: true } }, usages: true },
        });
      }

      const deltaQty = qtyProduced - prod.qtyProduced;
      const isFinished = markFinished || qtyProduced === prod.qty;
      const shortageQty = isFinished ? prod.qty - qtyProduced : 0;

      // Tambah stok jadi ke PlantStock hanya sebesar deltaQty (tanpa double-counting)
      if (deltaQty > 0) {
        await addPlantStock(
          tx,
          prod.plantId,
          prod.recipeId,
          deltaQty,
          D(prod.hppPerUnit),
          prod.id,
          `Hasil produksi ${prod.code} (+${deltaQty} pcs)`,
          req.user!.name
        );
      }

      // Handler selisih / shortage: jika produksi diselesaikan namun hasil < target (mis. 9 dari 10 qty),
      // porsi bahan baku yang tidak menghasilkan produk dicatat sebagai Bahan Baku Rusak / Loss Produksi.
      if (isFinished && shortageQty > 0) {
        const ratio = D(shortageQty).div(prod.qty);
        const reasonText = shortageReason || `Selisih produksi ${prod.code}: target ${prod.qty} pcs, hasil ${qtyProduced} pcs (kurang ${shortageQty} pcs)`;
        for (const u of prod.usages) {
          const lossQty = round4(D(u.qtyBase).mul(ratio));
          const lossVal = round2(D(u.value).mul(ratio));
          if (lossQty.gt(0)) {
            await tx.materialLoss.create({
              data: {
                plantId: prod.plantId,
                materialId: u.materialId,
                productionId: prod.id,
                type: "SHORTAGE_PRODUKSI",
                qty: lossQty,
                value: lossVal,
                reason: reasonText,
                createdByName: req.user!.name,
              },
            });
          }
        }
      }

      const nextStatus = isFinished ? "SELESAI" : qtyProduced > 0 ? "SELESAI_SEBAGIAN" : "DIKERJAKAN";
      await tx.production.update({
        where: { id },
        data: {
          qtyProduced,
          status: nextStatus,
          shortageQty,
          ...(isFinished ? { endDate: endDate ?? prod.endDate ?? new Date() } : {}),
        },
      });

      return tx.production.findUniqueOrThrow({ where: { id }, include: prodInclude });
    });

    res.locals.audit = {
      entity: "production",
      entityId: id,
      action: "PROGRESS",
      summary: `Update progres ${updated.code}: ${updated.qtyProduced}/${updated.qty} pcs (${updated.status})${updated.shortageQty > 0 ? `, shortage ${updated.shortageQty} pcs dicatat loss` : ""}`,
    };
    res.json({ data: updated });
  })
);

router.delete(
  "/productions/:id",
  can("productions", "delete"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const prod = await prisma.production.findUnique({ where: { id } });
    if (!prod) throw new HttpError(404, "Data produksi tidak ditemukan");
    assertPlantAccess(req, prod.plantId);
    if (prod.status !== "MENUNGGU" || prod.materialsDeducted) {
      throw new HttpError(409, "Hanya WO berstatus Menunggu (belum memotong bahan baku) yang dapat dihapus");
    }
    await prisma.production.delete({ where: { id } });
    res.locals.audit = { entity: "production", entityId: id, summary: `Menghapus WO Produksi ${prod.code}` };
    res.json({ data: { id } });
  })
);

// ───────── PEMBAYARAN ONGKOS JAHIT KONVEKSI ─────────
const paymentSchema = z.object({
  productionId: z.coerce.number().int().positive(),
  date: z.coerce.date(),
  amount: z.coerce.number().positive("nominal harus lebih dari 0"),
  paymentMethod: z.preprocess(emptyToUndef, z.string().trim().max(100).optional()),
  paymentMethodId: z.preprocess(emptyToUndef, z.coerce.number().int().positive().optional()),
  bankId: z.preprocess(emptyToUndef, z.coerce.number().int().positive().optional()),
  notes: optStr,
});

router.get(
  "/production-payments",
  can(["production-payments", "productions"], "view"),
  asyncHandler(async (req, res) => {
    const plantIds = readPlantIds(req);
    const { productionId, search } = req.query as Record<string, string>;

    const prodWhere: Prisma.ProductionWhereInput = { plantId: { in: plantIds } };
    if (search) {
      prodWhere.OR = [{ code: { contains: search } }, { recipe: { name: { contains: search } } }];
    }

    const [productions, payments] = await Promise.all([
      prisma.production.findMany({
        where: prodWhere,
        include: {
          plant: { select: { id: true, code: true, name: true } },
          recipe: { select: { id: true, sku: true, name: true } },
          payments: { select: { id: true, amount: true } },
        },
        orderBy: { id: "desc" },
        take: 300,
      }),
      prisma.productionPayment.findMany({
        where: {
          plantId: { in: plantIds },
          ...(productionId ? { productionId: Number(productionId) } : {}),
        },
        include: {
          plant: { select: { id: true, code: true, name: true } },
          production: { select: { id: true, code: true, recipe: { select: { name: true, sku: true } } } },
          method: true,
          bank: true,
        },
        orderBy: { id: "desc" },
        take: 500,
      }),
    ]);

    const workOrders = productions.map((p) => {
      const billableQty = p.status === "SELESAI" ? p.qtyProduced : p.qty;
      const totalFee = round2(D(billableQty).mul(p.laborCostPerUnit));
      const totalPaid = round2(p.payments.reduce((acc, py) => acc.add(py.amount), D(0)));
      const remaining = round2(totalFee.sub(totalPaid));
      const paymentStatus = totalFee.lte(0)
        ? "LUNAS"
        : totalPaid.gte(totalFee)
          ? "LUNAS"
          : totalPaid.gt(0)
            ? "SEBAGIAN"
            : "BELUM_BAYAR";
      return {
        id: p.id,
        code: p.code,
        plantId: p.plantId,
        plant: p.plant,
        recipe: p.recipe,
        qty: p.qty,
        qtyProduced: p.qtyProduced,
        status: p.status,
        laborCostPerUnit: p.laborCostPerUnit,
        totalFee: totalFee.toString(),
        totalPaid: totalPaid.toString(),
        remaining: (remaining.lt(0) ? D(0) : remaining).toString(),
        paymentStatus,
      };
    });

    res.json({ data: { workOrders, payments } });
  })
);

router.post(
  "/production-payments",
  can(["production-payments", "productions"], "create"),
  ...acceptForm,
  validate({ body: paymentSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const f = fileOf(req, "proof");
    const proof = f ? await saveImage(f, "payments") : null;

    const row = await withRetry(() =>
      prisma.$transaction(async (tx) => {
        const prod = await tx.production.findUnique({ where: { id: b.productionId }, include: { plant: true } });
        if (!prod) throw new HttpError(404, "Work Order produksi tidak ditemukan");
        assertPlantAccess(req, prod.plantId);

        let paymentMethod = b.paymentMethod || "Transfer Bank";
        let paymentMethodId: number | null = null;
        let bankId: number | null = null;
        if (b.paymentMethodId) {
          const pm = await tx.paymentMethod.findUnique({ where: { id: b.paymentMethodId } });
          if (!pm) throw new HttpError(400, "Metode pembayaran tidak ditemukan");
          paymentMethodId = pm.id;
          if (pm.type === "BANK") {
            if (!b.bankId) throw new HttpError(400, "Pilih bank terlebih dahulu untuk metode pembayaran Bank");
            const bank = await tx.bank.findUnique({ where: { id: b.bankId } });
            if (!bank) throw new HttpError(400, "Data bank tidak ditemukan");
            bankId = bank.id;
            paymentMethod = `${pm.name} — ${bank.code}`;
          } else {
            paymentMethod = pm.name;
          }
        }

        const code = await nextDailyNo(tx, "BYR", async (s) => (await tx.productionPayment.findFirst({ where: { code: { startsWith: s } }, orderBy: { code: "desc" } }))?.code);
        return tx.productionPayment.create({
          data: {
            code,
            productionId: prod.id,
            plantId: prod.plantId,
            date: b.date,
            amount: round2(D(b.amount)),
            paymentMethod,
            paymentMethodId,
            bankId,
            proof,
            notes: b.notes,
            createdByName: req.user!.name,
          },
          include: {
            plant: { select: { id: true, code: true, name: true } },
            production: { select: { id: true, code: true, recipe: { select: { name: true, sku: true } } } },
          },
        });
      })
    );

    res.locals.audit = {
      entity: "production-payment",
      entityId: row.id,
      summary: `Mencatat pembayaran ongkos jahit ${row.code} untuk ${row.production.code} sebesar Rp ${row.amount}`,
    };
    res.status(201).json({ data: row });
  })
);

router.delete(
  "/production-payments/:id",
  can(["production-payments", "productions"], "delete"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const old = await prisma.productionPayment.findUnique({ where: { id } });
    if (!old) throw new HttpError(404, "Data pembayaran tidak ditemukan");
    assertPlantAccess(req, old.plantId);
    await prisma.productionPayment.delete({ where: { id } });
    await removeImage(old.proof);
    res.locals.audit = { entity: "production-payment", entityId: id, summary: `Menghapus pembayaran ongkos jahit ${old.code}` };
    res.json({ data: { id } });
  })
);

export default router;
