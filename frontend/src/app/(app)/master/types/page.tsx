"use client";

import { SimpleMasterPage, StatusBadge } from "@/components/simple-master";

export default function TypesPage() {
  return (
    <SimpleMasterPage
      title="Jenis Segmen Produk"
      subtitle="Segmen target produk (Wanita, Pria, Anak-anak, Unisex)"
      endpoint="/api/types"
      slug="types"
      fields={[
        { key: "name", label: "Nama Jenis", required: true, placeholder: "Misal: Wanita" },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      columns={[
        { key: "name", label: "Jenis", render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "isActive", label: "Status", render: (r) => <StatusBadge active={r.isActive} /> },
      ]}
    />
  );
}
