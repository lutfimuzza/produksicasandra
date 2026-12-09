"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Card, CardContent, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDateTime, formatNum, formatRp } from "@/lib/utils";

export default function MaterialLossesPage() {
  const { token, activePlantId } = useApp();
  const [rows, setRows] = useState<any[]>([]);

  useEffect(() => {
    if (!token) return;
    apiFetch("/api/material-losses", { token, plantId: activePlantId })
      .then((r) => setRows(r.data || []))
      .catch((e) => toast.error(e.message));
  }, [token, activePlantId]);

  return (
    <div>
      <PageHeader
        title="Bahan Baku Rusak & Loss Produksi"
        subtitle="Catatan bahan baku rusak manual maupun selisih/shortage otomatis dari produksi"
      />
      <Card>
        <CardContent className="p-4">
          {rows.length === 0 ? (
            <EmptyState title="Belum ada catatan kerusakan bahan baku" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">Waktu</th>
                    <th className="pb-2.5 pr-3 font-medium">Plant</th>
                    <th className="pb-2.5 pr-3 font-medium">Bahan Baku</th>
                    <th className="pb-2.5 pr-3 font-medium">Tipe</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Qty</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Nilai Kerugian</th>
                    <th className="pb-2.5 font-medium">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                      <td className="py-2.5 pr-3 text-xs"><Badge variant="outline">{r.plant?.code}</Badge></td>
                      <td className="py-2.5 pr-3 font-medium">{r.material?.name}</td>
                      <td className="py-2.5 pr-3">
                        <Badge variant={r.type === "SHORTAGE_PRODUKSI" ? "warning" : "danger"}>
                          {r.type === "SHORTAGE_PRODUKSI" ? `Shortage (${r.production?.code || ""})` : "Rusak"}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3 text-right">{formatNum(r.qty)} {r.material?.unit?.code}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold text-destructive">{formatRp(r.value)}</td>
                      <td className="py-2.5 text-xs text-muted-foreground">{r.reason}</td>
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
