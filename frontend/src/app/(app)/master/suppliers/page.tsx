"use client";

import { SimpleMasterPage, StatusBadge } from "@/components/simple-master";

export default function SuppliersPage() {
  return (
    <SimpleMasterPage
      title="Master Supplier"
      subtitle="Data pemasok bahan baku kain dan aksesoris"
      endpoint="/api/suppliers"
      slug="suppliers"
      fields={[
        { key: "code", label: "Kode Supplier", required: true, placeholder: "SUP-003" },
        { key: "name", label: "Nama Supplier", required: true, placeholder: "CV Tekstil..." },
        { key: "phone", label: "Kontak / Telepon" },
        { key: "email", label: "Email" },
        { key: "address", label: "Alamat", type: "textarea" },
        { key: "notes", label: "Catatan", type: "textarea" },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      columns={[
        { key: "code", label: "Kode", render: (r) => <span className="font-mono text-xs font-medium">{r.code}</span> },
        { key: "name", label: "Nama Supplier", render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "phone", label: "Kontak" },
        { key: "address", label: "Alamat" },
        { key: "isActive", label: "Status", render: (r) => <StatusBadge active={r.isActive} /> },
      ]}
    />
  );
}
