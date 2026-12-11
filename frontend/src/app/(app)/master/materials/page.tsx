"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { assetUrl, formatNum, formatRp } from "@/lib/utils";
import { useSubmitLock } from "@/lib/use-submit-lock";

interface ConvRow {
  unitId: string;
  factorToBase: string;
  roundToInt: boolean;
}

export default function MaterialsPage() {
  const { token, activePlantId, plants, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [lossOpen, setLossOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [lossTarget, setLossTarget] = useState<any>(null);
  const [file, setFile] = useState<File | null>(null);
  const { busy, run } = useSubmitLock();
  const [form, setForm] = useState({
    code: "",
    name: "",
    unitId: "",
    price: "0",
    notes: "",
    conversions: [] as ConvRow[],
  });
  const [lossForm, setLossForm] = useState({ plantId: "", qty: "", unitId: "", reason: "" });

  const load = async () => {
    if (!token) return;
    const [m, u] = await Promise.all([
      apiFetch(`/api/materials?search=${encodeURIComponent(search)}`, { token }),
      apiFetch("/api/units?active=true", { token }),
    ]);
    setRows(m.data || []);
    setUnits(u.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token, search]);

  const openCreate = () => {
    setEditing(null);
    setFile(null);
    setForm({
      code: "",
      name: "",
      unitId: units[0]?.id ? String(units[0].id) : "",
      price: "0",
      notes: "",
      conversions: [],
    });
    setOpen(true);
  };

  const openEdit = (r: any) => {
    setEditing(r);
    setFile(null);
    setForm({
      code: r.code,
      name: r.name,
      unitId: String(r.unitId),
      price: String(r.price),
      notes: r.notes || "",
      conversions: (r.conversions || []).map((c: any) => ({
        unitId: String(c.unitId),
        factorToBase: String(c.factorToBase),
        roundToInt: Boolean(c.roundToInt),
      })),
    });
    setOpen(true);
  };

  const addConv = () => {
    const unused = units.find((u) => String(u.id) !== form.unitId && !form.conversions.some((c) => c.unitId === String(u.id)));
    setForm((f) => ({
      ...f,
      conversions: [...f.conversions, { unitId: String(unused?.id ?? ""), factorToBase: "1", roundToInt: false }],
    }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(async () => {
      try {
        const fd = new FormData();
        fd.append(
          "data",
          JSON.stringify({
            code: form.code,
            name: form.name,
            unitId: Number(form.unitId),
            price: Number(form.price),
            notes: form.notes,
            conversions: form.conversions
              .filter((c) => c.unitId && Number(c.factorToBase) > 0 && c.unitId !== form.unitId)
              .map((c) => ({ unitId: Number(c.unitId), factorToBase: Number(c.factorToBase), roundToInt: c.roundToInt })),
          })
        );
        if (file) fd.append("photo", file);
        if (editing) {
          await apiFetch(`/api/materials/${editing.id}`, { method: "PUT", token, body: fd });
          toast.success("Bahan baku & konversi diperbarui");
        } else {
          await apiFetch("/api/materials", { method: "POST", token, body: fd });
          toast.success("Bahan baku ditambahkan");
        }
        setOpen(false);
        load();
      } catch (e: any) {
        toast.error(e.message);
      }
    });
  };

  const remove = async (r: any) => {
    if (!confirm(`Hapus bahan baku '${r.name}'?`)) return;
    try {
      await apiFetch(`/api/materials/${r.id}`, { method: "DELETE", token });
      toast.success("Bahan baku dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const submitLoss = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lossTarget) return;
    await run(async () => {
      try {
        await apiFetch("/api/material-losses", {
          method: "POST",
          token,
          body: JSON.stringify({
            materialId: lossTarget.id,
            plantId: Number(lossForm.plantId),
            qty: Number(lossForm.qty),
            unitId: Number(lossForm.unitId),
            reason: lossForm.reason,
          }),
        });
        toast.success("Bahan baku rusak dicatat & stok disesuaikan");
        setLossOpen(false);
        load();
      } catch (e: any) {
        toast.error(e.message);
      }
    });
  };

  const baseUnitCode = units.find((u) => String(u.id) === form.unitId)?.code || "Satuan Utama";

  return (
    <div>
      <PageHeader
        title="Bahan Baku"
        subtitle="Stok bahan baku terpusat (lintas semua plant), satuan utama, konversi khusus, dan total nilai aset"
        actions={
          can("materials", "create") && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Tambah Bahan Baku
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-4 max-w-sm">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari kode atau nama bahan..." className="pl-9" />
            </div>
          </div>

          {rows.length === 0 ? (
            <EmptyState title="Belum ada bahan baku" desc="Tambahkan bahan baku atau pilih plant yang sesuai." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">Foto</th>
                    <th className="pb-2.5 pr-3 font-medium">Kode</th>
                    <th className="pb-2.5 pr-3 font-medium">Nama Bahan & Konversi</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Stok</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Harga/Satuan</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Total Nilai</th>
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
                          <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center text-[10px] text-muted-foreground">No Img</div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-xs">{r.code}</td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium">{r.name}</p>
                        {r.conversions?.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {r.conversions.map((c: any) => (
                              <Badge key={c.id} variant="info" className="text-[10px] py-0">
                                1 {c.unit?.code} = {formatNum(c.factorToBase, 4)} {r.unit?.code}{c.roundToInt ? " (bulat)" : ""}
                              </Badge>
                            ))}
                          </div>
                        )}
                        {r.notes && <p className="text-xs text-muted-foreground line-clamp-1 mt-0.5">{r.notes}</p>}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-medium whitespace-nowrap">
                        {formatNum(r.stock)} {r.unit?.code}
                      </td>
                      <td className="py-2.5 pr-3 text-right whitespace-nowrap">{formatRp(r.price)}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-primary whitespace-nowrap">{formatRp(r.totalValue)}</td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                        {can("material-losses", "create") && Number(r.stock) > 0 && (
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Catat Bahan Rusak"
                            className="text-amber-600"
                            onClick={() => {
                              setLossTarget(r);
                              setLossForm({
                                plantId: activePlantId !== "all" ? activePlantId : String(plants[0]?.id ?? ""),
                                qty: "",
                                unitId: String(r.unitId),
                                reason: "",
                              });
                              setLossOpen(true);
                            }}
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {can("materials", "update") && (
                          <Button size="icon" variant="ghost" onClick={() => openEdit(r)} title="Edit">
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {can("materials", "delete") && (
                          <Button size="icon" variant="ghost" onClick={() => remove(r)} title="Hapus" className="text-destructive">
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

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit Bahan Baku" : "Tambah Bahan Baku"} size="lg">
        <form onSubmit={save} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Kode Bahan (opsional, auto)</Label>
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Auto: BHN-0001" />
            </div>
            <div>
              <Label>Satuan Utama Stok</Label>
              <Select
                value={form.unitId}
                onChange={(e) => setForm({ ...form, unitId: e.target.value })}
                disabled={Boolean(editing && Number(editing.stock) > 0)}
                required
              >
                {units.map((u) => <option key={u.id} value={u.id}>{u.code} - {u.name}</option>)}
              </Select>
              {editing && Number(editing.stock) > 0 && (
                <p className="text-[11px] text-muted-foreground mt-1">Satuan utama terkunci saat stok &gt; 0, namun konversi alternatif tetap bisa diatur.</p>
              )}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Nama Bahan Baku</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <Label>Harga Estimasi / {baseUnitCode} (Rp)</Label>
              <Input
                type="number"
                min={0}
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                disabled={Boolean(editing && Number(editing.stock) > 0)}
              />
            </div>
          </div>

          {/* Konversi Khusus Per Bahan Baku */}
          <div className="rounded-xl border p-3.5 bg-muted/20 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold">Konversi Khusus Bahan Ini (Opsional)</p>
                <p className="text-[11px] text-muted-foreground">
                  Override konversi global, misal 1 Yard = 0.8 Meter, atau 1 Gram = 10 Pcs (bulatkan).
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={addConv}>
                <Plus className="h-3.5 w-3.5" /> Tambah Konversi
              </Button>
            </div>
            {form.conversions.map((c, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-lg border bg-card p-2.5">
                <div className="sm:col-span-4">
                  <Label>1 Satuan Alternatif</Label>
                  <Select
                    value={c.unitId}
                    onChange={(e) => {
                      const next = [...form.conversions];
                      next[idx].unitId = e.target.value;
                      setForm({ ...form, conversions: next });
                    }}
                    required
                  >
                    <option value="">Pilih...</option>
                    {units.filter((u) => String(u.id) !== form.unitId).map((u) => (
                      <option key={u.id} value={u.id}>{u.code}</option>
                    ))}
                  </Select>
                </div>
                <div className="sm:col-span-4">
                  <Label>= Nilai ke {baseUnitCode}</Label>
                  <Input
                    type="number"
                    step="any"
                    min="0.000001"
                    value={c.factorToBase}
                    onChange={(e) => {
                      const next = [...form.conversions];
                      next[idx].factorToBase = e.target.value;
                      setForm({ ...form, conversions: next });
                    }}
                    required
                  />
                </div>
                <div className="sm:col-span-3 flex items-center h-9">
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={c.roundToInt}
                      onChange={(e) => {
                        const next = [...form.conversions];
                        next[idx].roundToInt = e.target.checked;
                        setForm({ ...form, conversions: next });
                      }}
                    />
                    <span>Bulatkan ({baseUnitCode})</span>
                  </label>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => setForm({ ...form, conversions: form.conversions.filter((_, i) => i !== idx) })}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <div>
            <Label>Foto Bahan (opsional, auto-kompres WebP)</Label>
            <Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </div>
          <div>
            <Label>Keterangan</Label>
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>Batal</Button>
            <Button type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={lossOpen} onClose={() => setLossOpen(false)} title={`Catat Bahan Rusak — ${lossTarget?.name}`}>
        <form onSubmit={submitLoss} className="space-y-4">
          <div>
            <Label>Plant Lokasi Kerusakan</Label>
            <Select value={lossForm.plantId} onChange={(e) => setLossForm({ ...lossForm, plantId: e.target.value })} required>
              {plants.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Qty Rusak</Label>
              <Input type="number" step="any" min="0.0001" value={lossForm.qty} onChange={(e) => setLossForm({ ...lossForm, qty: e.target.value })} required />
            </div>
            <div>
              <Label>Satuan</Label>
              <Select value={lossForm.unitId} onChange={(e) => setLossForm({ ...lossForm, unitId: e.target.value })} required>
                {units.map((u) => <option key={u.id} value={u.id}>{u.code}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <Label>Alasan / Keterangan Kerusakan</Label>
            <Textarea value={lossForm.reason} onChange={(e) => setLossForm({ ...lossForm, reason: e.target.value })} required placeholder="Contoh: Kain robek / cacat warna" />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setLossOpen(false)} disabled={busy}>Batal</Button>
            <Button type="submit" variant="destructive" disabled={busy}>{busy ? "Menyimpan..." : "Catat Kerugian"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
