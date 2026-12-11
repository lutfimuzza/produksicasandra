import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0) {
    console.log("Database sudah memiliki data. Seed dilewati.");
    return;
  }

  console.log("Menjalankan seed data Produksi Casandra...");

  // 1. App Settings
  await prisma.appSetting.createMany({
    data: [{ key: "appName", value: "Produksi Casandra" }],
  });

  // 2. Plants
  const p1 = await prisma.plant.create({
    data: { code: "PLT-01", name: "Casandra Utama", city: "Bandung", address: "Jl. Cigondewah Kidul No. 45, Bandung", contact: "0812-2200-1101", picName: "Budi Santoso" },
  });
  const p2 = await prisma.plant.create({
    data: { code: "PLT-02", name: "Cabang Garment", city: "Solo", address: "Jl. Adi Sucipto No. 88, Surakarta", contact: "0813-9900-2202", picName: "Siti Rahma" },
  });

  // 3. Menus
  const mDash = await prisma.menu.create({ data: { slug: "dashboard", label: "Dashboard", path: "/dashboard", icon: "LayoutDashboard", sortOrder: 1 } });

  const mMasterGrp = await prisma.menu.create({ data: { slug: "master-data", label: "Data Master", path: null, icon: "Database", sortOrder: 2 } });
  const mUnits = await prisma.menu.create({ data: { slug: "units", label: "Satuan & Konversi", path: "/master/units", icon: "Ruler", parentId: mMasterGrp.id, sortOrder: 1 } });
  const mSuppliers = await prisma.menu.create({ data: { slug: "suppliers", label: "Supplier", path: "/master/suppliers", icon: "Truck", parentId: mMasterGrp.id, sortOrder: 2 } });
  const mMaterials = await prisma.menu.create({ data: { slug: "materials", label: "Bahan Baku", path: "/master/materials", icon: "Layers", parentId: mMasterGrp.id, sortOrder: 3 } });
  const mLosses = await prisma.menu.create({ data: { slug: "material-losses", label: "Bahan Baku Rusak", path: "/master/losses", icon: "AlertTriangle", parentId: mMasterGrp.id, sortOrder: 4 } });
  const mPurchases = await prisma.menu.create({ data: { slug: "purchases", label: "Pembelian Bahan Baku", path: "/master/purchases", icon: "ShoppingCart", parentId: mMasterGrp.id, sortOrder: 5 } });
  const mCategories = await prisma.menu.create({ data: { slug: "categories", label: "Kategori", path: "/master/categories", icon: "Tags", parentId: mMasterGrp.id, sortOrder: 6 } });
  const mTypes = await prisma.menu.create({ data: { slug: "types", label: "Jenis", path: "/master/types", icon: "Users", parentId: mMasterGrp.id, sortOrder: 7 } });
  const mColors = await prisma.menu.create({ data: { slug: "colors", label: "Warna", path: "/master/colors", icon: "Palette", parentId: mMasterGrp.id, sortOrder: 8 } });
  const mSizes = await prisma.menu.create({ data: { slug: "sizes", label: "Ukuran", path: "/master/sizes", icon: "Maximize2", parentId: mMasterGrp.id, sortOrder: 9 } });
  const mPayMethods = await prisma.menu.create({ data: { slug: "payment-methods", label: "Metode Pembayaran", path: "/master/payment-methods", icon: "CreditCard", parentId: mMasterGrp.id, sortOrder: 10 } });
  const mBanks = await prisma.menu.create({ data: { slug: "banks", label: "Master Bank", path: "/master/banks", icon: "Landmark", parentId: mMasterGrp.id, sortOrder: 11 } });

  const mMasterRec = await prisma.menu.create({ data: { slug: "master-recipes", label: "Resep Master", path: "/recipes/master", icon: "BookOpen", sortOrder: 3 } });
  const mProdRec = await prisma.menu.create({ data: { slug: "product-recipes", label: "Resep Barang Produksi", path: "/recipes/products", icon: "Scissors", sortOrder: 4 } });
  const mProdGrp = await prisma.menu.create({ data: { slug: "productions-group", label: "Produksi", path: null, icon: "Factory", sortOrder: 5 } });
  const mProductions = await prisma.menu.create({ data: { slug: "productions", label: "Produksi Barang", path: "/productions", icon: "Factory", parentId: mProdGrp.id, sortOrder: 1 } });
  const mProdPayments = await prisma.menu.create({ data: { slug: "production-payments", label: "Pembayaran Ongkos Jahit", path: "/productions/payments", icon: "Wallet", parentId: mProdGrp.id, sortOrder: 2 } });
  const mPlantStocks = await prisma.menu.create({ data: { slug: "plant-stocks", label: "Data Barang Produksi", path: "/stocks/plant", icon: "PackageCheck", sortOrder: 6 } });
  const mOverallStocks = await prisma.menu.create({ data: { slug: "overall-stocks", label: "Data Barang Keseluruhan", path: "/stocks/overall", icon: "Boxes", sortOrder: 7 } });
  const mBranch = await prisma.menu.create({ data: { slug: "branch-shipments", label: "Kirim ke Branch", path: "/stocks/branch", icon: "Send", sortOrder: 8 } });
  const mFinance = await prisma.menu.create({ data: { slug: "finance", label: "Keuangan", path: "/finance", icon: "Wallet", sortOrder: 9 } });

  const mAdminGrp = await prisma.menu.create({ data: { slug: "app-management", label: "Manajemen Aplikasi", path: null, icon: "Settings2", sortOrder: 10 } });
  const mUsers = await prisma.menu.create({ data: { slug: "users", label: "Manajemen User", path: "/admin/users", icon: "UserCog", parentId: mAdminGrp.id, sortOrder: 1 } });
  const mRoles = await prisma.menu.create({ data: { slug: "roles", label: "Manajemen Role", path: "/admin/roles", icon: "ShieldCheck", parentId: mAdminGrp.id, sortOrder: 2 } });
  const mMenus = await prisma.menu.create({ data: { slug: "menus", label: "Manajemen Menu", path: "/admin/menus", icon: "ListTree", parentId: mAdminGrp.id, sortOrder: 3 } });
  const mPlants = await prisma.menu.create({ data: { slug: "plants", label: "Manajemen Plant", path: "/admin/plants", icon: "Building2", parentId: mAdminGrp.id, sortOrder: 4 } });
  const mAudits = await prisma.menu.create({ data: { slug: "audit-logs", label: "Audit Log", path: "/admin/audit-logs", icon: "History", parentId: mAdminGrp.id, sortOrder: 5 } });
  const mSettings = await prisma.menu.create({ data: { slug: "settings", label: "Pengaturan Aplikasi", path: "/admin/settings", icon: "Sliders", parentId: mAdminGrp.id, sortOrder: 6 } });

  const allLeafMenus = [mDash, mUnits, mSuppliers, mMaterials, mLosses, mPurchases, mCategories, mTypes, mColors, mSizes, mPayMethods, mBanks, mMasterRec, mProdRec, mProductions, mProdPayments, mPlantStocks, mOverallStocks, mBranch, mFinance, mUsers, mRoles, mMenus, mPlants, mAudits, mSettings];

  // 4. Roles
  const rSuper = await prisma.role.create({ data: { name: "Super Admin", description: "Akses penuh seluruh plant dan modul", isSuperAdmin: true } });
  const rManager = await prisma.role.create({ data: { name: "Plant Manager", description: "Verifikasi pembelian, pantau produksi, stok, dan keuangan plant" } });
  const rPurchasing = await prisma.role.create({ data: { name: "Purchasing", description: "Kelola supplier, bahan baku, dan buat transaksi pembelian" } });
  const rProduksi = await prisma.role.create({ data: { name: "Produksi", description: "Kelola resep, work order produksi, dan setor barang jadi" } });
  const rKeuangan = await prisma.role.create({ data: { name: "Keuangan", description: "Akses ringkasan keuangan dan verifikasi pembelian" } });

  // Permissions helper
  const grant = async (roleId: number, menus: { id: number; v?: boolean; c?: boolean; u?: boolean; d?: boolean; a?: boolean }[]) => {
    await prisma.roleMenuPermission.createMany({
      data: menus.map((m) => ({ roleId, menuId: m.id, canView: m.v ?? true, canCreate: m.c ?? false, canUpdate: m.u ?? false, canDelete: m.d ?? false, canApprove: m.a ?? false })),
    });
  };

  await grant(
    rManager.id,
    allLeafMenus
      .filter((m) => ![mUsers.id, mRoles.id, mMenus.id, mPlants.id, mSettings.id].includes(m.id))
      .map((m) => ({ id: m.id, v: true, c: true, u: true, d: false, a: true }))
  );
  await grant(rPurchasing.id, [
    { id: mDash.id },
    { id: mUnits.id, c: true, u: true },
    { id: mSuppliers.id, c: true, u: true },
    { id: mMaterials.id, c: true, u: true },
    { id: mPurchases.id, c: true, u: true },
  ]);
  await grant(rProduksi.id, [
    { id: mDash.id },
    { id: mMaterials.id },
    { id: mLosses.id, c: true },
    { id: mMasterRec.id, c: true, u: true },
    { id: mProdRec.id, c: true, u: true },
    { id: mProductions.id, c: true, u: true },
    { id: mPlantStocks.id, u: true },
    { id: mOverallStocks.id },
  ]);
  await grant(rKeuangan.id, [
    { id: mDash.id },
    { id: mPurchases.id, a: true },
    { id: mFinance.id },
    { id: mOverallStocks.id },
  ]);

  // 5. Users (password: password123)
  const pw = await bcrypt.hash("password123", 10);
  const uSuper = await prisma.user.create({
    data: { name: "Casandra Admin", username: "superadmin", email: "admin@casandra.id", passwordHash: pw, roleId: rSuper.id },
  });
  await prisma.user.create({
    data: { name: "Budi Santoso", username: "manager1", email: "budi@casandra.id", passwordHash: pw, roleId: rManager.id, plantAccess: { create: [{ plantId: p1.id }, { plantId: p2.id }] } },
  });
  await prisma.user.create({
    data: { name: "Rina Purchasing", username: "purchasing1", email: "rina@casandra.id", passwordHash: pw, roleId: rPurchasing.id, plantAccess: { create: [{ plantId: p1.id }] } },
  });
  await prisma.user.create({
    data: { name: "Andi Produksi", username: "produksi1", email: "andi@casandra.id", passwordHash: pw, roleId: rProduksi.id, plantAccess: { create: [{ plantId: p1.id }] } },
  });
  await prisma.user.create({
    data: { name: "Dewi Keuangan", username: "keuangan1", email: "dewi@casandra.id", passwordHash: pw, roleId: rKeuangan.id, plantAccess: { create: [{ plantId: p1.id }, { plantId: p2.id }] } },
  });

  // 6. Units & Conversions
  const uYard = await prisma.unit.create({ data: { code: "Yard", name: "Yard" } });
  const uMeter = await prisma.unit.create({ data: { code: "Meter", name: "Meter" } });
  const uRoll = await prisma.unit.create({ data: { code: "Roll", name: "Roll" } });
  const uKg = await prisma.unit.create({ data: { code: "Kg", name: "Kilogram" } });
  const uGram = await prisma.unit.create({ data: { code: "Gram", name: "Gram" } });
  const uPcs = await prisma.unit.create({ data: { code: "Pcs", name: "Pieces" } });
  const uLusin = await prisma.unit.create({ data: { code: "Lusin", name: "Lusin" } });

  await prisma.unitConversion.createMany({
    data: [
      { fromUnitId: uYard.id, toUnitId: uMeter.id, factor: 0.9144 },
      { fromUnitId: uRoll.id, toUnitId: uYard.id, factor: 50 },
      { fromUnitId: uKg.id, toUnitId: uGram.id, factor: 1000 },
      { fromUnitId: uLusin.id, toUnitId: uPcs.id, factor: 12 },
    ],
  });

  // 7. Suppliers, Categories, Types, Colors, Sizes
  const sup1 = await prisma.supplier.create({ data: { code: "SUP-001", name: "CV Tekstil Nusantara", phone: "022-6012345", email: "sales@tekstilnusantara.id", address: "Bandung" } });
  const sup2 = await prisma.supplier.create({ data: { code: "SUP-002", name: "Toko Aksesoris Garment Jaya", phone: "022-7208899", address: "Pasar Baru Bandung" } });

  const catCelana = await prisma.category.create({ data: { name: "Celana" } });
  const catVest = await prisma.category.create({ data: { name: "Vest" } });
  const catKemeja = await prisma.category.create({ data: { name: "Kemeja" } });
  const catDress = await prisma.category.create({ data: { name: "Dress" } });
  const catOuter = await prisma.category.create({ data: { name: "Outer" } });

  const typeWanita = await prisma.productType.create({ data: { name: "Wanita" } });
  await prisma.productType.createMany({ data: [{ name: "Pria" }, { name: "Anak-anak" }, { name: "Unisex" }] });

  const colHijau = await prisma.color.create({ data: { name: "Hijau", hex: "#16a34a" } });
  const colCream = await prisma.color.create({ data: { name: "Cream", hex: "#e7dec8" } });
  await prisma.color.createMany({ data: [{ name: "Hitam", hex: "#18181b" }, { name: "Putih", hex: "#fafafa" }, { name: "Navy", hex: "#1e3a8a" }] });

  await prisma.size.createMany({
    data: [
      { name: "XS", sortOrder: 1 },
      { name: "S", sortOrder: 2 },
      { name: "M", sortOrder: 3 },
      { name: "L", sortOrder: 4 },
      { name: "XL", sortOrder: 5 },
      { name: "XXL", sortOrder: 6 },
      { name: "All Size", sortOrder: 7, noPrefix: true },
    ],
  });

  await prisma.paymentMethod.createMany({
    data: [
      { name: "Transfer Bank", type: "BANK" },
      { name: "Tunai / Cash", type: "NON_BANK" },
      { name: "QRIS / E-Wallet", type: "NON_BANK" },
      { name: "Tempo / Giro", type: "BANK" },
    ],
  });

  await prisma.bank.createMany({
    data: [
      { code: "BCA", name: "Bank Central Asia", accountNo: "7770123456", accountName: "PT Casandra Utama" },
      { code: "MANDIRI", name: "Bank Mandiri", accountNo: "1300098765432", accountName: "PT Casandra Utama" },
      { code: "BRI", name: "Bank Rakyat Indonesia", accountNo: "000501001234301", accountName: "Casandra Garment" },
    ],
  });
  const sizeM = await prisma.size.findUniqueOrThrow({ where: { name: "M" } });
  const sizeXL = await prisma.size.findUniqueOrThrow({ where: { name: "XL" } });

  // 8. Materials (Global lintas semua plant)
  const matToyobo = await prisma.material.create({
    data: { code: "BHN-0001", name: "Kain Katun Toyobo Hijau", unitId: uMeter.id, price: 38000, stock: 120, notes: "Stok awal gudang utama" },
  });
  const matLinen = await prisma.material.create({
    data: { code: "BHN-0002", name: "Kain Linen Rami Cream", unitId: uYard.id, price: 42000, stock: 95 },
  });
  const matKancing = await prisma.material.create({
    data: { code: "BHN-0003", name: "Kancing Mutiara 12mm", unitId: uPcs.id, price: 1200, stock: 600 },
  });
  const matBenang = await prisma.material.create({
    data: { code: "BHN-0004", name: "Benang Jahit Astra", unitId: uPcs.id, price: 3500, stock: 150 },
  });
  const matToyoboP2 = await prisma.material.create({
    data: { code: "BHN-0005", name: "Kain Katun Toyobo Navy", unitId: uMeter.id, price: 39000, stock: 80 },
  });

  // 9. Purchases (1 Approved, 1 Menunggu Verifikasi)
  await prisma.purchase.create({
    data: {
      trxNo: "PB-20261201-0001",
      date: new Date("2026-12-01"),
      supplierId: sup1.id,
      paymentMethod: "Transfer BCA",
      total: 4560000,
      status: "APPROVED",
      createdById: uSuper.id,
      createdByName: "Rina Purchasing",
      verifiedById: uSuper.id,
      verifiedByName: "Budi Santoso",
      verifiedAt: new Date("2026-12-01T10:30:00Z"),
      verifyNote: "Nota dan fisik kain sesuai",
      items: {
        create: [{ materialId: matToyobo.id, qty: 120, unitId: uMeter.id, price: 38000, subtotal: 4560000, qtyBase: 120 }],
      },
    },
  });

  await prisma.purchase.create({
    data: {
      trxNo: "PB-20261204-0001",
      date: new Date("2026-12-04"),
      supplierId: sup2.id,
      paymentMethod: "Transfer Mandiri",
      total: 768000,
      status: "MENUNGGU_VERIFIKASI",
      createdById: uSuper.id,
      createdByName: "Rina Purchasing",
      notes: "Pembelian aksesoris kancing & benang — menunggu verifikasi gudang",
      items: {
        create: [
          { materialId: matKancing.id, qty: 30, unitId: uLusin.id, price: 14400, subtotal: 432000, qtyBase: 360 },
          { materialId: matBenang.id, qty: 8, unitId: uLusin.id, price: 42000, subtotal: 336000, qtyBase: 96 },
        ],
      },
    },
  });

  // 10. Master Recipe & Product Recipe
  const mrSedra = await prisma.masterRecipe.create({
    data: { msku: "111666345", name: "Sedra Crop", categoryId: catOuter.id, typeId: typeWanita.id, description: "Outer crop lengan panjang model kancing depan" },
  });
  const mrAluna = await prisma.masterRecipe.create({
    data: { msku: "111666346", name: "Aluna Vest", categoryId: catVest.id, typeId: typeWanita.id, description: "Vest linen kasual" },
  });

  // Sedra Crop Hijau XL: 1.5 Yard Toyobo (= 1.3716 m -> 52.120,8) + 5 Pcs Kancing (6.000) + 1 Pcs Benang (3.500) = Rp 61.621
  const prSedra = await prisma.productRecipe.create({
    data: {
      sku: "111666347",
      masterId: mrSedra.id,
      colorId: colHijau.id,
      sizeId: sizeXL.id,
      name: "Sedra Crop Hijau XL",
      hpp: 61621,
      items: {
        create: [
          { materialId: matToyobo.id, qty: 1.5, unitId: uYard.id },
          { materialId: matKancing.id, qty: 5, unitId: uPcs.id },
          { materialId: matBenang.id, qty: 1, unitId: uPcs.id },
        ],
      },
    },
  });

  const prAluna = await prisma.productRecipe.create({
    data: {
      sku: "111666348",
      masterId: mrAluna.id,
      colorId: colCream.id,
      sizeId: sizeM.id,
      name: "Aluna Vest Cream M",
      hpp: 57900,
      items: {
        create: [
          { materialId: matLinen.id, qty: 1.2, unitId: uYard.id },
          { materialId: matKancing.id, qty: 4, unitId: uPcs.id },
          { materialId: matBenang.id, qty: 1, unitId: uPcs.id },
        ],
      },
    },
  });

  // 11. Production (1 Selesai Sebagian: 5/10 pcs) & PlantStock & OverallStock
  const prod1 = await prisma.production.create({
    data: {
      code: "WO-20261202-0001",
      plantId: p1.id,
      recipeId: prSedra.id,
      startDate: new Date("2026-12-02"),
      qty: 10,
      qtyProduced: 5,
      laborCostPerUnit: 25000,
      otherCostTotal: 50000,
      otherCostPerUnit: 5000,
      materialCostPerUnit: 61621,
      hppPerUnit: 91621,
      totalHpp: 916210,
      itemStatus: "BARANG_BARU",
      status: "SELESAI_SEBAGIAN",
      materialsDeducted: true,
      createdByName: "Andi Produksi",
      usages: {
        create: [
          { materialId: matToyobo.id, qtyBase: 13.716, unitPrice: 38000, value: 521208 },
          { materialId: matKancing.id, qtyBase: 50, unitPrice: 1200, value: 60000 },
          { materialId: matBenang.id, qtyBase: 10, unitPrice: 3500, value: 35000 },
        ],
      },
    },
  });

  await prisma.production.create({
    data: {
      code: "WO-20261204-0001",
      plantId: p1.id,
      recipeId: prAluna.id,
      startDate: new Date("2026-12-04"),
      qty: 12,
      qtyProduced: 0,
      laborCostPerUnit: 22000,
      otherCostTotal: 36000,
      otherCostPerUnit: 3000,
      materialCostPerUnit: 57900,
      hppPerUnit: 82900,
      totalHpp: 994800,
      itemStatus: "RESTOK",
      status: "MENUNGGU",
      materialsDeducted: false,
      createdByName: "Andi Produksi",
    },
  });

  await prisma.plantStock.create({ data: { plantId: p1.id, recipeId: prSedra.id, stock: 5, hppPerUnit: 91621 } });
  await prisma.overallStock.create({ data: { plantId: p1.id, recipeId: prSedra.id, stock: 8, hppPerUnit: 91621 } });
  await prisma.stockMovement.create({
    data: { type: "PRODUKSI_MASUK", plantId: p1.id, recipeId: prSedra.id, qty: 5, hppPerUnit: 91621, refType: "PRODUCTION", refId: prod1.id, note: "Hasil produksi parsial 5 pcs", createdByName: "Andi Produksi" },
  });

  await prisma.branchShipment.create({
    data: {
      code: "BR-20261204-0001",
      plantId: p1.id,
      branchName: "Branch Jakarta Selatan",
      status: "DRAFT",
      notes: "Persiapan pengiriman batch awal (modul tahap lanjutan)",
      createdByName: "Casandra Admin",
      items: { create: [{ recipeId: prSedra.id, qty: 2, hppPerUnit: 91621 }] },
    },
  });

  void catCelana;
  void catKemeja;
  void catDress;
  void matToyoboP2;

  console.log("Seed selesai!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
