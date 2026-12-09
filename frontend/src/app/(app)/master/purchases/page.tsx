"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Eye, Plus, Trash2, XCircle } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { assetUrl, formatDate, formatDateTime, formatNum, formatRp } from "@/lib/utils";
import { getAvailableUnitsForMaterial, previewBaseQty } from "@/lib/units";
import { MaterialSearchPicker, type PickerMaterial } from "@/components/material-picker";

const STATUS_BADGE: Record<string, "warning" | "success" | "danger" | "default"> = {
  MENUNGGU_VERIFIKASI: "warning",
  APPROVED: "success",
  REJECTED: "danger",
  DIBATALKAN: "default",
};

export default function PurchasesPage() {
  const { token, activePlantId, plants, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [globalConvs, setGlobalConvs] = useState<any[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [openCreate, setOpenCreate] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [file, setFile] = useState<File | null>(null);
  const [verifyNote, setVerifyNote] = useState("");

  const [form, setForm] = useState({
    plantId: "",
    date: new Date().toISOString().slice(0, 10),
    supplierId: "",
    paymentMethodId: "",
    bankId: "",
    notes: "",
    items: [] as { materialId: string; qty: string; unitId: string; price: string }[],
  });

  const load = async () => {
    if (!token) return;
    const [p, s, m, u, gc, pm, bk] = await Promise.all([
      apiFetch(`/api/purchases${statusFilter ? `?status=${statusFilter}` : ""}`, { token, plantId: activePlantId }),
      apiFetch("/api/suppliers?active=true", { token }),
      apiFetch("/api/materials?active=true", { token, plantId: activePlantId }),
      apiFetch("/api/units?active=true", { token }),
      apiFetch("/api/unit-conversions", { token }),
      apiFetch("/api/payment-methods?active=true", { token }),
      apiFetch("/api/banks?active=true", { token }),
    ]);
    setRows(p.data || []);
    setSuppliers(s.data || []);
    setMaterials(m.data || []);
    setUnits(u.data || []);
    setGlobalConvs(gc.data || []);
    setPaymentMethods(pm.data || []);
    setBanks(bk.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token, activePlantId, statusFilter]);

  const openModal = () => {
    const pid = activePlantId !== "all" ? activePlantId : String(plants[0]?.id ?? "");
    const firstPm = paymentMethods[0];
    setFile(null);
    setForm({
      plantId: pid,
      date: new Date().toISOString().slice(0, 10),
      supplierId: String(suppliers[0]?.id ?? ""),
      paymentMethodId: String(firstPm?.id ?? ""),
      bankId: firstPm?.type === "BANK" ? String(banks[0]?.id ?? "") : "",
      notes: "",
      items: [],
    });
    setOpenCreate(true);
  };

  const addMaterialItem = (m: PickerMaterial) => {
    setForm((f) => ({
      ...f,
      items: [...f.items, { materialId: String(m.id), qty: "1", unitId: String(m.unitId), price: String(m.price ?? 0) }],
    }));
  };

  const openDetail = async (id: number) => {
    try {
      const r = await apiFetch(`/api/purchases/${id}`, { token });
      setDetail(r.data);
      setVerifyNote("");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const createPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.items.length === 0) {
      toast.error("Cari dan tambahkan minimal 1 bahan baku terlebih dahulu");
      return;
    }
    try {
      const fd = new FormData();
      fd.append(
        "data",
        JSON.stringify({
          plantId: Number(form.plantId),
          date: form.date,
          supplierId: Number(form.supplierId),
          paymentMethodId: form.paymentMethodId ? Number(form.paymentMethodId) : undefined,
          bankId: form.bankId ? Number(form.bankId) : undefined,
          notes: form.notes,
          items: form.items.map((it) => ({ materialId: Number(it.materialId), qty: Number(it.qty), unitId: Number(it.unitId), price: Number(it.price) })),
        })
      );
      if (file) fd.append("photo", file);
      await apiFetch("/api/purchases", { method: "POST", token, plantId: form.plantId, body: fd });
      toast.success("Pembelian dibuat (Menunggu Verifikasi)");
      setOpenCreate(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const approve = async (id: number) => {
    try {
      const r = await apiFetch(`/api/purchases/${id}/approve`, { method: "POST", token, body: JSON.stringify({ note: verifyNote }) });
      toast.success("Pembelian di-Approve & stok bahan baku bertambah");
      setDetail(r.data);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const reject = async (id: number) => {
    if (!verifyNote.trim()) {
      toast.error("Isi catatan alasan penolakan terlebih dahulu");
      return;
    }
    try {
      const r = await apiFetch(`/api/purchases/${id}/reject`, { method: "POST", token, body: JSON.stringify({ note: verifyNote }) });
      toast.success("Pembelian ditolak");
      setDetail(r.data);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const plantMaterials = materials.filter((m) => !form.plantId || String(m.plantId) === form.plantId);
  const grandTotal = form.items.reduce((acc, it) => acc + Number(it.qty || 0) * Number(it.price || 0), 0);

  return (
    <div>
      <PageHeader
        title="Pembelian Bahan Baku"
        subtitle="Stok bahan baku hanya bertambah setelah pembelian diverifikasi (Approved)"
        actions={
          can("purchases", "create") && (
            <Button onClick={openModal}>
              <Plus className="h-4 w-4" /> Buat Pembelian
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-full sm:w-56">
              <option value="">Semua Status</option>
              <option value="MENUNGGU_VERIFIKASI">Menunggu Verifikasi</option>
              <option value="APPROVED">Approved</option>
              <option value="REJECTED">Rejected</option>
              <option value="DIBATALKAN">Dibatalkan</option>
            </Select>
          </div>

          {rows.length === 0 ? (
            <EmptyState title="Belum ada transaksi pembelian" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">Tanggal</th>
                    <th className="pb-2.5 pr-3 font-medium">No Transaksi</th>
                    <th className="pb-2.5 pr-3 font-medium">Plant</th>
                    <th className="pb-2.5 pr-3 font-medium">Supplier</th>
                    <th className="pb-2.5 pr-3 font-medium">Pembayaran</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Total</th>
                    <th className="pb-2.5 pr-3 font-medium">Status</th>
                    <th className="pb-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/40">
                      <td className="py-2.5 pr-3 text-xs whitespace-nowrap">{formatDate(r.date)}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs font-semibold">{r.trxNo}</td>
                      <td className="py-2.5 pr-3"><Badge variant="outline">{r.plant?.code}</Badge></td>
                      <td className="py-2.5 pr-3 font-medium">{r.supplier?.name}</td>
                      <td className="py-2.5 pr-3 text-xs text-muted-foreground">{r.paymentMethod}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold whitespace-nowrap">{formatRp(r.total)}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={STATUS_BADGE[r.status] || "default"}>{r.status.replace("_", " ")}</Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        <Button size="sm" variant="outline" onClick={() => openDetail(r.id)}>
                          <Eye className="h-3.5 w-3.5" /> Detail
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Purchase Modal */}
      <Modal open={openCreate} onClose={() => setOpenCreate(false)} title="Buat Pembelian Bahan Baku" size="lg">
        <form onSubmit={createPurchase} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <Label>Plant</Label>
              <Select value={form.plantId} onChange={(e) => setForm({ ...form, plantId: e.target.value })} required>
                {plants.map((p) => <option key={p.id} value={p.id}>{p.code} — {p.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Tanggal</Label>
              <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </div>
            <div>
              <Label>Supplier</Label>
              <Select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} required>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Metode Pembayaran</Label>
              <Select
                value={form.paymentMethodId}
                onChange={(e) => {
                  const pm = paymentMethods.find((x) => String(x.id) === e.target.value);
                  setForm({
                    ...form,
                    paymentMethodId: e.target.value,
                    bankId: pm?.type === "BANK" ? String(form.bankId || banks[0]?.id || "") : "",
                  });
                }}
                required
              >
                <option value="">Pilih metode pembayaran...</option>
                {paymentMethods.map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    {pm.name} ({pm.type === "BANK" ? "Bank" : "Non-Bank"})
                  </option>
                ))}
              </Select>
            </div>
            {paymentMethods.find((pm) => String(pm.id) === form.paymentMethodId)?.type === "BANK" && (
              <div className="sm:col-span-2">
                <Label>Pilih Bank</Label>
                <Select value={form.bankId} onChange={(e) => setForm({ ...form, bankId: e.target.value })} required>
                  <option value="">Pilih rekening bank...</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.code} — {b.name}{b.accountNo ? ` (${b.accountNo})` : ""}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <div>
              <Label>Cari & Tambah Bahan Baku (Kode atau Nama Bahan)</Label>
              <MaterialSearchPicker materials={plantMaterials} onSelect={addMaterialItem} />
            </div>

            {form.items.length === 0 ? (
              <div className="rounded-xl border border-dashed p-5 text-center text-xs text-muted-foreground bg-muted/15">
                Belum ada item dipilih. Ketik kode atau nama bahan pada kolom pencarian di atas.
              </div>
            ) : (
              form.items.map((it, idx) => {
                const mat = plantMaterials.find((x) => String(x.id) === it.materialId);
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
                        title="Hapus item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-3">
                        <Label>Qty Beli</Label>
                        <Input type="number" step="any" min="0.001" value={it.qty} onChange={(e) => {
                          const next = [...form.items]; next[idx].qty = e.target.value; setForm({ ...form, items: next });
                        }} required />
                      </div>
                      <div className="sm:col-span-6">
                        <Label>Satuan (Konversi Tersedia)</Label>
                        <Select value={it.unitId} onChange={(e) => {
                          const next = [...form.items]; next[idx].unitId = e.target.value; setForm({ ...form, items: next });
                        }} required>
                          {availUnits.map((u) => <option key={u.unitId} value={u.unitId}>{u.label}</option>)}
                        </Select>
                      </div>
                      <div className="sm:col-span-3">
                        <Label>Harga / Satuan Beli</Label>
                        <Input type="number" min="0" value={it.price} onChange={(e) => {
                          const next = [...form.items]; next[idx].price = e.target.value; setForm({ ...form, items: next });
                        }} required />
                      </div>
                    </div>
                    {mat && (
                      <div className="text-[11px] text-muted-foreground flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/40">
                        <span>
                          Konversi ke stok utama: <strong className="text-foreground">{formatNum(baseQty, 4)} {mat.unit?.code}</strong>
                          {selectedOpt?.roundToInt && " (dibulatkan)"}
                        </span>
                        <span>Subtotal: <strong className="text-foreground">{formatRp(Number(it.qty || 0) * Number(it.price || 0))}</strong></span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between rounded-xl bg-muted/50 px-4 py-3 border">
            <span className="text-xs font-medium text-muted-foreground">Estimasi Total Pembelian</span>
            <span className="text-base font-semibold text-primary">{formatRp(grandTotal)}</span>
          </div>

          <div>
            <Label>Foto Bukti Pembelian / Nota</Label>
            <Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </div>
          <div>
            <Label>Catatan</Label>
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </div>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>Batal</Button>
            <Button type="submit">Simpan (Menunggu Verifikasi)</Button>
          </div>
        </form>
      </Modal>

      {/* Detail & Verify Modal */}
      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={`Detail Pembelian ${detail?.trxNo || ""}`} size="lg">
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs rounded-xl border p-3.5 bg-muted/20">
              <div><span className="text-muted-foreground block">Tanggal</span><span className="font-medium">{formatDate(detail.date)}</span></div>
              <div><span className="text-muted-foreground block">Supplier</span><span className="font-medium">{detail.supplier?.name}</span></div>
              <div><span className="text-muted-foreground block">Plant</span><span className="font-medium">{detail.plant?.name}</span></div>
              <div><span className="text-muted-foreground block">Dibuat Oleh</span><span className="font-medium">{detail.createdByName} ({formatDateTime(detail.createdAt)})</span></div>
              <div><span className="text-muted-foreground block">Diverifikasi Oleh</span><span className="font-medium">{detail.verifiedByName ? `${detail.verifiedByName} (${formatDateTime(detail.verifiedAt)})` : "Belum diverifikasi"}</span></div>
              <div><span className="text-muted-foreground block">Status</span><Badge variant={STATUS_BADGE[detail.status] || "default"}>{detail.status.replace("_", " ")}</Badge></div>
            </div>

            {detail.photo && (
              <div>
                <Label>Bukti Nota / Foto Pembelian</Label>
                <img src={assetUrl(detail.photo)} alt="Bukti pembelian" className="max-h-56 rounded-lg border object-contain" />
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2">Bahan Baku</th>
                    <th className="pb-2 text-right">Qty Beli</th>
                    <th className="pb-2 text-right">Konversi Utama</th>
                    <th className="pb-2 text-right">Harga</th>
                    <th className="pb-2 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {detail.items?.map((it: any) => (
                    <tr key={it.id}>
                      <td className="py-2 font-medium">{it.material?.name}</td>
                      <td className="py-2 text-right">{formatNum(it.qty)} {it.unit?.code}</td>
                      <td className="py-2 text-right text-xs text-muted-foreground">{formatNum(it.qtyBase, 4)} {it.material?.unit?.code}</td>
                      <td className="py-2 text-right">{formatRp(it.price)}</td>
                      <td className="py-2 text-right font-medium">{formatRp(it.subtotal)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t font-semibold">
                    <td colSpan={4} className="pt-2.5 text-right">Total</td>
                    <td className="pt-2.5 text-right text-primary">{formatRp(detail.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {detail.verifyNote && (
              <p className="text-xs rounded-lg bg-muted p-2.5"><span className="font-medium">Catatan Verifikasi:</span> {detail.verifyNote}</p>
            )}

            {detail.status === "MENUNGGU_VERIFIKASI" && can("purchases", "approve") && (
              <div className="border-t pt-4 space-y-3">
                <div>
                  <Label>Catatan Verifikasi (wajib jika menolak)</Label>
                  <Input value={verifyNote} onChange={(e) => setVerifyNote(e.target.value)} placeholder="Catatan pemeriksaan nota / barang..." />
                </div>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="destructive" onClick={() => reject(detail.id)}>
                    <XCircle className="h-4 w-4" /> Tolak
                  </Button>
                  <Button onClick={() => approve(detail.id)}>
                    <CheckCircle2 className="h-4 w-4" /> Approve & Tambah Stok
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
