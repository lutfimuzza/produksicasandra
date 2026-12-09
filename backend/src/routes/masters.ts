import { Router } from "express";
import { z } from "zod";
import { crudRouter } from "../lib/crud";
import { HttpError, optStr } from "../lib/core";

const active = z.boolean().optional();
const router = Router();

router.use(
  "/units",
  crudRouter({
    model: "unit",
    slug: "units",
    label: "satuan",
    searchFields: ["code", "name"],
    include: { conversionsFrom: { include: { toUnit: true } } },
    schema: z.object({ code: z.string().trim().min(1).max(20), name: z.string().trim().min(1).max(60), isActive: active }),
  })
);

// Satuan konversi: 1 [fromUnit] = [factor] × [toUnit]. Arah sebaliknya & konversi bertingkat dihitung otomatis.
const convRouter = Router();
convRouter.post("/", (req, _res, next) => {
  if (req.body?.fromUnitId && Number(req.body.fromUnitId) === Number(req.body.toUnitId))
    return next(new HttpError(400, "Satuan asal dan tujuan tidak boleh sama"));
  next();
});
convRouter.use(
  crudRouter({
    model: "unitConversion",
    slug: "units",
    label: "konversi satuan",
    include: { fromUnit: true, toUnit: true },
    schema: z.object({ fromUnitId: z.coerce.number().int().positive(), toUnitId: z.coerce.number().int().positive(), factor: z.coerce.number().positive() }),
  })
);
router.use("/unit-conversions", convRouter);

router.use(
  "/suppliers",
  crudRouter({
    model: "supplier",
    slug: "suppliers",
    label: "supplier",
    searchFields: ["code", "name", "phone"],
    schema: z.object({
      code: z.string().trim().min(1).max(30),
      name: z.string().trim().min(1).max(150),
      phone: optStr,
      email: z.preprocess((v) => (v === "" ? undefined : v), z.string().email().optional()),
      address: optStr,
      notes: optStr,
      isActive: active,
    }),
  })
);

router.use(
  "/categories",
  crudRouter({ model: "category", slug: "categories", label: "kategori", searchFields: ["name"], schema: z.object({ name: z.string().trim().min(1).max(80), isActive: active }) })
);
router.use(
  "/types",
  crudRouter({ model: "productType", slug: "types", label: "jenis", searchFields: ["name"], schema: z.object({ name: z.string().trim().min(1).max(80), isActive: active }) })
);
router.use(
  "/colors",
  crudRouter({
    model: "color",
    slug: "colors",
    label: "warna",
    searchFields: ["name"],
    schema: z.object({
      name: z.string().trim().min(1).max(60),
      hex: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^#[0-9a-fA-F]{6}$/, "harus format #RRGGBB").optional()),
      isActive: active,
    }),
  })
);
router.use(
  "/sizes",
  crudRouter({
    model: "size",
    slug: "sizes",
    label: "ukuran",
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    schema: z.object({ name: z.string().trim().min(1).max(30), sortOrder: z.coerce.number().int().default(0), noPrefix: z.boolean().optional(), isActive: active }),
  })
);

router.use(
  "/payment-methods",
  crudRouter({
    model: "paymentMethod",
    slug: "payment-methods",
    label: "metode pembayaran",
    searchFields: ["name"],
    schema: z.object({
      name: z.string().trim().min(1).max(80),
      type: z.enum(["BANK", "NON_BANK"]).default("NON_BANK"),
      isActive: active,
    }),
  })
);

router.use(
  "/banks",
  crudRouter({
    model: "bank",
    slug: "banks",
    label: "bank",
    searchFields: ["code", "name", "accountNo"],
    schema: z.object({
      code: z.string().trim().min(1).max(20),
      name: z.string().trim().min(1).max(100),
      accountNo: optStr,
      accountName: optStr,
      isActive: active,
    }),
  })
);

export default router;
