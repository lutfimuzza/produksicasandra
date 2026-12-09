"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { DynamicIcon } from "@/components/dynamic-icon";
import { Badge, Button, Card, CardContent, Input, Label, Modal, PageHeader, Select } from "@/components/ui/primitives";

export default function MenusPage() {
  const { token, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ slug: "", label: "", path: "", icon: "Circle", parentId: "", sortOrder: "0", isActive: true });

  const load = async () => {
    if (!token) return;
    const r = await apiFetch("/api/menus", { token });
    setRows(r.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token]);

  const parents = rows.filter((r) => !r.parentId);

  const openCreate = () => {
    setEditing(null);
    setForm({ slug: "", label: "", path: "", icon: "Circle", parentId: "", sortOrder: String(rows.length + 1), isActive: true });
    setOpen(true);
  };

  const openEdit = (m: any) => {
    setEditing(m);
    setForm({ slug: m.slug, label: m.label, path: m.path || "", icon: m.icon, parentId: m.parentId ? String(m.parentId) : "", sortOrder: String(m.sortOrder), isActive: m.isActive });
    setOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const body = JSON.stringify({
        ...form,
        path: form.path || null,
        parentId: form.parentId ? Number(form.parentId) : null,
        sortOrder: Number(form.sortOrder),
      });
      if (editing) {
        await apiFetch(`/api/menus/${editing.id}`, { method: "PUT", token, body });
        toast.success("Menu diperbarui (login ulang untuk memuat struktur menu baru)");
      } else {
        await apiFetch("/api/menus", { method: "POST", token, body });
        toast.success("Menu ditambahkan");
      }
      setOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const remove = async (m: any) => {
    if (!confirm(`Hapus menu '${m.label}'?`)) return;
    try {
      await apiFetch(`/api/menus/${m.id}`, { method: "DELETE", token });
      toast.success("Menu dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Manajemen Menu"
        subtitle="Kelola label, ikon, urutan, grup parent-child, dan visibilitas navigasi dinamis"
        actions={
          can("menus", "create") && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Tambah Menu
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
                  <th className="pb-2.5 pr-3 font-medium">Urutan</th>
                  <th className="pb-2.5 pr-3 font-medium">Menu</th>
                  <th className="pb-2.5 pr-3 font-medium">Slug / Route</th>
                  <th className="pb-2.5 pr-3 font-medium">Parent</th>
                  <th className="pb-2.5 pr-3 font-medium">Status</th>
                  <th className="pb-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 font-mono text-xs">{m.sortOrder}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        <DynamicIcon name={m.icon} className="h-4 w-4 text-primary shrink-0" />
                        <span className="font-medium whitespace-nowrap">{m.label}</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs">
                      <div>{m.slug}</div>
                      <div className="text-muted-foreground">{m.path || "(Grup Menu)"}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-xs">{rows.find((x) => x.id === m.parentId)?.label || "-"}</td>
                    <td className="py-2.5 pr-3"><Badge variant={m.isActive ? "success" : "default"}>{m.isActive ? "Aktif" : "Nonaktif"}</Badge></td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                      {can("menus", "update") && <Button size="icon" variant="ghost" onClick={() => openEdit(m)}><Pencil className="h-3.5 w-3.5" /></Button>}
                      {can("menus", "delete") && <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove(m)}><Trash2 className="h-3.5 w-3.5" /></Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit Menu" : "Tambah Menu"}>
        <form onSubmit={save} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Slug (unik)</Label><Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} required /></div>
            <div><Label>Label Menu</Label><Input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} required /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Route Path (kosong jika grup)</Label><Input value={form.path} onChange={(e) => setForm({ ...form, path: e.target.value })} placeholder="/master/units" /></div>
            <div><Label>Ikon Lucide</Label><Input value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} placeholder="Factory" required /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Parent Grup</Label>
              <Select value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })}>
                <option value="">-- Menu Utama --</option>
                {parents.filter((p) => p.id !== editing?.id).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
            </div>
            <div><Label>Urutan Tampil</Label><Input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} /></div>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            <span>Menu Aktif</span>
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
