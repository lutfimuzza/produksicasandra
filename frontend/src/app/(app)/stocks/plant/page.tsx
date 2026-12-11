"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowUpRight, Search } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, PageHeader } from "@/components/ui/primitives";
import { formatNum, formatRp } from "@/lib/utils";
import { useSubmitLock } from "@/lib/use-submit-lock";

export default function PlantStocksPage() {
  const { token, activePlantId, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [transfer, setTransfer] = useState<any>(null);
  const [qty, setQty] = useState("1");
  const [note, setNote] = useState("");
  const { busy, run } = useSubmitLock();

  const load = async () => {
    if (!token) return;
    const r = await apiFetch(`/api/plant-stocks?search=${encodeURIComponent(search)}`, { token, plantId: activePlantId });
    setRows(r.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token, activePlantId, search]);

  const submitTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transfer) return;
    await run(async () => {
      try {
        await apiFetch("/api/plant-stocks/transfer", {
          method: "POST",
          token,
          body: JSON.stringify({ plantId: transfer.plantId, recipeId: transfer.recipeId, qty: Number(qty), note }),
        });
        toast.success(`${qty} pcs berhasil dikirim ke Data Barang Keseluruhan`);
        setTransfer(null);
        load();
      } catch (e: any) {
        toast.error(e.message);
      }
    });
  };

  return (
    <div>
      <PageHeader
        title="Data Barang Produksi (Per Plant)"
        subtitle="Stok barang jadi per konveksi yang bertambah real-time mengikuti progres produksi"
      />
      <Card>
        <CardContent className="p-4">
          <div className="mb-4 max-w-sm relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama produk atau SKU..." className="pl-9" />
          </div>

          {rows.length === 0 ? (
            <EmptyState title="Belum ada stok barang produksi" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">Plant</th>
                    <th className="pb-2.5 pr-3 font-medium">Nama Produk</th>
                    <th className="pb-2.5 pr-3 font-medium">Jenis / Kategori</th>
                    <th className="pb-2.5 pr-3 font-medium">Resep Master</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Stok</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">HPP / Unit</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Total Nilai</th>
                    <th className="pb-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/40">
                      <td className="py-2.5 pr-3"><Badge variant="outline">{r.plant?.code}</Badge></td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium">{r.recipe?.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">SKU: {r.recipe?.sku}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-xs">{r.recipe?.master?.type?.name} • {r.recipe?.master?.category?.name}</td>
                      <td className="py-2.5 pr-3 text-xs">{r.recipe?.master?.name} ({r.recipe?.master?.msku})</td>
                      <td className="py-2.5 pr-3 text-right font-semibold">{formatNum(r.stock)} pcs</td>
                      <td className="py-2.5 pr-3 text-right">{formatRp(r.hppPerUnit)}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-primary">{formatRp(r.totalValue)}</td>
                      <td className="py-2.5 text-right">
                        {can("plant-stocks", "update") && r.stock > 0 && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setTransfer(r);
                              setQty(String(r.stock));
                              setNote("");
                            }}
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" /> Kirim ke Keseluruhan
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={Boolean(transfer)} onClose={() => setTransfer(null)} title="Kirim ke Data Barang Keseluruhan">
        {transfer && (
          <form onSubmit={submitTransfer} className="space-y-4">
            <div className="rounded-lg border p-3 bg-muted/30 text-xs space-y-1">
              <p className="font-semibold text-sm">{transfer.recipe?.name}</p>
              <p>Asal Plant: {transfer.plant?.name} • Stok Tersedia: <strong>{transfer.stock} pcs</strong></p>
            </div>
            <div>
              <Label>Jumlah Dikirim (pcs)</Label>
              <Input type="number" min={1} max={transfer.stock} value={qty} onChange={(e) => setQty(e.target.value)} required />
            </div>
            <div>
              <Label>Catatan Transfer (opsional)</Label>
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Setor batch siap jual..." />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setTransfer(null)} disabled={busy}>Batal</Button>
              <Button type="submit" disabled={busy}>{busy ? "Mengirim..." : "Kirim Stok"}</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
