"use client";

import { SimpleMasterPage, StatusBadge } from "@/components/simple-master";
import { Badge } from "@/components/ui/primitives";

export default function SizesPage() {
  return (
    <SimpleMasterPage
      title="Master Ukuran"
      subtitle="Urutan dan daftar ukuran pakaian (XS, S, M, L, XL, XXL, All Size)"
      endpoint="/api/sizes"
      slug="sizes"
      fields={[
        { key: "name", label: "Nama Ukuran", required: true, placeholder: "Misal: XL atau All Size" },
        { key: "sortOrder", label: "Urutan Tampil", type: "number", defaultValue: 1 },
        { key: "noPrefix", label: "Tanpa Prefix/Akhiran (ukuran tidak ikut nama barang, misal All Size)", type: "checkbox", defaultValue: false },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      columns={[
        { key: "sortOrder", label: "Urutan", render: (r) => <span className="font-mono text-xs">{r.sortOrder}</span> },
        { key: "name", label: "Ukuran", render: (r) => <span className="font-medium">{r.name}</span> },
        {
          key: "noPrefix",
          label: "Format Nama",
          render: (r) => (r.noPrefix ? <Badge variant="info">Tanpa Prefix</Badge> : <span className="text-xs text-muted-foreground">Ikut Nama</span>),
        },
        { key: "isActive", label: "Status", render: (r) => <StatusBadge active={r.isActive} /> },
      ]}
    />
  );
}
