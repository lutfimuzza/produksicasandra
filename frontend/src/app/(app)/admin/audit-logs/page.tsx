"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Card, CardContent, Input, PageHeader } from "@/components/ui/primitives";
import { formatDateTime } from "@/lib/utils";

export default function AuditLogsPage() {
  const { token } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!token) return;
    apiFetch(`/api/audit-logs?search=${encodeURIComponent(search)}&pageSize=50`, { token })
      .then((r) => setRows(r.data || []))
      .catch((e) => toast.error(e.message));
  }, [token, search]);

  return (
    <div>
      <PageHeader title="Audit Log" subtitle="Jejak otomatis seluruh aksi pembuatan, perubahan, verifikasi, dan penghapusan" />
      <Card>
        <CardContent className="p-4">
          <div className="mb-4 max-w-sm relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari user, ringkasan, atau endpoint..." className="pl-9" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="pb-2.5 pr-3 font-medium">Waktu</th>
                  <th className="pb-2.5 pr-3 font-medium">User</th>
                  <th className="pb-2.5 pr-3 font-medium">Aksi</th>
                  <th className="pb-2.5 pr-3 font-medium">Entitas</th>
                  <th className="pb-2.5 pr-3 font-medium">Ringkasan</th>
                  <th className="pb-2.5 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                    <td className="py-2.5 pr-3 font-medium text-xs">{r.userName || "-"}</td>
                    <td className="py-2.5 pr-3"><Badge variant="outline">{r.action}</Badge></td>
                    <td className="py-2.5 pr-3 font-mono text-xs">{r.entity}{r.entityId ? `#${r.entityId}` : ""}</td>
                    <td className="py-2.5 pr-3 text-xs">{r.summary}</td>
                    <td className="py-2.5 text-right font-mono text-xs">{r.statusCode}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
