import { Prisma } from "@prisma/client";
import { D, HttpError, Tx } from "./core";

/**
 * Konversi satuan. Tabel UnitConversion menyimpan: 1 from = factor × to.
 * Arah sebaliknya otomatis memakai 1/factor, dan konversi bertingkat (multi-hop, mis. Roll → Meter → Yard)
 * dicari lewat BFS pada graf dua arah.
 */
export async function loadConversionGraph(tx: Tx) {
  const rows = await tx.unitConversion.findMany();
  const g = new Map<number, { to: number; f: Prisma.Decimal }[]>();
  const add = (a: number, b: number, f: Prisma.Decimal) => {
    if (!g.has(a)) g.set(a, []);
    g.get(a)!.push({ to: b, f });
  };
  for (const r of rows) {
    const f = D(r.factor);
    if (f.lte(0)) continue;
    add(r.fromUnitId, r.toUnitId, f);
    add(r.toUnitId, r.fromUnitId, D(1).div(f));
  }
  return g;
}

export function factorBetween(
  g: Map<number, { to: number; f: Prisma.Decimal }[]>,
  from: number,
  to: number
): Prisma.Decimal | null {
  if (from === to) return D(1);
  const seen = new Set<number>([from]);
  const queue: { id: number; f: Prisma.Decimal }[] = [{ id: from, f: D(1) }];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const e of g.get(cur.id) ?? []) {
      if (seen.has(e.to)) continue;
      const f = cur.f.mul(e.f);
      if (e.to === to) return f;
      seen.add(e.to);
      queue.push({ id: e.to, f });
    }
  }
  return null;
}

/** Konversi qty dari satuan `from` ke satuan `to` memakai graf global. */
export async function convertQty(
  tx: Tx,
  qty: Prisma.Decimal.Value,
  from: number,
  to: number,
  graph?: Awaited<ReturnType<typeof loadConversionGraph>>
) {
  const g = graph ?? (await loadConversionGraph(tx));
  const f = factorBetween(g, from, to);
  if (!f) {
    const [a, b] = await Promise.all([tx.unit.findUnique({ where: { id: from } }), tx.unit.findUnique({ where: { id: to } })]);
    throw new HttpError(422, `Tidak ada konversi satuan dari ${a?.code ?? from} ke ${b?.code ?? to}. Tambahkan di Bahan Baku atau Data Master › Satuan.`);
  }
  return D(qty).mul(f);
}

/**
 * Konversi qty untuk bahan baku tertentu ke satuan utama bahan (`baseUnitId`).
 * Prioritas:
 * 1. Jika `fromUnitId === baseUnitId`, langsung pakai `qty`.
 * 2. Cek konversi khusus bahan (`MaterialUnitConversion`), mendukung pembulatan (`roundToInt`, mis. manik-manik ke Pcs).
 * 3. Fallback ke graf konversi global (`UnitConversion`).
 */
export async function convertMaterialQty(
  tx: Tx,
  material: { id: number; name?: string; unitId: number },
  qty: Prisma.Decimal.Value,
  fromUnitId: number,
  graph?: Awaited<ReturnType<typeof loadConversionGraph>>
): Promise<Prisma.Decimal> {
  if (fromUnitId === material.unitId) return D(qty);

  const custom = await tx.materialUnitConversion.findUnique({
    where: { materialId_unitId: { materialId: material.id, unitId: fromUnitId } },
  });
  if (custom) {
    const raw = D(qty).mul(custom.factorToBase);
    return custom.roundToInt ? raw.toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP) : raw;
  }

  return convertQty(tx, qty, fromUnitId, material.unitId, graph);
}
