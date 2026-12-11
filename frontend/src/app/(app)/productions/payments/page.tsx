"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Eye, Plus, Search, Trash2, Wallet } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, Label, Modal, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { assetUrl, formatDate, formatNum, formatRp } from "@/lib/utils";
import { useSubmitLock } from "@/lib/use-submit-lock";

const PAY_BADGE: Record<string, "success" | "info" | "warning"> = {
  LUNAS: "success",
  SEBAGIAN: "info",
  BELUM_BAYAR: "warning",
};

const PAY_LABEL: Record<string, string> = {
  LUNAS: "Lunas",
  SEBAGIAN: "Cicilan / Sebagian",
  BELUM_BAYAR: "Belum Bayar",
};

export default function ProductionPaymentsPage() {
  const { token, activePlantId, can } = useApp();
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<any[]>([]);
  const [banks, setBanks] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [payTarget, setPayTarget] = useState<any>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const { busy, run } = useSubmitLock();

  const [form, setForm] = useState({
    productionId: "",
    date: new Date().toISOString().slice(0, 10),
    amount: "",
    paymentMethodId: "",
    bankId: "",
    notes: "",
  });

  const load = async () => {
    if (!token) return;
    const [pp, pm, bk] = await Promise.all([
      apiFetch(`/api/production-payments?search=${encodeURIComponent(search)}`, { token, plantId: activePlantId }),
      apiFetch("/api/payment-methods?active=true", { token }),
      apiFetch("/api/banks?active=true", { token }),
    ]);
    setWorkOrders(pp.data?.workOrders || []);
    setPayments(pp.data?.payments || []);
    setPaymentMethods(pm.data || []);
    setBanks(bk.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token, activePlantId, search]);

  const openPayModal = (wo: any) => {
    const firstPm = paymentMethods[0];
    setPayTarget(wo);
    setFile(null);
    setForm({
      productionId: String(wo.id),
      date: new Date().toISOString().slice(0, 10),
      amount: Number(wo.remaining) > 0 ? String(wo.remaining) : "",
      paymentMethodId: String(firstPm?.id ?? ""),
      bankId: firstPm?.type === "BANK" ? String(banks[0]?.id ?? "") : "",
      notes: "",
    });
  };

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(async () => {
      try {
        const fd = new FormData();
        fd.append(
          "data",
          JSON.stringify({
            productionId: Number(form.productionId),
            date: form.date,
            amount: Number(form.amount),
            paymentMethodId: form.paymentMethodId ? Number(form.paymentMethodId) : undefined,
            bankId: form.bankId ? Number(form.bankId) : undefined,
            notes: form.notes,
          })
        );
        if (file) fd.append("proof", file);
        await apiFetch("/api/production-payments", { method: "POST", token, body: fd });
        toast.success("Pembayaran ongkos jahit berhasil dicatat");
        setPayTarget(null);
        load();
      } catch (e: any) {
        toast.error(e.message);
      }
    });
  };

  const removePayment = async (id: number, code: string) => {
    if (!confirm(`Hapus catatan pembayaran '${code}'?`)) return;
    try {
      await apiFetch(`/api/production-payments/${id}`, { method: "DELETE", token });
      toast.success("Pembayaran dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const totalTagihan = workOrders.reduce((a, w) => a + Number(w.totalFee || 0), 0);
  const totalTerbayar = workOrders.reduce((a, w) => a + Number(w.totalPaid || 0), 0);
  const totalSisa = workOrders.reduce((a, w) => a + Number(w.remaining || 0), 0);
  const canCreate = can("production-payments", "create") || can("productions", "create") || can("productions", "update");
  const canDelete = can("production-payments", "delete") || can("productions", "delete");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pembayaran Ongkos Jahit Konveksi"
        subtitle="Catat pembayaran bertahap (DP/cicilan/pelunasan) ongkos jahit ke konveksi beserta bukti transfer"
      />

      <div className="grid sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Tagihan Ongkos Jahit</p>
            <p className="text-xl font-semibold mt-1">{formatRp(totalTagihan)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Sudah Dibayarkan</p>
            <p className="text-xl font-semibold mt-1 text-emerald-600">{formatRp(totalTerbayar)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Sisa Belum Lunas</p>
            <p className="text-xl font-semibold mt-1 text-amber-600">{formatRp(totalSisa)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Tagihan Per Work Order */}
      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div>
            <CardTitle>Tagihan Ongkos Jahit Per Work Order</CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">Klik Bayar untuk mencatat transfer DP, cicilan, atau pelunasan</p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari kode WO atau produk..." className="pl-9" />
          </div>
        </CardHeader>
        <CardContent>
          {workOrders.length === 0 ? (
            <EmptyState title="Belum ada Work Order produksi" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">Kode WO</th>
                    <th className="pb-2.5 pr-3 font-medium">Konveksi</th>
                    <th className="pb-2.5 pr-3 font-medium">Produk</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Qty</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Ongkos/Unit</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Total Tagihan</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Terbayar</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Sisa</th>
                    <th className="pb-2.5 pr-3 font-medium">Status</th>
                    <th className="pb-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {workOrders.map((w) => (
                    <tr key={w.id} className="hover:bg-muted/40">
                      <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-primary">{w.code}</td>
                      <td className="py-2.5 pr-3"><Badge variant="outline">{w.plant?.code}</Badge></td>
                      <td className="py-2.5 pr-3 font-medium">{w.recipe?.name}</td>
                      <td className="py-2.5 pr-3 text-right text-xs">{formatNum(w.qtyProduced)} / {formatNum(w.qty)}</td>
                      <td className="py-2.5 pr-3 text-right">{formatRp(w.laborCostPerUnit)}</td>
                      <td className="py-2.5 pr-3 text-right font-medium">{formatRp(w.totalFee)}</td>
                      <td className="py-2.5 pr-3 text-right text-emerald-600 font-medium">{formatRp(w.totalPaid)}</td>
                      <td className="py-2.5 pr-3 text-right text-amber-600 font-semibold">{formatRp(w.remaining)}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={PAY_BADGE[w.paymentStatus] || "warning"}>{PAY_LABEL[w.paymentStatus] || w.paymentStatus}</Badge>
                      </td>
                      <td className="py-2.5 text-right">
                        {canCreate && (
                          <Button size="sm" variant={Number(w.remaining) > 0 ? "default" : "outline"} onClick={() => openPayModal(w)}>
                            <Plus className="h-3.5 w-3.5" /> Bayar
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

      {/* Riwayat Pembayaran */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" /> Riwayat Pembayaran & Bukti Transfer
          </CardTitle>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <EmptyState title="Belum ada riwayat pembayaran ongkos jahit" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">Tanggal</th>
                    <th className="pb-2.5 pr-3 font-medium">No Pembayaran</th>
                    <th className="pb-2.5 pr-3 font-medium">WO / Produk</th>
                    <th className="pb-2.5 pr-3 font-medium">Konveksi</th>
                    <th className="pb-2.5 pr-3 font-medium">Metode</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Nominal</th>
                    <th className="pb-2.5 pr-3 font-medium">Bukti Transfer</th>
                    <th className="pb-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {payments.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/40">
                      <td className="py-2.5 pr-3 text-xs whitespace-nowrap">{formatDate(p.date)}</td>
                      <td className="py-2.5 pr-3 font-mono text-xs font-semibold">{p.code}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-mono text-xs text-primary">{p.production?.code}</div>
                        <div className="text-xs text-muted-foreground">{p.production?.recipe?.name}</div>
                      </td>
                      <td className="py-2.5 pr-3"><Badge variant="outline">{p.plant?.code}</Badge></td>
                      <td className="py-2.5 pr-3 text-xs">{p.paymentMethod}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-primary whitespace-nowrap">{formatRp(p.amount)}</td>
                      <td className="py-2.5 pr-3">
                        {p.proof ? (
                          <button
                            type="button"
                            onClick={() => setPreviewImg(assetUrl(p.proof))}
                            className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" /> Lihat Bukti
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        {canDelete && (
                          <Button size="icon" variant="ghost" className="text-destructive" onClick={() => removePayment(p.id, p.code)} title="Hapus">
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

      {/* Modal Input Pembayaran */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Catat Pembayaran — ${payTarget?.code || ""}`}
        description={`${payTarget?.plant?.name || ""} • ${payTarget?.recipe?.name || ""}`}
      >
        {payTarget && (
          <form onSubmit={submitPayment} className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="rounded-xl border bg-muted/30 p-2.5">
                <p className="text-muted-foreground">Total Tagihan</p>
                <p className="font-semibold text-sm mt-0.5">{formatRp(payTarget.totalFee)}</p>
              </div>
              <div className="rounded-xl border bg-emerald-500/10 border-emerald-500/25 p-2.5">
                <p className="text-emerald-700 dark:text-emerald-300">Sudah Dibayar</p>
                <p className="font-semibold text-sm mt-0.5 text-emerald-700 dark:text-emerald-300">{formatRp(payTarget.totalPaid)}</p>
              </div>
              <div className="rounded-xl border bg-amber-500/10 border-amber-500/25 p-2.5">
                <p className="text-amber-700 dark:text-amber-300">Sisa Tagihan</p>
                <p className="font-semibold text-sm mt-0.5 text-amber-700 dark:text-amber-300">{formatRp(payTarget.remaining)}</p>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label>Tanggal Pembayaran</Label>
                <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
              </div>
              <div>
                <Label>Nominal Dibayar (Rp)</Label>
                <Input
                  type="number"
                  min={1}
                  step="any"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  placeholder="Misal: 150000"
                  required
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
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
                  <option value="">Pilih metode...</option>
                  {paymentMethods.map((pm) => (
                    <option key={pm.id} value={pm.id}>{pm.name}</option>
                  ))}
                </Select>
              </div>
              {paymentMethods.find((pm) => String(pm.id) === form.paymentMethodId)?.type === "BANK" && (
                <div>
                  <Label>Bank</Label>
                  <Select value={form.bankId} onChange={(e) => setForm({ ...form, bankId: e.target.value })} required>
                    <option value="">Pilih bank...</option>
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                    ))}
                  </Select>
                </div>
              )}
            </div>

            <div>
              <Label>Bukti Transfer / Nota Pembayaran</Label>
              <Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </div>

            <div>
              <Label>Catatan (misal: DP 50%, Cicilan 1, Pelunasan)</Label>
              <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="DP tahap 1 ongkos jahit..." />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPayTarget(null)} disabled={busy}>Batal</Button>
              <Button type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan Pembayaran"}</Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Preview Bukti Transfer */}
      <Modal open={Boolean(previewImg)} onClose={() => setPreviewImg(null)} title="Bukti Transfer Pembayaran" size="lg">
        {previewImg && (
          <img src={previewImg} alt="Bukti transfer" className="w-full max-h-[70vh] object-contain rounded-lg border" />
        )}
      </Modal>
    </div>
  );
}
