import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { asyncHandler, D, emptyToUndef, HttpError, idParams, nextDailyNo, optStr, prisma, round2, round4, Tx, validate, withRetry } from "../lib/core";
import { assertPlantAccess, can, readPlantIds, writePlantId } from "../middleware/auth";
import { acceptForm, fileOf, removeImage, saveImage } from "../middleware/upload";
import { convertMaterialQty, loadConversionGraph } from "../lib/units";

const router = Router();

/** Kunci baris bahan baku (SELECT … FOR UPDATE) agar stok aman dari race condition. */
export async function lockMaterials(tx: Tx, ids: number[]) {
  if (!ids.length) return;
  const sorted = [...new Set(ids)].sort((a, b) => a - b); // urutan konsisten → hindari deadlock
  await tx.$queryRaw`SELECT id FROM Material WHERE id IN (${Prisma.join(sorted)}) ORDER BY id FOR UPDATE`;
}

// ───────── BAHAN BAKU ─────────
const convItemSchema = z.object({
  unitId: z.coerce.number().int().positive(),
  factorToBase: z.coerce.number().positive(),
  roundToInt: z.boolean().default(false),
});

const materialSchema = z.object({
  code: z.preprocess(emptyToUndef, z.string().trim().max(30).optional()),
  name: z.string().trim().min(1).max(150),
  unitId: z.coerce.number().int().positive(),
  price: z.coerce.number().min(0).default(0),
  notes: optStr,
  isActive: z.preprocess((v) => (v === "true" ? true : v === "false" ? false : v), z.boolean().default(true)),
  plantId: z.coerce.number().int().optional(),
  conversions: z.array(convItemSchema).optional(),
});
const materialInclude = {
  unit: true,
  plant: { select: { id: true, code: true, name: true } },
  conversions: { include: { unit: true } },
} as const;
const withValue = (m: any) => ({ ...m, totalValue: round2(D(m.stock).mul(m.price)).toString() });

router.get(
  "/materials",
  asyncHandler(async (req, res) => {
    const { search, active } = req.query as Record<string, string>;
    const where: Prisma.MaterialWhereInput = { plantId: { in: readPlantIds(req) } };
    if (active === "true") where.isActive = true;
    if (search) where.OR = [{ name: { contains: search } }, { code: { contains: search } }];
    const rows = await prisma.material.findMany({ where, include: materialInclude, orderBy: [{ plantId: "asc" }, { name: "asc" }] });
    res.json({ data: rows.map(withValue) });
  })
);

router.post(
  "/materials",
  can("materials", "create"),
  ...acceptForm,
  validate({ body: materialSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const plantId = writePlantId(req, b.plantId);
    const f = fileOf(req, "photo");
    const photo = f ? await saveImage(f, "materials") : null;
    const row = await withRetry(() =>
      prisma.$transaction(async (tx) => {
        let code = b.code;
        if (!code) {
          const last = await tx.material.findFirst({ where: { code: { startsWith: "BHN-" } }, orderBy: { code: "desc" } });
          code = "BHN-" + String((last ? Number(last.code.slice(4)) || 0 : 0) + 1).padStart(4, "0");
        }
        const convs = (b.conversions ?? []).filter((c: any) => c.unitId !== b.unitId);
        return tx.material.create({
          data: {
            code, plantId, name: b.name, unitId: b.unitId, price: b.price, notes: b.notes, isActive: b.isActive, photo,
            ...(convs.length ? { conversions: { create: convs } } : {}),
          },
          include: materialInclude,
        });
      })
    );
    res.locals.audit = { entity: "material", entityId: row.id, summary: `Membuat bahan baku ${row.code} - ${row.name}` };
    res.status(201).json({ data: withValue(row) });
  })
);

