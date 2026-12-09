"use client";

import { SimpleMasterPage, StatusBadge } from "@/components/simple-master";

export default function ColorsPage() {
  return (
    <SimpleMasterPage
      title="Master Warna"
      subtitle="Daftar warna varian produk beserta swatch hex"
      endpoint="/api/colors"
      slug="colors"
      fields={[
        { key: "name", label: "Nama Warna", required: true, placeholder: "Misal: Hijau Sage" },
        { key: "hex", label: "Kode Warna (#RRGGBB)", type: "color", defaultValue: "#16a34a" },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      columns={[
        {
          key: "name",
          label: "Warna",
          render: (r) => (
            <div className="flex items-center gap-2.5">
              <span className="h-4 w-4 rounded-full border shrink-0" style={{ backgroundColor: r.hex || "#ccc" }} />
              <span className="font-medium">{r.name}</span>
              {r.hex && <span className="font-mono text-xs text-muted-foreground">{r.hex}</span>}
            </div>
          ),
        },
        { key: "isActive", label: "Status", render: (r) => <StatusBadge active={r.isActive} /> },
      ]}
    />
  );
}
