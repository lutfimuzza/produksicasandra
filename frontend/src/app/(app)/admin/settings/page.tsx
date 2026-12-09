"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Button, Card, CardContent, Input, Label, PageHeader } from "@/components/ui/primitives";
import { assetUrl } from "@/lib/utils";

export default function SettingsPage() {
  const { token, can, refreshSettings } = useApp();
  const [appName, setAppName] = useState("Produksi Casandra");
  const [logo, setLogo] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    apiFetch("/api/settings/public")
      .then((r) => {
        setAppName(r.data?.appName || "Produksi Casandra");
        setLogo(r.data?.logo || null);
      })
      .catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append("data", JSON.stringify({ appName }));
      if (file) fd.append("logo", file);
      const r = await apiFetch("/api/settings", { method: "PUT", token, body: fd });
      if (r.data?.logo) setLogo(r.data.logo);
      await refreshSettings();
      toast.success("Pengaturan aplikasi disimpan");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div>
      <PageHeader title="Pengaturan Aplikasi" subtitle="Kelola nama brand dan logo aplikasi Produksi Casandra" />
      <Card className="max-w-lg">
        <CardContent className="p-5">
          <form onSubmit={save} className="space-y-4">
            <div>
              <Label>Nama Aplikasi</Label>
              <Input value={appName} onChange={(e) => setAppName(e.target.value)} required />
            </div>
            <div>
              <Label>Logo Aplikasi</Label>
              {logo && <img src={assetUrl(logo)} alt="Logo" className="h-16 w-16 rounded-lg object-contain border mb-2 p-1" />}
              <Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </div>
            {can("settings", "update") && <Button type="submit">Simpan Pengaturan</Button>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
