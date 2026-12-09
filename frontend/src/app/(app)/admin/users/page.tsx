"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Database, Pencil, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, Input, Label, Modal, PageHeader, Select } from "@/components/ui/primitives";
import { assetUrl } from "@/lib/utils";

export default function UsersPage() {
  const { token, plants, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [roles, setRoles] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [form, setForm] = useState({ name: "", username: "", email: "", password: "", roleId: "", isActive: true, plantIds: [] as number[] });

  const load = async () => {
    if (!token) return;
    const [u, r] = await Promise.all([apiFetch("/api/users", { token }), apiFetch("/api/roles", { token })]);
    setRows(u.data || []);
    setRoles(r.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token]);

  const openCreate = () => {
    setEditing(null);
    setFile(null);
    setForm({ name: "", username: "", email: "", password: "", roleId: String(roles[0]?.id ?? ""), isActive: true, plantIds: plants.map((p) => p.id) });
    setOpen(true);
  };

  const openEdit = (u: any) => {
    setEditing(u);
    setFile(null);
    setForm({
      name: u.name,
      username: u.username,
      email: u.email,
      password: "",
      roleId: String(u.roleId),
      isActive: u.isActive,
      plantIds: (u.plantAccess || []).map((a: any) => a.plantId),
    });
    setOpen(true);
  };

  const togglePlant = (id: number) => {
    setForm((p) => ({
      ...p,
      plantIds: p.plantIds.includes(id) ? p.plantIds.filter((x) => x !== id) : [...p.plantIds, id],
    }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append("data", JSON.stringify({ ...form, roleId: Number(form.roleId) }));
      if (file) fd.append("avatar", file);
      if (editing) {
        await apiFetch(`/api/users/${editing.id}`, { method: "PUT", token, body: fd });
        toast.success("User diperbarui");
      } else {
        await apiFetch("/api/users", { method: "POST", token, body: fd });
        toast.success("User ditambahkan");
      }
      setOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const remove = async (u: any) => {
    if (!confirm(`Hapus user '${u.username}'?`)) return;
    try {
      await apiFetch(`/api/users/${u.id}`, { method: "DELETE", token });
      toast.success("User dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const importFromErp = async () => {
    if (!confirm("Import username dan password dari ERP? Akun baru akan dibuat nonaktif tanpa akses plant; lengkapi data, role, dan plant melalui Edit sebelum mengaktifkannya. Username yang sudah ada tidak akan diubah.")) return;
    setImporting(true);
    try {
      const result = await apiFetch<{ data: { imported: number; skippedExisting: number; skippedInvalid: number } }>("/api/users/import-erp", {
        method: "POST",
        token,
      });
      const { imported, skippedExisting, skippedInvalid } = result.data;
      toast.success(`Import selesai: ${imported} ditambahkan, ${skippedExisting} sudah ada, ${skippedInvalid} dilewati karena data tidak valid`);
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Manajemen User"
        subtitle="Kelola akun pengguna, role, reset password, dan hak akses plant"
        actions={
          can("users", "create") && (
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={importFromErp} disabled={importing}>
                <Database className="h-4 w-4" /> {importing ? "Mengimpor..." : "Import dari ERP"}
              </Button>
              <Button onClick={openCreate}>
                <Plus className="h-4 w-4" /> Tambah User
              </Button>
            </div>
          )
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="pb-2.5 pr-3 font-medium">Pengguna</th>
                  <th className="pb-2.5 pr-3 font-medium">Username / Email</th>
                  <th className="pb-2.5 pr-3 font-medium">Role</th>
                  <th className="pb-2.5 pr-3 font-medium">Akses Plant</th>
                  <th className="pb-2.5 pr-3 font-medium">Status</th>
                  <th className="pb-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        {u.avatar ? (
                          <img src={assetUrl(u.avatar)} alt={u.name} className="h-8 w-8 rounded-full object-cover border shrink-0" />
                        ) : (
                          <div className="h-8 w-8 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xs font-semibold shrink-0">
                            {u.name?.[0]?.toUpperCase()}
                          </div>
                        )}
                        <span className="font-medium whitespace-nowrap">{u.name}</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-xs">
                      <div className="font-mono">{u.username}</div>
                      <div className="text-muted-foreground">{u.email}</div>
                    </td>
                    <td className="py-2.5 pr-3"><Badge variant="info">{u.role?.name}</Badge></td>
                    <td className="py-2.5 pr-3 text-xs">
                      {u.role?.isSuperAdmin ? (
                        <Badge variant="success">Semua Plant</Badge>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {(u.plantAccess || []).map((a: any) => (
                            <Badge key={a.id} variant="outline">{a.plant?.code}</Badge>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={u.isActive ? "success" : "default"}>{u.isActive ? "Aktif" : "Nonaktif"}</Badge>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                      {can("users", "update") && (
                        <Button size="icon" variant="ghost" onClick={() => openEdit(u)}><Pencil className="h-3.5 w-3.5" /></Button>
                      )}
                      {can("users", "delete") && (
                        <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove(u)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit User" : "Tambah User"} size="lg">
        <form onSubmit={save} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div><Label>Nama Lengkap</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            <div><Label>Username</Label><Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required /></div>
            <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
            <div>
              <Label>{editing ? "Password Baru (kosongkan jika tetap)" : "Password"}</Label>
              <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required={!editing} />
            </div>
            <div>
              <Label>Role / Jabatan</Label>
              <Select value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })} required>
                {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Avatar (opsional)</Label>
              <Input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </div>
          </div>

          <div>
            <Label>Akses Plant</Label>
            <div className="flex flex-wrap gap-3 rounded-lg border p-3">
              {plants.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" checked={form.plantIds.includes(p.id)} onChange={() => togglePlant(p.id)} />
                  <span>{p.code} — {p.name}</span>
                </label>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            <span>Akun Aktif</span>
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
