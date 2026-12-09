"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Boxes, Factory, Layers, PackageCheck, Plus, ShoppingCart, Wallet } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, PageHeader } from "@/components/ui/primitives";
import { formatDateTime, formatNum, formatRp } from "@/lib/utils";

export default function DashboardPage() {
  const { token, activePlantId, plants, can } = useApp();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (!token) return;
    apiFetch("/api/dashboard", { token, plantId: activePlantId })
      .then((r) => setData(r.data))
      .catch(() => {});
  }, [token, activePlantId]);

  const activePlantLabel =
    activePlantId === "all"
      ? `Semua Plant (${plants.length})`
      : plants.find((p) => String(p.id) === activePlantId)?.name || "Plant Aktif";

  const stats = [
    { label: "Aset Bahan Baku", value: formatRp(data?.materialAsset), sub: "Nilai stok aktif tersedia", icon: Layers, href: "/master/materials", tone: "text-emerald-600 bg-emerald-500/12 dark:text-emerald-400" },
    { label: "Menunggu Verifikasi", value: `${data?.pendingPurchases ?? 0} Transaksi`, sub: "Pembelian perlu approval", icon: ShoppingCart, href: "/master/purchases", tone: "text-amber-600 bg-amber-500/12 dark:text-amber-400" },
    { label: "Barang Produksi Plant", value: `${formatNum(data?.plantStockQty)} Pcs`, sub: "Siap setor ke keseluruhan", icon: PackageCheck, href: "/stocks/plant", tone: "text-sky-600 bg-sky-500/12 dark:text-sky-400" },
    { label: "Barang Keseluruhan", value: `${formatNum(data?.overallStockQty)} Pcs`, sub: "Rekap stok lintas konveksi", icon: Boxes, href: "/stocks/overall", tone: "text-teal-600 bg-teal-500/12 dark:text-teal-400" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard Produksi"
        subtitle={`Ringkasan operasional real-time — ${activePlantLabel}`}
        actions={
          <>
            {can("purchases", "create") && (
              <Link href="/master/purchases">
                <Button variant="outline" size="sm">
                  <Plus className="h-3.5 w-3.5" /> Pembelian
                </Button>
              </Link>
            )}
            {can("productions", "create") && (
              <Link href="/productions">
                <Button size="sm">
                  <Factory className="h-3.5 w-3.5" /> Work Order
                </Button>
              </Link>
            )}
            {can("finance", "view") && (
              <Link href="/finance">
                <Button variant="secondary" size="sm">
                  <Wallet className="h-3.5 w-3.5" /> Keuangan
                </Button>
              </Link>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="group">
            <Card className="hover:border-primary/40 hover:shadow-md transition-all h-full">
              <CardContent className="p-5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">{s.label}</p>
                  <p className="text-xl font-semibold mt-1.5 tracking-tight tabular-nums group-hover:text-primary transition-colors">
                    {s.value}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1">{s.sub}</p>
                </div>
                <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${s.tone}`}>
                  <s.icon className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Produksi Berjalan & Antrian</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">Progres work order aktif pada plant terpilih</p>
            </div>
            <Link href="/productions" className="text-xs font-medium text-primary inline-flex items-center gap-1 hover:underline">
              Lihat Semua <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {!data?.activeProductions?.length ? (
              <p className="text-sm text-muted-foreground py-8 text-center">Tidak ada work order aktif.</p>
            ) : (
              data.activeProductions.map((p: any) => {
                const pct = p.qty > 0 ? Math.round((p.qtyProduced / p.qty) * 100) : 0;
                return (
                  <div key={p.id} className="rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-muted/30 transition-colors">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-primary">{p.code}</span>
                        <Badge variant={p.status === "SELESAI_SEBAGIAN" ? "info" : p.status === "DIKERJAKAN" ? "warning" : "default"}>
                          {p.status.replace("_", " ")}
                        </Badge>
                        <Badge variant="outline">{p.plant?.code}</Badge>
                      </div>
                      <p className="text-sm font-medium mt-1.5 truncate">{p.recipe?.name}</p>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <p className="text-xs font-semibold tabular-nums">
                        {p.qtyProduced} / {p.qty} pcs <span className="text-muted-foreground font-normal">({pct}%)</span>
                      </p>
                      <div className="w-full sm:w-36 h-2 rounded-full bg-muted mt-1.5 overflow-hidden">
                        <div className="h-full bg-primary transition-all rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Aktivitas Terbaru</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">Jejak audit perubahan sistem</p>
            </div>
            <Link href="/admin/audit-logs" className="text-xs font-medium text-primary inline-flex items-center gap-1 hover:underline">
              Audit Log <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {!data?.recentAudits?.length ? (
              <p className="text-sm text-muted-foreground py-8 text-center">Belum ada aktivitas tercatat.</p>
            ) : (
              data.recentAudits.map((a: any) => (
                <div key={a.id} className="relative pl-4 border-l border-border/80 pb-3 last:pb-0 text-xs">
                  <span className="absolute -left-[4.5px] top-1 h-2 w-2 rounded-full bg-primary" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{a.userName || "Sistem"}</span>
                    <span className="text-[11px] text-muted-foreground">{formatDateTime(a.createdAt)}</span>
                  </div>
                  <p className="text-muted-foreground mt-0.5 line-clamp-2">{a.summary}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
