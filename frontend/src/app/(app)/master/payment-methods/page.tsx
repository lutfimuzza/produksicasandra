"use client";

import { SimpleMasterPage, StatusBadge } from "@/components/simple-master";
import { Badge } from "@/components/ui/primitives";

export default function PaymentMethodsPage() {
  return (
    <SimpleMasterPage
      title="Metode Pembayaran"
      subtitle="Master metode pembayaran (kategori Bank atau Non-Bank)"
      endpoint="/api/payment-methods"
      slug="payment-methods"
      fields={[
        { key: "name", label: "Nama Metode Pembayaran", required: true, placeholder: "Contoh: Transfer Bank / Tunai / QRIS" },
        {
          key: "type",
          label: "Jenis Metode",
          type: "select",
          required: true,
          defaultValue: "BANK",
          options: [
            { value: "BANK", label: "Bank (Memilih rekening bank)" },
            { value: "NON_BANK", label: "Non-Bank (Tunai / QRIS / E-Wallet)" },
          ],
        },
        { key: "isActive", label: "Status Aktif", type: "checkbox", defaultValue: true },
      ]}
      columns={[
        { key: "name", label: "Nama Metode", render: (r) => <span className="font-medium">{r.name}</span> },
        {
          key: "type",
          label: "Kategori",
          render: (r) => (
            <Badge variant={r.type === "BANK" ? "info" : "outline"}>
              {r.type === "BANK" ? "Bank" : "Non-Bank"}
            </Badge>
          ),
        },
        { key: "isActive", label: "Status", render: (r) => <StatusBadge active={r.isActive} /> },
      ]}
    />
  );
}
