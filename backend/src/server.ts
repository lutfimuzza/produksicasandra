import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import fs from "node:fs";
import { env, prisma } from "./lib/core";
import { authenticate, readPlantIds } from "./middleware/auth";
import { auditLog } from "./middleware/audit";
import { errorHandler, notFound } from "./middleware/error";
import { uploadRoot } from "./middleware/upload";
import authRoutes from "./routes/auth";
import mastersRoutes from "./routes/masters";
import inventoryRoutes from "./routes/inventory";
import recipeRoutes from "./routes/recipes";
import productionRoutes from "./routes/production";
import stockRoutes from "./routes/stock";
import financeRoutes from "./routes/finance";
import adminRoutes, { publicSettings } from "./routes/admin";

fs.mkdirSync(uploadRoot, { recursive: true });

const app = express();
app.set("trust proxy", "loopback");
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(morgan("dev"));
app.use(express.json({ limit: "2mb" }));
app.use("/uploads", express.static(uploadRoot));

app.get("/api/health", (_req, res) => res.json({ status: "ok", app: "Produksi Casandra API" }));
app.use("/api", publicSettings);

// Audit interceptor dipasang sebelum route agar semua mutasi tercatat
app.use("/api", auditLog);
app.use("/api/auth", authRoutes);

// Semua endpoint di bawah wajib JWT
app.use("/api", authenticate);

app.get("/api/dashboard", async (req, res, next) => {
  try {
    const plantIds = readPlantIds(req);
    const [materials, pendingPurchases, activeProds, plantStocks, overallStocks, recentAudits] = await Promise.all([
      prisma.material.findMany({ where: { plantId: { in: plantIds } } }),
      prisma.purchase.count({ where: { plantId: { in: plantIds }, status: "MENUNGGU_VERIFIKASI" } }),
      prisma.production.findMany({ where: { plantId: { in: plantIds }, status: { in: ["MENUNGGU", "DIKERJAKAN", "SELESAI_SEBAGIAN"] } }, include: { recipe: true, plant: true }, orderBy: { id: "desc" }, take: 6 }),
      prisma.plantStock.findMany({ where: { plantId: { in: plantIds } } }),
      prisma.overallStock.findMany({ where: { plantId: { in: plantIds } } }),
      prisma.auditLog.findMany({ orderBy: { id: "desc" }, take: 8 }),
    ]);
    const matVal = materials.reduce((a, m) => a + Number(m.stock) * Number(m.price), 0);
    const plStockQty = plantStocks.reduce((a, s) => a + s.stock, 0);
    const ovStockQty = overallStocks.reduce((a, s) => a + s.stock, 0);
    res.json({ data: { materialAsset: matVal, pendingPurchases, activeProductions: activeProds, plantStockQty: plStockQty, overallStockQty: ovStockQty, recentAudits } });
  } catch (e) {
    next(e);
  }
});

app.use("/api", mastersRoutes);
app.use("/api", inventoryRoutes);
app.use("/api", recipeRoutes);
app.use("/api", productionRoutes);
app.use("/api", stockRoutes);
app.use("/api", financeRoutes);
app.use("/api", adminRoutes);

app.use(notFound);
app.use(errorHandler);

app.listen(env.port, process.env.HOST ?? "0.0.0.0", () => {
  console.log(`Produksi Casandra API running on http://localhost:${env.port}`);
});
