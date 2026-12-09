import { Router } from "express";
import { asyncHandler, D, prisma, round2 } from "../lib/core";
import { can, readPlantIds } from "../middleware/auth";

const router = Router();

router.get(
  "/finance/summary",
  can("finance", "view"),
  asyncHandler(async (req, res) => {
    const plantIds = readPlantIds(req);

    const [plants, materials, losses, purchases, productions, plantStocks, overallStocks, shipments] = await Promise.all([
      prisma.plant.findMany({ where: { id: { in: plantIds } }, orderBy: { code: "asc" } }),
      prisma.material.findMany({ where: { plantId: { in: plantIds } }, include: { unit: true, plant: { select: { id: true, code: true, name: true } } } }),
      prisma.materialLoss.findMany({ where: { plantId: { in: plantIds } }, include: { material: true } }),
      prisma.purchase.findMany({ where: { plantId: { in: plantIds } } }),
      prisma.production.findMany({ where: { plantId: { in: plantIds } }, include: { usages: true } }),
      prisma.plantStock.findMany({ where: { plantId: { in: plantIds } }, include: { plant: true, recipe: true } }),
      prisma.overallStock.findMany({ where: { plantId: { in: plantIds } }, include: { plant: true, recipe: true } }),
      prisma.branchShipment.findMany({ where: { plantId: { in: plantIds } }, include: { items: true } }),
    ]);

    const materialAssetTotal = round2(materials.reduce((acc, m) => acc.add(D(m.stock).mul(m.price)), D(0)));
    const materialLossTotal = round2(losses.reduce((acc, l) => acc.add(l.value), D(0)));

    const purchaseApprovedTotal = round2(purchases.filter((p) => p.status === "APPROVED").reduce((acc, p) => acc.add(p.total), D(0)));
    const purchasePendingTotal = round2(purchases.filter((p) => p.status === "MENUNGGU_VERIFIKASI").reduce((acc, p) => acc.add(p.total), D(0)));

    let prodMaterialCost = D(0);
    let prodLaborCost = D(0);
    let prodOtherCost = D(0);
    for (const pr of productions) {
      const matSum = pr.usages.reduce((a, u) => a.add(u.value), D(0));
      prodMaterialCost = prodMaterialCost.add(matSum);
      prodLaborCost = prodLaborCost.add(D(pr.laborCostPerUnit).mul(pr.qtyProduced));
      prodOtherCost = prodOtherCost.add(D(pr.otherCostPerUnit).mul(pr.qtyProduced));
    }
    const prodTotalCost = round2(prodMaterialCost.add(prodLaborCost).add(prodOtherCost));

    const plantStockTotal = round2(plantStocks.reduce((acc, s) => acc.add(D(s.stock).mul(s.hppPerUnit)), D(0)));
    const overallStockTotal = round2(overallStocks.reduce((acc, s) => acc.add(D(s.stock).mul(s.hppPerUnit)), D(0)));
    const shipmentDraftTotal = round2(
      shipments.reduce((acc, sh) => acc.add(sh.items.reduce((a, it) => a.add(D(it.qty).mul(it.hppPerUnit)), D(0))), D(0))
    );

    const perPlant = plants.map((pl) => {
      const matVal = round2(materials.filter((m) => m.plantId === pl.id).reduce((a, m) => a.add(D(m.stock).mul(m.price)), D(0)));
      const lossVal = round2(losses.filter((l) => l.plantId === pl.id).reduce((a, l) => a.add(l.value), D(0)));
      const purApp = round2(purchases.filter((p) => p.plantId === pl.id && p.status === "APPROVED").reduce((a, p) => a.add(p.total), D(0)));
      const purPend = round2(purchases.filter((p) => p.plantId === pl.id && p.status === "MENUNGGU_VERIFIKASI").reduce((a, p) => a.add(p.total), D(0)));
      const plStock = round2(plantStocks.filter((s) => s.plantId === pl.id).reduce((a, s) => a.add(D(s.stock).mul(s.hppPerUnit)), D(0)));
      const ovStock = round2(overallStocks.filter((s) => s.plantId === pl.id).reduce((a, s) => a.add(D(s.stock).mul(s.hppPerUnit)), D(0)));
      return {
        plantId: pl.id,
        plantCode: pl.code,
        plantName: pl.name,
        materialAsset: matVal.toString(),
        materialLoss: lossVal.toString(),
        purchaseApproved: purApp.toString(),
        purchasePending: purPend.toString(),
        plantStockValue: plStock.toString(),
        overallStockValue: ovStock.toString(),
      };
    });

    res.json({
      data: {
        summary: {
          materialAssetTotal: materialAssetTotal.toString(),
          materialLossTotal: materialLossTotal.toString(),
          purchaseApprovedTotal: purchaseApprovedTotal.toString(),
          purchaseApprovedCount: purchases.filter((p) => p.status === "APPROVED").length,
          purchasePendingTotal: purchasePendingTotal.toString(),
          purchasePendingCount: purchases.filter((p) => p.status === "MENUNGGU_VERIFIKASI").length,
          productionMaterialCost: round2(prodMaterialCost).toString(),
          productionLaborCost: round2(prodLaborCost).toString(),
          productionOtherCost: round2(prodOtherCost).toString(),
          productionTotalCost: prodTotalCost.toString(),
          plantStockTotal: plantStockTotal.toString(),
          plantStockQty: plantStocks.reduce((a, s) => a + s.stock, 0),
          overallStockTotal: overallStockTotal.toString(),
          overallStockQty: overallStocks.reduce((a, s) => a + s.stock, 0),
          shipmentDraftTotal: shipmentDraftTotal.toString(),
          shipmentDraftCount: shipments.length,
        },
        perPlant,
      },
    });
  })
);

export default router;
