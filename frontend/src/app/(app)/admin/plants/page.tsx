"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, Input, Label, Modal, PageHeader, Textarea } from "@/components/ui/primitives";
import { assetUrl } from "@/lib/utils";

export default function PlantsPage() {
  const { token, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({ code: "", name: "", city: "", address: "", contact: "", picName: "", isActive: true });

  const load = async () => {
    if (!token) return;
    const r = await apiFetch("/api/plants", { token });
    setRows(r.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token]);

  const openCreate = () => {
    setEditing(null);
    setFile(null);
    setForm({ code: "", name: "", city: "", address: "", contact: "", picName: "", isActive: true });
    setOpen(true);
  };

  const openEdit = (p: any) => {
    setEditing(p);
    setFile(null);
    setForm({ code: p.code, name: p.name, city: p.city || "", address: p.address || "", contact: p.contact || "", picName: p.picName || "", isActive: p.isActive });
    setOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append("data", JSON.stringify(form));
      if (file) fd.append("photo", file);
      if (editing) {
        await apiFetch(`/api/plants/${editing.id}`, { method: "PUT", token, body: fd });
        toast.success("Plant diperbarui");
      } else {
        await apiFetch("/api/plants", { method: "POST", token, body: fd });
        toast.success("Plant ditambahkan");
      }
      setOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const remove = async (p: any) => {
    if (!confirm(`Hapus plant '${p.name}'?`)) return;
    try {
      await apiFetch(`/api/plants/${p.id}`, { method: "DELETE", token });
      toast.success("Plant dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Manajemen Plant / Konveksi"
        subtitle="Kelola cabang konveksi, alamat, penanggung jawab, dan aset foto plant"
        actions={
          can("plants", "create") && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Tambah Plant
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="pb-2.5 pr-3 font-medium">Aset</th>
                  <th className="pb-2.5 pr-3 font-medium">Kode</th>
                  <th className="pb-2.5 pr-3 font-medium">Nama Konveksi</th>
                  <th className="pb-2.5 pr-3 font-medium">Kota & Alamat</th>
                  <th className="pb-2.5 pr-3 font-medium">PIC / Kontak</th>
                  <th className="pb-2.5 pr-3 font-medium">Status</th>
                  <th className="pb-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3">
                      {p.photo ? <img src={assetUrl(p.photo)} alt={p.name} className="h-9 w-9 rounded-lg object-cover border" /> : <div className="h-9 w-9 rounded-lg bg-muted" />}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-primary">{p.code}</td>
                    <td className="py-2.5 pr-3 font-medium">{p.name}</td>
                    <td className="py-2.5 pr-3 text-xs">
                      <div className="font-medium">{p.city || "-"}</div>
                      <div className="text-muted-foreground line-clamp-1">{p.address}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-xs">
                      <div>{p.picName || "-"}</div>
                      <div className="text-muted-foreground">{p.contact}</div>
                    </td>
                    <td className="py-2.5 pr-3"><Badge variant={p.isActive ? "success" : "default"}>{p.isActive ? "Aktif" : "Nonaktif"}</Badge></td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                      {can("plants", "update") && <Button size="icon" variant="ghost" onClick={() => openEdit(p)}><Pencil className="h-3.5 w-3.5" /></Button>}
                      {can("plants", "delete") && <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove(p)}><Trash2 className="h-3.5 w-3.5" /></Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit Plant" : "Tambah Plant"}>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Kode Plant</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="PLT-03" required /></div>
            <div><Label>Kota</Label><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Bandung" /></div>
          </div>
          <div><Label>Nama Konveksi / Plant</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Penanggung Jawab (PIC)</Label><Input value={form.picName} onChange={(e) => setForm({ ...form, picName: e.target.value })} /></div>
            <div><Label>Kontak</Label><Input value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} /></div>
          </div>
          <div><Label>Alamat Lengkap</Label><Textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div><Label>Foto / Logo Konveksi</Label><Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} /></div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            <span>Plant Aktif</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
            <Button type="submit">Simpan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
