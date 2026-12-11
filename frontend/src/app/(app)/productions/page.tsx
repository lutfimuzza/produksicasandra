"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Play, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { formatDate, formatNum, formatRp } from "@/lib/utils";
import { useSubmitLock } from "@/lib/use-submit-lock";

const PROD_BADGE: Record<string, "default" | "warning" | "info" | "success"> = {
  MENUNGGU: "default",
  DIKERJAKAN: "warning",
  SELESAI_SEBAGIAN: "info",
  SELESAI: "success",
};

export default function ProductionsPage() {
  const { token, activePlantId, plants, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [openCreate, setOpenCreate] = useState(false);
  const [progTarget, setProgTarget] = useState<any>(null);
  const [progForm, setProgForm] = useState({ addQty: "0", markFinished: false, shortageReason: "" });
  const { busy, run } = useSubmitLock();

  const [form, setForm] = useState({
    plantId: "",
    recipeId: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: "",
    qty: "10",
    laborCostPerUnit: "25000",
    otherCostTotal: "0",
    itemStatus: "BARANG_BARU",
    notes: "",
  });

  const load = async () => {
    if (!token) return;
    const [p, r] = await Promise.all([
      apiFetch("/api/productions", { token, plantId: activePlantId }),
      apiFetch("/api/product-recipes?active=true", { token }),
    ]);
    setRows(p.data || []);
    setRecipes(r.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token, activePlantId]);

  const openModal = () => {
    setForm({
      plantId: activePlantId !== "all" ? activePlantId : String(plants[0]?.id ?? ""),
      recipeId: String(recipes[0]?.id ?? ""),
      startDate: new Date().toISOString().slice(0, 10),
      endDate: "",
      qty: "10",
      laborCostPerUnit: "25000",
      otherCostTotal: "0",
      itemStatus: "BARANG_BARU",
      notes: "",
    });
    setOpenCreate(true);
  };

  const createWo = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(async () => {
      try {
        await apiFetch("/api/productions", {
          method: "POST",
          token,
          plantId: form.plantId,
          body: JSON.stringify({
            ...form,
            plantId: Number(form.plantId),
            recipeId: Number(form.recipeId),
            qty: Number(form.qty),
            laborCostPerUnit: Number(form.laborCostPerUnit),
            otherCostTotal: Number(form.otherCostTotal),
          }),
        });
        toast.success("Work Order produksi dibuat");
        setOpenCreate(false);
        load();
      } catch (e: any) {
        toast.error(e.message);
      }
    });
  };

  const startProd = async (id: number) => {
    if (!confirm("Mulai produksi? Stok bahan baku akan langsung dipotong secara atomik sesuai Qty Produksi.")) return;
    await run(async () => {
      try {
        await apiFetch(`/api/productions/${id}/start`, { method: "POST", token });
        toast.success("Produksi dimulai & bahan baku terpotong");
        load();
      } catch (e: any) {
        toast.error(e.message);
      }
    });
  };

  const submitProgress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!progTarget) return;
    const remaining = progTarget.qty - progTarget.qtyProduced;
    const addQty = Math.trunc(Number(progForm.addQty || 0));
    if (!Number.isFinite(addQty) || addQty < 0 || addQty > remaining) {
      toast.error(`Tambahan selesai harus antara 0 sampai ${remaining} pcs`);
      return;
    }
    if (!progForm.markFinished && addQty === 0) {
      toast.error("Masukkan jumlah selesai minimal 1 pcs, atau centang 'Tandai Produksi Selesai'");
      return;
    }
    await run(async () => {
      try {
        await apiFetch(`/api/productions/${progTarget.id}/progress`, {
          method: "POST",
          token,
          body: JSON.stringify({
            qtyProduced: progTarget.qtyProduced + addQty,
            markFinished: progForm.markFinished,
            shortageReason: progForm.shortageReason,
          }),
        });
        toast.success("Progres produksi diperbarui & stok barang jadi tersinkron");
        setProgTarget(null);
        load();
      } catch (e: any) {
        toast.error(e.message);
      }
    });
  };

  const removeWo = async (id: number) => {
    if (!confirm("Hapus Work Order ini?")) return;
    try {
      await apiFetch(`/api/productions/${id}`, { method: "DELETE", token });
      toast.success("WO dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const remainingQty = progTarget ? Math.max(0, progTarget.qty - progTarget.qtyProduced) : 0;
  const parsedAddQty = Math.max(0, Math.min(remainingQty, Math.trunc(Number(progForm.addQty || 0)) || 0));
  const afterLeftover = remainingQty - parsedAddQty;
  const hasShortage = Boolean(progTarget && progForm.markFinished && afterLeftover > 0);

  return (
    <div>
      <PageHeader
        title="Produksi Barang (Work Order)"
        subtitle="Kelola jadwal produksi, pemotongan bahan baku otomatis, progres parsial, dan handler bahan baku rusak/shortage"
        actions={
          can("productions", "create") && (
            <Button onClick={openModal}>
              <Plus className="h-4 w-4" /> Buat Work Order
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="p-4">
          {rows.length === 0 ? (
            <EmptyState title="Belum ada Work Order produksi" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">Kode WO</th>
                    <th className="pb-2.5 pr-3 font-medium">Barang Produksi</th>
                    <th className="pb-2.5 pr-3 font-medium">Plant</th>
                    <th className="pb-2.5 pr-3 font-medium">Tanggal</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Progres</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">HPP / Unit</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Total HPP</th>
                    <th className="pb-2.5 pr-3 font-medium">Status</th>
                    <th className="pb-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/40">
                      <td className="py-3 pr-3">
                        <p className="font-mono text-xs font-semibold text-primary">{r.code}</p>
                        <Badge variant="outline" className="mt-1 text-[10px]">{r.itemStatus.replace("_", " ")}</Badge>
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-medium">{r.recipe?.name}</p>
                        <p className="text-xs text-muted-foreground font-mono">SKU: {r.recipe?.sku}</p>
                      </td>
                      <td className="py-3 pr-3"><Badge variant="outline">{r.plant?.code}</Badge></td>
                      <td className="py-3 pr-3 text-xs whitespace-nowrap">
                        <div>Mulai: {formatDate(r.startDate)}</div>
                        {r.endDate && <div className="text-muted-foreground">Selesai: {formatDate(r.endDate)}</div>}
                      </td>
                      <td className="py-3 pr-3 text-right">
                        <span className="font-semibold">{r.qtyProduced}</span> / {r.qty} pcs
                        {r.shortageQty > 0 && (
                          <div className="text-[11px] text-destructive">Loss/Shortage: {r.shortageQty} pcs</div>
                        )}
                      </td>
                      <td className="py-3 pr-3 text-right">{formatRp(r.hppPerUnit)}</td>
                      <td className="py-3 pr-3 text-right font-semibold">{formatRp(r.totalHpp)}</td>
                      <td className="py-3 pr-3">
                        <Badge variant={PROD_BADGE[r.status] || "default"}>{r.status.replace("_", " ")}</Badge>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap space-x-1">
                        {r.status === "MENUNGGU" && can("productions", "update") && (
                          <Button size="sm" variant="outline" onClick={() => startProd(r.id)}>
                            <Play className="h-3.5 w-3.5" /> Mulai
                          </Button>
                        )}
                        {r.status !== "SELESAI" && can("productions", "update") && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setProgTarget(r);
                              const rem = Math.max(0, r.qty - r.qtyProduced);
                              setProgForm({ addQty: String(rem), markFinished: false, shortageReason: "" });
                            }}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Progres
                          </Button>
                        )}
                        {r.status === "MENUNGGU" && !r.materialsDeducted && can("productions", "delete") && (
                          <Button size="icon" variant="ghost" className="text-destructive" onClick={() => removeWo(r.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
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

      {/* Create WO Modal */}
      <Modal open={openCreate} onClose={() => setOpenCreate(false)} title="Buat Work Order Produksi" size="lg">
        <form onSubmit={createWo} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Plant Konveksi</Label>
              <Select value={form.plantId} onChange={(e) => setForm({ ...form, plantId: e.target.value })} required>
                {plants.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Status Barang</Label>
              <Select value={form.itemStatus} onChange={(e) => setForm({ ...form, itemStatus: e.target.value })}>
                <option value="BARANG_BARU">Barang Baru</option>
                <option value="RESTOK">Restok</option>
              </Select>
            </div>
          </div>

          <div>
            <Label>Nama Barang Produksi (Resep SKU)</Label>
            <Select value={form.recipeId} onChange={(e) => setForm({ ...form, recipeId: e.target.value })} required>
              {recipes.map((r) => <option key={r.id} value={r.id}>{r.sku} — {r.name} (HPP Bahan: {formatRp(r.hpp)})</option>)}
            </Select>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <Label>Tanggal Mulai</Label>
              <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} required />
            </div>
            <div>
              <Label>Target Selesai (opsional)</Label>
              <Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
            </div>
            <div>
              <Label>Qty Produksi (Pcs)</Label>
              <Input type="number" min={1} value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} required />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Ongkos Jahit / Unit (Rp)</Label>
              <Input type="number" min={0} value={form.laborCostPerUnit} onChange={(e) => setForm({ ...form, laborCostPerUnit: e.target.value })} required />
            </div>
            <div>
              <Label>Biaya Lainnya Total Batch (Rp)</Label>
              <Input type="number" min={0} value={form.otherCostTotal} onChange={(e) => setForm({ ...form, otherCostTotal: e.target.value })} required />
            </div>
          </div>

          <div>
            <Label>Catatan</Label>
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpenCreate(false)} disabled={busy}>Batal</Button>
            <Button type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan Work Order"}</Button>
          </div>
        </form>
      </Modal>

      {/* Progress & Shortage Modal */}
      <Modal
        open={Boolean(progTarget)}
        onClose={() => setProgTarget(null)}
        title={`Update Progres — ${progTarget?.code || ""}`}
        description={progTarget?.recipe?.name || ""}
      >
        {progTarget && (
          <form onSubmit={submitProgress} className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border bg-muted/30 p-2.5">
                <p className="text-[11px] text-muted-foreground">Target</p>
                <p className="text-base font-semibold">{progTarget.qty} pcs</p>
              </div>
              <div className="rounded-xl border bg-emerald-500/10 border-emerald-500/25 p-2.5">
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Sudah Selesai</p>
                <p className="text-base font-semibold text-emerald-700 dark:text-emerald-300">{progTarget.qtyProduced} pcs</p>
              </div>
              <div className="rounded-xl border bg-amber-500/10 border-amber-500/25 p-2.5">
                <p className="text-[11px] text-amber-700 dark:text-amber-300">Sisa Belum</p>
                <p className="text-base font-semibold text-amber-700 dark:text-amber-300">{remainingQty} pcs</p>
              </div>
            </div>

            <div>
              <Label>Tambahan Selesai Kali Ini (maks. {remainingQty} pcs)</Label>
              <Input
                type="number"
                min={0}
                max={remainingQty}
                step={1}
                value={progForm.addQty}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === "") {
                    setProgForm({ ...progForm, addQty: "" });
                    return;
                  }
                  const clamped = Math.max(0, Math.min(remainingQty, Math.trunc(Number(raw))));
                  setProgForm({ ...progForm, addQty: String(clamped) });
                }}
                required
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground mt-1.5">
                <span>
                  Total selesai menjadi: <strong className="text-foreground">{progTarget.qtyProduced + parsedAddQty} / {progTarget.qty} pcs</strong>
                </span>
                <span>
                  Sisa setelah simpan: <strong className="text-foreground">{afterLeftover} pcs</strong>
                </span>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={progForm.markFinished}
                onChange={(e) => setProgForm({ ...progForm, markFinished: e.target.checked })}
              />
              <span>Tandai Produksi Selesai (tutup WO ini)</span>
            </label>

            {hasShortage && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Handler Selisih / Bahan Baku Rusak ({afterLeftover} pcs)</span>
                </div>
                <p className="text-muted-foreground">
                  Karena WO ditutup saat masih ada sisa <strong>{afterLeftover} pcs</strong> (total hasil {progTarget.qtyProduced + parsedAddQty} dari {progTarget.qty} pcs),
                  porsi bahan baku untuk {afterLeftover} pcs tersebut akan otomatis dicatat sebagai kerugian <strong>Bahan Baku Rusak / Loss Produksi</strong>.
                </p>
                <div>
                  <Label>Alasan Selisih / Kerusakan Bahan</Label>
                  <Input
                    value={progForm.shortageReason}
                    onChange={(e) => setProgForm({ ...progForm, shortageReason: e.target.value })}
                    placeholder="Contoh: Kain cacat / salah potong 1 pcs"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setProgTarget(null)} disabled={busy}>Batal</Button>
              <Button type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan Progres"}</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