router.put(
  "/materials/:id",
  can("materials", "update"),
  ...acceptForm,
  validate({ params: idParams, body: materialSchema.partial() }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const b = req.body;
    const f = fileOf(req, "photo");
    const photo = f ? await saveImage(f, "materials") : undefined;
    const { old, row } = await prisma.$transaction(async (tx) => {
      await lockMaterials(tx, [id]);
      const old = await tx.material.findUnique({ where: { id } });
      if (!old) throw new HttpError(404, "Bahan baku tidak ditemukan");
      assertPlantAccess(req, old.plantId);
      if (D(old.stock).gt(0) && ((b.unitId && b.unitId !== old.unitId) || (b.price != null && !D(b.price).eq(old.price))))
        throw new HttpError(409, "Satuan utama & harga tidak dapat diubah saat stok > 0 (harga dihitung otomatis dari pembelian ter-approve)");
      const targetUnitId = b.unitId ?? old.unitId;
      if (b.conversions) {
        await tx.materialUnitConversion.deleteMany({ where: { materialId: id } });
        const convs = b.conversions.filter((c: any) => c.unitId !== targetUnitId);
        if (convs.length) {
          await tx.materialUnitConversion.createMany({ data: convs.map((c: any) => ({ ...c, materialId: id })) });
        }
      }
      const row = await tx.material.update({
        where: { id },
        data: { code: b.code, name: b.name, unitId: b.unitId, price: b.price, notes: b.notes, isActive: b.isActive, ...(photo ? { photo } : {}) },
        include: materialInclude,
      });
      return { old, row };
    });
    if (photo) await removeImage(old.photo);
    res.locals.audit = { entity: "material", entityId: id, summary: `Mengubah bahan baku ${row.code}` };
    res.json({ data: withValue(row) });
  })
);

router.delete(
  "/materials/:id",
  can("materials", "delete"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const old = await prisma.material.findUnique({ where: { id } });
    if (!old) throw new HttpError(404, "Bahan baku tidak ditemukan");
    assertPlantAccess(req, old.plantId);
    await prisma.material.delete({ where: { id } });
    await removeImage(old.photo);
    res.locals.audit = { entity: "material", entityId: id, summary: `Menghapus bahan baku ${old.code}` };
    res.json({ data: { id } });
  })
);

// ───────── BAHAN BAKU RUSAK / LOSS ─────────
router.get(
  "/material-losses",
  asyncHandler(async (req, res) => {
    const rows = await prisma.materialLoss.findMany({
      where: { plantId: { in: readPlantIds(req) } },
      include: { material: { include: { unit: true } }, plant: { select: { id: true, code: true, name: true } }, production: { select: { id: true, code: true } } },
      orderBy: { id: "desc" },
      take: 1000,
    });
    res.json({ data: rows });
  })
);

router.post(
  "/material-losses",
  can("material-losses", "create"),
  validate({
    body: z.object({
      materialId: z.coerce.number().int().positive(),
      qty: z.coerce.number().positive(),
      unitId: z.coerce.number().int().positive().optional(),
      reason: z.string().trim().min(3, "alasan wajib diisi").max(255),
    }),
  }),
  asyncHandler(async (req, res) => {
    const { materialId, qty, unitId, reason } = req.body;
    const loss = await prisma.$transaction(async (tx) => {
      await lockMaterials(tx, [materialId]);
      const m = await tx.material.findUnique({ where: { id: materialId } });
      if (!m) throw new HttpError(404, "Bahan baku tidak ditemukan");
      assertPlantAccess(req, m.plantId);
      const qtyBase = round4(unitId ? await convertMaterialQty(tx, m, qty, unitId) : D(qty));
      if (D(m.stock).lt(qtyBase)) throw new HttpError(422, `Stok ${m.name} tidak cukup (${m.stock}) untuk dicatat rusak ${qtyBase}`);
      await tx.material.update({ where: { id: m.id }, data: { stock: { decrement: qtyBase } } });
      return tx.materialLoss.create({
        data: { plantId: m.plantId, materialId: m.id, type: "RUSAK", qty: qtyBase, value: round2(qtyBase.mul(m.price)), reason, createdByName: req.user!.name },
      });
    });
    res.locals.audit = { entity: "material-loss", entityId: loss.id, summary: `Mencatat bahan rusak materialId=${materialId} qty=${loss.qty} (Rp ${loss.value})` };
    res.status(201).json({ data: loss });
  })
);

