"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Boxes, Factory, Layers, PackageCheck, Send, ShoppingCart } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Card, CardContent, CardHeader, CardTitle, PageHeader } from "@/components/ui/primitives";
import { formatNum, formatRp } from "@/lib/utils";

export default function FinancePage() {
  const { token, activePlantId } = useApp();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (!token) return;
    apiFetch("/api/finance/summary", { token, plantId: activePlantId })
      .then((r) => setData(r.data))
      .catch((e) => toast.error(e.message));
  }, [token, activePlantId]);

  const s = data?.summary;
  const perPlant: any[] = data?.perPlant ?? [];

  const cards = [
    {
      title: "1. Aset Bahan Baku Tersedia",
      value: formatRp(s?.materialAssetTotal),
      sub: `Kerugian bahan rusak / loss: ${formatRp(s?.materialLossTotal)}`,
      icon: Layers,
    },
    {
      title: "2. Pembelian Bahan Baku",
      value: formatRp(s?.purchaseApprovedTotal),
      sub: `Approved (${s?.purchaseApprovedCount ?? 0} trx) • Pending: ${formatRp(s?.purchasePendingTotal)} (${s?.purchasePendingCount ?? 0} trx)`,
      icon: ShoppingCart,
    },
    {
      title: "3. Biaya Produksi",
      value: formatRp(s?.productionTotalCost),
      sub: `Bahan: ${formatRp(s?.productionMaterialCost)} • Ongkos: ${formatRp(s?.productionLaborCost)} • Lain: ${formatRp(s?.productionOtherCost)}`,
      icon: Factory,
    },
    {
      title: "4. Data Produksi Barang (Per Konveksi)",
      value: formatRp(s?.plantStockTotal),
      sub: `Total ${formatNum(s?.plantStockQty)} pcs di gudang produksi plant`,
      icon: PackageCheck,
    },
    {
      title: "5. Data Barang Keseluruhan",
      value: formatRp(s?.overallStockTotal),
      sub: `Total ${formatNum(s?.overallStockQty)} pcs siap distribusi`,
      icon: Boxes,
    },
    {
      title: "6. Pengiriman (Draft Branch)",
      value: formatRp(s?.shipmentDraftTotal),
      sub: `${s?.shipmentDraftCount ?? 0} draft pengiriman tercatat`,
      icon: Send,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Keuangan Terpadu"
        subtitle="Ringkasan nilai aset bahan baku, pembelian, biaya produksi, inventori konveksi, dan pengiriman"
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => (
          <Card key={c.title}>
            <CardContent className="p-5 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">{c.title}</p>
                <p className="text-xl font-semibold mt-1.5 tracking-tight text-primary">{c.value}</p>
                <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{c.sub}</p>
              </div>
              <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <c.icon className="h-4 w-4" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Rincian Keuangan Per Plant / Konveksi</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="pb-2.5 pr-3 font-medium">Plant</th>
                  <th className="pb-2.5 pr-3 font-medium text-right">Aset Bahan</th>
                  <th className="pb-2.5 pr-3 font-medium text-right">Bahan Rusak</th>
                  <th className="pb-2.5 pr-3 font-medium text-right">Beli Approved</th>
                  <th className="pb-2.5 pr-3 font-medium text-right">Beli Pending</th>
                  <th className="pb-2.5 pr-3 font-medium text-right">Nilai Brg Produksi</th>
                  <th className="pb-2.5 font-medium text-right">Nilai Keseluruhan</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {perPlant.map((p) => (
                  <tr key={p.plantId} className="hover:bg-muted/40">
                    <td className="py-2.5 pr-3 font-medium">{p.plantCode} — {p.plantName}</td>
                    <td className="py-2.5 pr-3 text-right">{formatRp(p.materialAsset)}</td>
                    <td className="py-2.5 pr-3 text-right text-destructive">{formatRp(p.materialLoss)}</td>
                    <td className="py-2.5 pr-3 text-right">{formatRp(p.purchaseApproved)}</td>
                    <td className="py-2.5 pr-3 text-right text-amber-600">{formatRp(p.purchasePending)}</td>
                    <td className="py-2.5 pr-3 text-right">{formatRp(p.plantStockValue)}</td>
                    <td className="py-2.5 text-right font-semibold text-primary">{formatRp(p.overallStockValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
