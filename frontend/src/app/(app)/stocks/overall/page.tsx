"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Card, CardContent, EmptyState, Input, PageHeader } from "@/components/ui/primitives";
import { formatNum, formatRp } from "@/lib/utils";

export default function OverallStocksPage() {
  const { token, activePlantId } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!token) return;
    apiFetch(`/api/overall-stocks?search=${encodeURIComponent(search)}`, { token, plantId: activePlantId })
      .then((r) => setRows(r.data || []))
      .catch((e) => toast.error(e.message));
  }, [token, activePlantId, search]);

  const totalQty = rows.reduce((a, r) => a + r.stock, 0);
  const totalVal = rows.reduce((a, r) => a + Number(r.totalValue || 0), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Barang Keseluruhan"
        subtitle="Rekapitulasi stok barang jadi lintas plant / konveksi"
      />

      <div className="grid sm:grid-cols-2 gap-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total Stok Keseluruhan</p><p className="text-xl font-semibold mt-1">{formatNum(totalQty)} pcs</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Total Nilai Inventori</p><p className="text-xl font-semibold mt-1 text-primary">{formatRp(totalVal)}</p></CardContent></Card>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="mb-4 max-w-sm relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama produk, SKU, atau MSKU..." className="pl-9" />
          </div>

          {rows.length === 0 ? (
            <EmptyState title="Belum ada stok di Data Barang Keseluruhan" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">Plant / Konveksi</th>
                    <th className="pb-2.5 pr-3 font-medium">Produk</th>
                    <th className="pb-2.5 pr-3 font-medium">Jenis / Kategori</th>
                    <th className="pb-2.5 pr-3 font-medium">Resep Master</th>
                    <th className="pb-2.5 pr-3 font-medium">MSKU / SKU</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Stok</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">HPP / Unit</th>
                    <th className="pb-2.5 font-medium text-right">Total Nilai</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/40">
                      <td className="py-2.5 pr-3"><Badge variant="outline">{r.plant?.code} — {r.plant?.name}</Badge></td>
                      <td className="py-2.5 pr-3 font-medium">{r.recipe?.name}</td>
                      <td className="py-2.5 pr-3 text-xs">{r.recipe?.master?.type?.name} • {r.recipe?.master?.category?.name}</td>
                      <td className="py-2.5 pr-3 text-xs">{r.recipe?.master?.name}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs">
                        <div>MSKU: {r.recipe?.master?.msku}</div>
                        <div className="text-primary">SKU: {r.recipe?.sku}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold">{formatNum(r.stock)} pcs</td>
                      <td className="py-2.5 pr-3 text-right">{formatRp(r.hppPerUnit)}</td>
                      <td className="py-2.5 text-right font-semibold text-primary">{formatRp(r.totalValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