// ───────── PEMBELIAN BAHAN BAKU ─────────
const itemSchema = z.object({
  materialId: z.coerce.number().int().positive(),
  qty: z.coerce.number().positive(),
  unitId: z.coerce.number().int().positive(),
  price: z.coerce.number().min(0),
});
const purchaseSchema = z.object({
  date: z.coerce.date(),
  supplierId: z.coerce.number().int().positive(),
  paymentMethod: z.preprocess(emptyToUndef, z.string().trim().max(100).optional()),
  paymentMethodId: z.preprocess(emptyToUndef, z.coerce.number().int().positive().optional()),
  bankId: z.preprocess(emptyToUndef, z.coerce.number().int().positive().optional()),
  notes: optStr,
  plantId: z.coerce.number().int().optional(),
  items: z.array(itemSchema).min(1, "minimal 1 item bahan baku"),
});
const purchaseInclude = {
  supplier: true,
  method: true,
  bank: true,
  plant: { select: { id: true, code: true, name: true } },
  items: { include: { material: { include: { unit: true } }, unit: true } },
} as const;

async function resolvePayment(tx: Tx, b: { paymentMethod?: string; paymentMethodId?: number; bankId?: number }) {
  if (!b.paymentMethodId) {
    return { paymentMethod: b.paymentMethod || "Tunai", paymentMethodId: null as number | null, bankId: null as number | null };
  }
  const pm = await tx.paymentMethod.findUnique({ where: { id: b.paymentMethodId } });
  if (!pm) throw new HttpError(400, "Metode pembayaran tidak ditemukan");
  if (pm.type === "BANK") {
    if (!b.bankId) throw new HttpError(400, "Pilih bank terlebih dahulu untuk metode pembayaran Bank");
    const bank = await tx.bank.findUnique({ where: { id: b.bankId } });
    if (!bank) throw new HttpError(400, "Data bank tidak ditemukan");
    return { paymentMethod: `${pm.name} — ${bank.code}`, paymentMethodId: pm.id, bankId: bank.id };
  }
  return { paymentMethod: pm.name, paymentMethodId: pm.id, bankId: null as number | null };
}

async function buildItems(tx: Tx, plantId: number, items: z.infer<typeof itemSchema>[]) {
  const mats = await tx.material.findMany({ where: { id: { in: items.map((i) => i.materialId) } } });
  const graph = await loadConversionGraph(tx);
  let total = D(0);
  const rows = [];
  for (const it of items) {
    const m = mats.find((x) => x.id === it.materialId);
    if (!m) throw new HttpError(400, `Bahan baku id ${it.materialId} tidak ditemukan`);
    if (m.plantId !== plantId) throw new HttpError(400, `Bahan ${m.name} bukan milik plant ini`);
    const qtyBase = round4(await convertMaterialQty(tx, m, it.qty, it.unitId, graph));
    const subtotal = round2(D(it.qty).mul(it.price));
    total = total.add(subtotal);
    rows.push({ materialId: it.materialId, qty: it.qty, unitId: it.unitId, price: it.price, subtotal, qtyBase });
  }
  return { rows, total };
}

router.get(
  "/purchases",
  asyncHandler(async (req, res) => {
    const { status, search, from, to } = req.query as Record<string, string>;
    const where: Prisma.PurchaseWhereInput = { plantId: { in: readPlantIds(req) } };
    if (status) where.status = status as any;
    if (search) where.OR = [{ trxNo: { contains: search } }, { supplier: { name: { contains: search } } }];
    if (from || to) where.date = { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) };
    const rows = await prisma.purchase.findMany({ where, include: { supplier: true, plant: { select: { id: true, code: true, name: true } }, _count: { select: { items: true } } }, orderBy: { id: "desc" }, take: 1000 });
    res.json({ data: rows });
  })
);

