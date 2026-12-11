"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, PageHeader, Select } from "@/components/ui/primitives";
import { assetUrl, formatNum, formatRp } from "@/lib/utils";
import { getAvailableUnitsForMaterial, previewBaseQty } from "@/lib/units";
import { useSubmitLock } from "@/lib/use-submit-lock";
import { MaterialSearchPicker, type PickerMaterial } from "@/components/material-picker";

export default function ProductRecipesPage() {
  const { token, activePlantId, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [masters, setMasters] = useState<any[]>([]);
  const [colors, setColors] = useState<any[]>([]);
  const [sizes, setSizes] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [globalConvs, setGlobalConvs] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [editing, setEditing] = useState<any>(null);
  const [file, setFile] = useState<File | null>(null);
  const { busy, run } = useSubmitLock();

  const [form, setForm] = useState({
    sku: "",
    masterId: "",
    colorId: "",
    sizeId: "",
    name: "",
    items: [] as { materialId: string; qty: string; unitId: string }[],
  });

  const load = async () => {
    if (!token) return;
    const [pr, mr, co, sz, mat, un, gc] = await Promise.all([
      apiFetch(`/api/product-recipes?search=${encodeURIComponent(search)}`, { token }),
      apiFetch("/api/master-recipes?active=true", { token }),
      apiFetch("/api/colors?active=true", { token }),
      apiFetch("/api/sizes?active=true", { token }),
      apiFetch("/api/materials?active=true", { token, plantId: activePlantId }),
      apiFetch("/api/units?active=true", { token }),
      apiFetch("/api/unit-conversions", { token }),
    ]);
    setRows(pr.data || []);
    setMasters(mr.data || []);
    setColors(co.data || []);
    setSizes(sz.data || []);
    setMaterials(mat.data || []);
    setUnits(un.data || []);
    setGlobalConvs(gc.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token, activePlantId, search]);

  const computeAutoName = (masterId: string, colorId: string, sizeId: string) => {
    const m = masters.find((x) => String(x.id) === masterId);
    const c = colors.find((x) => String(x.id) === colorId);
    const s = sizes.find((x) => String(x.id) === sizeId);
    return [m?.name, c?.name, s?.noPrefix ? null : s?.name].filter(Boolean).join(" ");
  };

  const openCreate = () => {
    const mid = String(masters[0]?.id ?? "");
    const cid = String(colors[0]?.id ?? "");
    const sid = String(sizes[0]?.id ?? "");
    setEditing(null);
    setFile(null);
    setForm({
      sku: "",
      masterId: mid,
      colorId: cid,
      sizeId: sid,
      name: computeAutoName(mid, cid, sid),
      items: [],
    });
    setOpen(true);
  };

  const addBomItem = (m: PickerMaterial) => {
    setForm((f) => ({
      ...f,
      items: [...f.items, { materialId: String(m.id), qty: "1", unitId: String(m.unitId) }],
    }));
  };

  const openEdit = (r: any) => {
    setEditing(r);
    setFile(null);
    setForm({
      sku: r.sku,
      masterId: String(r.masterId),
      colorId: String(r.colorId),
      sizeId: String(r.sizeId),
      name: r.name,
      items: r.items.map((it: any) => ({ materialId: String(it.materialId), qty: String(it.qty), unitId: String(it.unitId) })),
    });
    setOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.items.length === 0) {
      toast.error("Cari dan tambahkan minimal 1 bahan baku pada BOM");
      return;
    }
    await run(async () => {
      try {
        const fd = new FormData();
        fd.append(
          "data",
          JSON.stringify({
            sku: form.sku,
            masterId: Number(form.masterId),
            colorId: Number(form.colorId),
            sizeId: Number(form.sizeId),
            name: form.name,
            items: form.items.map((it) => ({ materialId: Number(it.materialId), qty: Number(it.qty), unitId: Number(it.unitId) })),
          })
        );
        if (file) fd.append("photo", file);
        if (editing) {
          await apiFetch(`/api/product-recipes/${editing.id}`, { method: "PUT", token, body: fd });
          toast.success("Resep Barang Produksi diperbarui");
        } else {
          await apiFetch("/api/product-recipes", { method: "POST", token, body: fd });
          toast.success("Resep Barang Produksi dibuat");
        }
        setOpen(false);
        load();
      } catch (e: any) {
        toast.error(e.message);
      }
    });
  };

  const remove = async (r: any) => {
    if (!confirm(`Hapus SKU ${r.sku} (${r.name})?`)) return;
    try {
      await apiFetch(`/api/product-recipes/${r.id}`, { method: "DELETE", token });
      toast.success("SKU dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const estimatedHpp = form.items.reduce((sum, it) => {
    const mat = materials.find((x) => String(x.id) === it.materialId);
    const opts = getAvailableUnitsForMaterial(mat, units, globalConvs);
    const opt = opts.find((o) => String(o.unitId) === it.unitId) || opts[0];
    const baseQty = previewBaseQty(Number(it.qty || 0), opt);
    return sum + baseQty * Number(mat?.price || 0);
  }, 0);

  return (
    <div>
      <PageHeader
        title="Resep Barang Produksi (SKU)"
        subtitle="Varian produk dengan SKU otomatis, BOM dengan pilihan satuan & konversi khusus bahan, dan kalkulasi HPP akurat"
        actions={
          can("product-recipes", "create") && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Tambah Resep SKU
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="mb-4 max-w-sm relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari SKU, MSKU, atau nama barang..." className="pl-9" />
          </div>

          {rows.length === 0 ? (
            <EmptyState title="Belum ada Resep Barang Produksi" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">Sample</th>
                    <th className="pb-2.5 pr-3 font-medium">SKU / MSKU</th>
                    <th className="pb-2.5 pr-3 font-medium">Nama Barang</th>
                    <th className="pb-2.5 pr-3 font-medium">Varian</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Estimasi HPP Bahan</th>
                    <th className="pb-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/40">
                      <td className="py-2.5 pr-3">
                        {r.photo ? (
                          <img src={assetUrl(r.photo)} alt={r.name} className="h-10 w-10 rounded-lg object-cover border" />
                        ) : (
                          <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center text-[10px] text-muted-foreground">Sample</div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-mono text-xs font-semibold text-primary">{r.sku}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">MSKU: {r.master?.msku}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium">{r.name}</p>
                        <p className="text-xs text-muted-foreground">{r.master?.category?.name} • {r.master?.type?.name}</p>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1.5">
                          <span className="h-3 w-3 rounded-full border shrink-0" style={{ backgroundColor: r.color?.hex || "#ccc" }} />
                          <span className="text-xs whitespace-nowrap">{r.color?.name} / {r.size?.name}</span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold whitespace-nowrap">{formatRp(r.hpp)}</td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                        <Button size="icon" variant="ghost" onClick={() => setDetail(r)} title="Lihat BOM"><Eye className="h-3.5 w-3.5" /></Button>
                        {can("product-recipes", "update") && (
                          <Button size="icon" variant="ghost" onClick={() => openEdit(r)} title="Edit"><Pencil className="h-3.5 w-3.5" /></Button>
                        )}
                        {can("product-recipes", "delete") && (
                          <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove(r)} title="Hapus"><Trash2 className="h-3.5 w-3.5" /></Button>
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

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit Resep SKU" : "Tambah Resep Barang Produksi"} size="lg">
        <form onSubmit={save} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Resep Master (MSKU)</Label>
              <Select
                value={form.masterId}
                onChange={(e) => {
                  const mid = e.target.value;
                  setForm({ ...form, masterId: mid, name: computeAutoName(mid, form.colorId, form.sizeId) });
                }}
                required
              >
                {masters.map((m) => <option key={m.id} value={m.id}>{m.msku} — {m.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>SKU (kosongkan untuk auto-generate)</Label>
              <Input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="Auto turunan MSKU" />
            </div>
            <div>
              <Label>Warna</Label>
              <Select
                value={form.colorId}
                onChange={(e) => {
                  const cid = e.target.value;
                  setForm({ ...form, colorId: cid, name: computeAutoName(form.masterId, cid, form.sizeId) });
                }}
                required
              >
                {colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Ukuran</Label>
              <Select
                value={form.sizeId}
                onChange={(e) => {
                  const sid = e.target.value;
                  setForm({ ...form, sizeId: sid, name: computeAutoName(form.masterId, form.colorId, sid) });
                }}
                required
              >
                {sizes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </div>
          </div>

          <div>
            <Label>Nama Barang (Otomatis dari Master + Warna + Ukuran)</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>

          <div className="space-y-2.5">
            <div>
              <Label>Cari & Tambah Bahan Baku ke BOM (Kode atau Nama Bahan)</Label>
              <MaterialSearchPicker materials={materials} onSelect={addBomItem} />
            </div>

            {form.items.length === 0 ? (
              <div className="rounded-xl border border-dashed p-5 text-center text-xs text-muted-foreground bg-muted/15">
                Belum ada bahan baku di BOM. Ketik kode atau nama bahan pada kolom pencarian di atas.
              </div>
            ) : (
              form.items.map((it, idx) => {
                const mat = materials.find((x) => String(x.id) === it.materialId);
                const availUnits = getAvailableUnitsForMaterial(mat, units, globalConvs);
                const selectedOpt = availUnits.find((o) => String(o.unitId) === it.unitId) || availUnits[0];
                const baseQty = previewBaseQty(Number(it.qty || 0), selectedOpt);

                return (
                  <div key={idx} className="rounded-xl border p-3 bg-muted/20 space-y-2">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-border/50">
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-semibold text-primary mr-2">{mat?.code}</span>
                        <span className="text-sm font-medium">{mat?.name}</span>
                      </div>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="text-destructive shrink-0"
                        onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })}
                        title="Hapus bahan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-4">
                        <Label>Qty / Unit Produk</Label>
                        <Input type="number" step="any" min="0.0001" value={it.qty} onChange={(e) => {
                          const next = [...form.items]; next[idx].qty = e.target.value; setForm({ ...form, items: next });
                        }} required />
                      </div>
                      <div className="sm:col-span-8">
                        <Label>Satuan (Konversi Tersedia)</Label>
                        <Select value={it.unitId} onChange={(e) => {
                          const next = [...form.items]; next[idx].unitId = e.target.value; setForm({ ...form, items: next });
                        }} required>
                          {availUnits.map((u) => <option key={u.unitId} value={u.unitId}>{u.label}</option>)}
                        </Select>
                      </div>
                    </div>
                    {mat && (
                      <div className="text-[11px] text-muted-foreground flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/40">
                        <span>
                          Potong stok: <strong className="text-foreground">{formatNum(baseQty, 4)} {mat.unit?.code}</strong>
                          {selectedOpt?.roundToInt && " (dibulatkan)"}
                        </span>
                        <span>Biaya: <strong className="text-foreground">{formatRp(baseQty * Number(mat.price || 0))}</strong></span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl bg-muted/50 px-4 py-3 border">
            <span className="text-xs font-medium text-muted-foreground">Estimasi HPP Bahan / Unit</span>
            <span className="text-base font-semibold text-primary">{formatRp(estimatedHpp)}</span>
          </div>

          <div>
            <Label>Foto Sample Produk</Label>
            <Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>Batal</Button>
            <Button type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan & Hitung HPP"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={`BOM: ${detail?.name || ""}`} size="lg">
        {detail && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 items-center text-xs">
              <Badge variant="outline">SKU: {detail.sku}</Badge>
              <Badge variant="outline">MSKU: {detail.master?.msku}</Badge>
              <Badge variant="success">HPP Bahan/Unit: {formatRp(detail.hpp)}</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2">Bahan Baku</th>
                    <th className="pb-2 text-right">Kebutuhan / Unit</th>
                    <th className="pb-2 text-right">Harga Bahan Utama</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {detail.items?.map((it: any) => (
                    <tr key={it.id}>
                      <td className="py-2 font-medium">{it.material?.name}</td>
                      <td className="py-2 text-right">{formatNum(it.qty, 4)} {it.unit?.code}</td>
                      <td className="py-2 text-right">{formatRp(it.material?.price)} / {it.material?.unit?.code}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
