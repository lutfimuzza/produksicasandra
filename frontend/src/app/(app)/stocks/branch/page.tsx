"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Info, Plus } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { formatDateTime, formatNum } from "@/lib/utils";

export default function BranchShipmentsPage() {
  const { token, activePlantId, plants, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ plantId: "", branchName: "", notes: "", recipeId: "", qty: "1" });

  const load = async () => {
    if (!token) return;
    const [b, r] = await Promise.all([
      apiFetch("/api/branch-shipments", { token, plantId: activePlantId }),
      apiFetch("/api/product-recipes?active=true", { token }),
    ]);
    setRows(b.data || []);
    setRecipes(r.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token, activePlantId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/branch-shipments", {
        method: "POST",
        token,
        plantId: form.plantId,
        body: JSON.stringify({
          plantId: Number(form.plantId),
          branchName: form.branchName,
          notes: form.notes,
          items: [{ recipeId: Number(form.recipeId), qty: Number(form.qty) }],
        }),
      });
      toast.success("Draft pengiriman ke branch tersimpan");
      setOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Kirim ke Branch"
        subtitle="Modul persiapan distribusi barang jadi ke cabang/branch"
        actions={
          can("branch-shipments", "create") && (
            <Button
              onClick={() => {
                setForm({
                  plantId: activePlantId !== "all" ? activePlantId : String(plants[0]?.id ?? ""),
                  branchName: "",
                  notes: "",
                  recipeId: String(recipes[0]?.id ?? ""),
                  qty: "1",
                });
                setOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Buat Draft Pengiriman
            </Button>
          )
        }
      />

      <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-4 flex items-start gap-3 text-sm">
        <Info className="h-5 w-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-sky-800 dark:text-sky-300">Modul Tahap Lanjutan (Draft Persiapan)</p>
          <p className="text-xs text-muted-foreground mt-1">
            Kerangka data dan daftar draft pengiriman ke branch sudah terintegrasi dengan database dan audit log. Alur final pemotongan stok Data Barang Keseluruhan, surat jalan, serta penerimaan cabang akan dikembangkan pada tahap berikutnya tanpa memengaruhi stok aktif saat ini.
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          {rows.length === 0 ? (
            <EmptyState title="Belum ada draft pengiriman ke branch" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">Kode</th>
                    <th className="pb-2.5 pr-3 font-medium">Plant Asal</th>
                    <th className="pb-2.5 pr-3 font-medium">Tujuan Branch</th>
                    <th className="pb-2.5 pr-3 font-medium">Item Produk</th>
                    <th className="pb-2.5 pr-3 font-medium">Status</th>
                    <th className="pb-2.5 font-medium">Dibuat</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 font-mono text-xs font-semibold">{r.code}</td>
                      <td className="py-2.5 pr-3"><Badge variant="outline">{r.plant?.code}</Badge></td>
                      <td className="py-2.5 pr-3 font-medium">{r.branchName}</td>
                      <td className="py-2.5 pr-3 text-xs">
                        {r.items?.map((it: any) => (
                          <div key={it.id}>{it.recipe?.name} ({formatNum(it.qty)} pcs)</div>
                        ))}
                      </td>
                      <td className="py-2.5 pr-3"><Badge variant="info">{r.status}</Badge></td>
                      <td className="py-2.5 text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Buat Draft Kirim ke Branch">
        <form onSubmit={submit} className="space-y-4">
          <div>
            <Label>Plant Asal</Label>
            <Select value={form.plantId} onChange={(e) => setForm({ ...form, plantId: e.target.value })} required>
              {plants.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </Select>
          </div>
          <div>
            <Label>Nama Branch Tujuan</Label>
            <Input value={form.branchName} onChange={(e) => setForm({ ...form, branchName: e.target.value })} placeholder="Contoh: Branch Jakarta Selatan" required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <Label>Produk (SKU)</Label>
              <Select value={form.recipeId} onChange={(e) => setForm({ ...form, recipeId: e.target.value })} required>
                {recipes.map((r) => <option key={r.id} value={r.id}>{r.sku} — {r.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Qty</Label>
              <Input type="number" min={1} value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} required />
            </div>
          </div>
          <div>
            <Label>Catatan</Label>
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Draft</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