router.get(
  "/purchases/:id",
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const p = await prisma.purchase.findUnique({ where: { id: Number(req.params.id) }, include: purchaseInclude });
    if (!p) throw new HttpError(404, "Pembelian tidak ditemukan");
    assertPlantAccess(req, p.plantId);
    res.json({ data: p });
  })
);

router.post(
  "/purchases",
  can("purchases", "create"),
  ...acceptForm,
  validate({ body: purchaseSchema }),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const plantId = writePlantId(req, b.plantId);
    const f = fileOf(req, "photo");
    const photo = f ? await saveImage(f, "purchases") : null;
    const p = await withRetry(() =>
      prisma.$transaction(async (tx) => {
        const supplier = await tx.supplier.findUnique({ where: { id: b.supplierId } });
        if (!supplier) throw new HttpError(400, "Supplier tidak ditemukan");
        const { rows, total } = await buildItems(tx, plantId, b.items);
        const pay = await resolvePayment(tx, b);
        const trxNo = await nextDailyNo(tx, "PB", async (s) => (await tx.purchase.findFirst({ where: { trxNo: { startsWith: s } }, orderBy: { trxNo: "desc" } }))?.trxNo);
        return tx.purchase.create({
          data: {
            trxNo, date: b.date, plantId, supplierId: b.supplierId, ...pay, notes: b.notes, photo, total,
            status: "MENUNGGU_VERIFIKASI", createdById: req.user!.id, createdByName: req.user!.name,
            items: { create: rows },
          },
          include: purchaseInclude,
        });
      })
    );
    res.locals.audit = { entity: "purchase", entityId: p.id, summary: `Membuat pembelian ${p.trxNo} total Rp ${p.total} (menunggu verifikasi)` };
    res.status(201).json({ data: p });
  })
);

router.put(
  "/purchases/:id",
  can("purchases", "update"),
  ...acceptForm,
  validate({ params: idParams, body: purchaseSchema }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const b = req.body;
    const f = fileOf(req, "photo");
    const photo = f ? await saveImage(f, "purchases") : undefined;
    const { old, p } = await prisma.$transaction(async (tx) => {
      const old = await tx.purchase.findUnique({ where: { id } });
      if (!old) throw new HttpError(404, "Pembelian tidak ditemukan");
      assertPlantAccess(req, old.plantId);
      if (old.status !== "MENUNGGU_VERIFIKASI") throw new HttpError(409, "Hanya pembelian berstatus Menunggu Verifikasi yang dapat diubah");
      const { rows, total } = await buildItems(tx, old.plantId, b.items);
      const pay = await resolvePayment(tx, b);
      await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
      const p = await tx.purchase.update({
        where: { id },
        data: { date: b.date, supplierId: b.supplierId, ...pay, notes: b.notes, total, ...(photo ? { photo } : {}), items: { create: rows } },
        include: purchaseInclude,
      });
      return { old, p };
    });
    if (photo) await removeImage(old.photo);
    res.locals.audit = { entity: "purchase", entityId: id, summary: `Mengubah pembelian ${p.trxNo}` };
    res.json({ data: p });
  })
);

