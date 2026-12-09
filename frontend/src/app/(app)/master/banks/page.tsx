"use client";

import { SimpleMasterPage, StatusBadge } from "@/components/simple-master";

export default function BanksPage() {
  return (
    <SimpleMasterPage
      title="Master Bank"
      subtitle="Daftar bank dan rekening perusahaan untuk transaksi pembayaran"
      endpoint="/api/banks"
      slug="banks"
      fields={[
        { key: "code", label: "Kode / Singkatan Bank", required: true, placeholder: "BCA / MANDIRI / BRI" },
        { key: "name", label: "Nama Bank", required: true, placeholder: "Bank Central Asia" },
        { key: "accountNo", label: "Nomor Rekening", placeholder: "7770123456" },
        { key: "accountName", label: "Atas Nama", placeholder: "PT Casandra Utama" },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      columns={[
        { key: "code", label: "Kode", render: (r) => <span className="font-mono text-xs font-semibold text-primary">{r.code}</span> },
        { key: "name", label: "Nama Bank", render: (r) => <span className="font-medium">{r.name}</span> },
        { key: "accountNo", label: "No. Rekening", render: (r) => <span className="font-mono text-xs">{r.accountNo || "-"}</span> },
        { key: "accountName", label: "Atas Nama" },
        { key: "isActive", label: "Status", render: (r) => <StatusBadge active={r.isActive} /> },
      ]}
    />
  );
}
