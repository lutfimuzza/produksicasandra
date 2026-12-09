"use client";

import { SimpleMasterPage, StatusBadge } from "@/components/simple-master";

export default function CategoriesPage() {
  return (
    <SimpleMasterPage
      title="Kategori Produk"
      subtitle="Master kategori busana (Celana, Vest, Kemeja, Dress, Outer, dll.)"
      endpoint="/api/categories"
      slug="categories"
      fields={[
        { key: "name", label: "Nama Kategori", required: true, placeholder: "Misal: Outer" },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      columns={[
        { key: "name", label: "Nama Kategori", render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "isActive", label: "Status", render: (r) => <StatusBadge active={r.isActive} /> },
      ]}
    />
  );
}
