export interface UnitItem {
  id: number;
  code: string;
  name: string;
}

export interface GlobalConvItem {
  id: number;
  fromUnitId: number;
  toUnitId: number;
  factor: string | number;
}

export interface MaterialConvItem {
  id?: number;
  unitId: number;
  factorToBase: string | number;
  roundToInt: boolean;
  unit?: UnitItem;
}

export interface AvailableUnitOption {
  unitId: number;
  code: string;
  name: string;
  factorToBase: number;
  roundToInt: boolean;
  isBase: boolean;
  isCustom: boolean;
  label: string;
}

function buildGraph(convs: GlobalConvItem[]) {
  const g = new Map<number, { to: number; f: number }[]>();
  const add = (a: number, b: number, f: number) => {
    if (!g.has(a)) g.set(a, []);
    g.get(a)!.push({ to: b, f });
  };
  for (const c of convs) {
    const f = Number(c.factor);
    if (f > 0) {
      add(c.fromUnitId, c.toUnitId, f);
      add(c.toUnitId, c.fromUnitId, 1 / f);
    }
  }
  return g;
}

function factorBetween(g: Map<number, { to: number; f: number }[]>, from: number, to: number): number | null {
  if (from === to) return 1;
  const seen = new Set<number>([from]);
  const q: { id: number; f: number }[] = [{ id: from, f: 1 }];
  while (q.length) {
    const cur = q.shift()!;
    for (const e of g.get(cur.id) ?? []) {
      if (seen.has(e.to)) continue;
      const f = cur.f * e.f;
      if (e.to === to) return f;
      seen.add(e.to);
      q.push({ id: e.to, f });
    }
  }
  return null;
}

/**
 * Mengembalikan daftar satuan yang valid & tersedia untuk suatu bahan baku
 * (satuan utama + konversi khusus bahan + konversi global yang terhubung).
 */
export function getAvailableUnitsForMaterial(
  material: { unitId: number; unit?: UnitItem; conversions?: MaterialConvItem[] } | undefined,
  allUnits: UnitItem[],
  globalConvs: GlobalConvItem[]
): AvailableUnitOption[] {
  if (!material) return [];
  const baseUnit = material.unit || allUnits.find((u) => u.id === material.unitId);
  const baseCode = baseUnit?.code || "";
  const g = buildGraph(globalConvs);
  const customMap = new Map<number, MaterialConvItem>();
  for (const c of material.conversions ?? []) customMap.set(c.unitId, c);

  const options: AvailableUnitOption[] = [];

  // 1. Satuan utama selalu pertama
  if (baseUnit) {
    options.push({
      unitId: baseUnit.id,
      code: baseUnit.code,
      name: baseUnit.name,
      factorToBase: 1,
      roundToInt: false,
      isBase: true,
      isCustom: false,
      label: `${baseUnit.code} (Satuan Utama)`,
    });
  }

  // 2. Satuan lain yang punya konversi khusus bahan atau konversi global ke satuan utama
  for (const u of allUnits) {
    if (u.id === material.unitId) continue;
    const custom = customMap.get(u.id);
    if (custom) {
      const f = Number(custom.factorToBase);
      options.push({
        unitId: u.id,
        code: u.code,
        name: u.name,
        factorToBase: f,
        roundToInt: custom.roundToInt,
        isBase: false,
        isCustom: true,
        label: `${u.code} (1 ${u.code} = ${Number(f.toFixed(6))} ${baseCode}${custom.roundToInt ? ", bulat" : ""})`,
      });
      continue;
    }
    const gf = factorBetween(g, u.id, material.unitId);
    if (gf !== null) {
      options.push({
        unitId: u.id,
        code: u.code,
        name: u.name,
        factorToBase: gf,
        roundToInt: false,
        isBase: false,
        isCustom: false,
        label: `${u.code} (1 ${u.code} = ${Number(gf.toFixed(6))} ${baseCode})`,
      });
    }
  }

  return options;
}

export function previewBaseQty(qty: number, opt?: AvailableUnitOption): number {
  if (!opt || !Number.isFinite(qty)) return 0;
  const raw = qty * opt.factorToBase;
  return opt.roundToInt ? Math.round(raw) : raw;
}