/** Approve: baru di sini stok & harga rata-rata tertimbang bahan baku berubah — atomik dengan klaim status. */
router.post(
  "/purchases/:id/approve",
  can("purchases", "approve"),
  validate({ params: idParams, body: z.object({ note: optStr }) }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const p = await prisma.$transaction(async (tx) => {
      const cur = await tx.purchase.findUnique({ where: { id }, include: { items: true } });
      if (!cur) throw new HttpError(404, "Pembelian tidak ditemukan");
      assertPlantAccess(req, cur.plantId);
      const claim = await tx.purchase.updateMany({
        where: { id, status: "MENUNGGU_VERIFIKASI" },
        data: { status: "APPROVED", verifiedById: req.user!.id, verifiedByName: req.user!.name, verifiedAt: new Date(), verifyNote: req.body.note },
      });
      if (claim.count === 0) throw new HttpError(409, "Pembelian sudah diproses (bukan lagi Menunggu Verifikasi)");
      await lockMaterials(tx, cur.items.map((i) => i.materialId));
      for (const it of cur.items) {
        const m = await tx.material.findUniqueOrThrow({ where: { id: it.materialId } });
        const newStock = round4(D(m.stock).add(it.qtyBase));
        const newValue = D(m.stock).mul(m.price).add(it.subtotal);
        // Harga rata-rata tertimbang (moving average): (nilai lama + nilai pembelian) / (stok lama + qty masuk)
        const newPrice = newStock.gt(0) ? round2(newValue.div(newStock)) : D(m.price);
        await tx.material.update({ where: { id: m.id }, data: { stock: newStock, price: newPrice } });
      }
      return tx.purchase.findUniqueOrThrow({ where: { id }, include: purchaseInclude });
    });
    res.locals.audit = { entity: "purchase", entityId: id, action: "APPROVE", summary: `Approve pembelian ${p.trxNo}; stok bahan baku bertambah`, detail: { note: req.body.note } };
    res.json({ data: p });
  })
);

router.post(
  "/purchases/:id/reject",
  can("purchases", "approve"),
  validate({ params: idParams, body: z.object({ note: z.string().trim().min(3, "alasan penolakan wajib diisi").max(255) }) }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const cur = await prisma.purchase.findUnique({ where: { id } });
    if (!cur) throw new HttpError(404, "Pembelian tidak ditemukan");
    assertPlantAccess(req, cur.plantId);
    const claim = await prisma.purchase.updateMany({
      where: { id, status: "MENUNGGU_VERIFIKASI" },
      data: { status: "REJECTED", verifiedById: req.user!.id, verifiedByName: req.user!.name, verifiedAt: new Date(), verifyNote: req.body.note },
    });
    if (!claim.count) throw new HttpError(409, "Pembelian sudah diproses");
    res.locals.audit = { entity: "purchase", entityId: id, action: "REJECT", summary: `Menolak pembelian ${cur.trxNo}: ${req.body.note}` };
    res.json({ data: await prisma.purchase.findUnique({ where: { id }, include: purchaseInclude }) });
  })
);

router.post(
  "/purchases/:id/cancel",
  can("purchases", "update"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const cur = await prisma.purchase.findUnique({ where: { id } });
    if (!cur) throw new HttpError(404, "Pembelian tidak ditemukan");
    assertPlantAccess(req, cur.plantId);
    const claim = await prisma.purchase.updateMany({ where: { id, status: "MENUNGGU_VERIFIKASI" }, data: { status: "DIBATALKAN" } });
    if (!claim.count) throw new HttpError(409, "Hanya pembelian Menunggu Verifikasi yang dapat dibatalkan");
    res.locals.audit = { entity: "purchase", entityId: id, action: "CANCEL", summary: `Membatalkan pembelian ${cur.trxNo}` };
    res.json({ data: await prisma.purchase.findUnique({ where: { id }, include: purchaseInclude }) });
  })
);

router.delete(
  "/purchases/:id",
  can("purchases", "delete"),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const cur = await prisma.purchase.findUnique({ where: { id } });
    if (!cur) throw new HttpError(404, "Pembelian tidak ditemukan");
    assertPlantAccess(req, cur.plantId);
    if (cur.status === "APPROVED") throw new HttpError(409, "Pembelian Approved tidak dapat dihapus (sudah memengaruhi stok)");
    await prisma.purchase.delete({ where: { id } });
    await removeImage(cur.photo);
    res.locals.audit = { entity: "purchase", entityId: id, summary: `Menghapus pembelian ${cur.trxNo}` };
    res.json({ data: { id } });
  })
);

export default router;
