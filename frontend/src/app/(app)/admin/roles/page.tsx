"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, Input, Label, Modal, PageHeader } from "@/components/ui/primitives";

type PermRow = { menuId: number; canView: boolean; canCreate: boolean; canUpdate: boolean; canDelete: boolean; canApprove: boolean };

export default function RolesPage() {
  const { token, can } = useApp();
  const [roles, setRoles] = useState<any[]>([]);
  const [menus, setMenus] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ name: "", description: "", isSuperAdmin: false, isActive: true, perms: {} as Record<number, PermRow> });

  const load = async () => {
    if (!token) return;
    const [r, m] = await Promise.all([apiFetch("/api/roles", { token }), apiFetch("/api/menus", { token })]);
    setRoles(r.data || []);
    setMenus((m.data || []).filter((x: any) => x.path));
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token]);

  const openCreate = () => {
    setEditing(null);
    const perms: Record<number, PermRow> = {};
    menus.forEach((m) => (perms[m.id] = { menuId: m.id, canView: false, canCreate: false, canUpdate: false, canDelete: false, canApprove: false }));
    setForm({ name: "", description: "", isSuperAdmin: false, isActive: true, perms });
    setOpen(true);
  };

  const openEdit = (r: any) => {
    setEditing(r);
    const perms: Record<number, PermRow> = {};
    menus.forEach((m) => {
      const found = (r.permissions || []).find((p: any) => p.menuId === m.id);
      perms[m.id] = found
        ? { menuId: m.id, canView: found.canView, canCreate: found.canCreate, canUpdate: found.canUpdate, canDelete: found.canDelete, canApprove: found.canApprove }
        : { menuId: m.id, canView: false, canCreate: false, canUpdate: false, canDelete: false, canApprove: false };
    });
    setForm({ name: r.name, description: r.description || "", isSuperAdmin: r.isSuperAdmin, isActive: r.isActive, perms });
    setOpen(true);
  };

  const toggle = (menuId: number, key: keyof Omit<PermRow, "menuId">) => {
    setForm((p) => ({
      ...p,
      perms: { ...p.perms, [menuId]: { ...p.perms[menuId], [key]: !p.perms[menuId][key] } },
    }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        name: form.name,
        description: form.description,
        isSuperAdmin: form.isSuperAdmin,
        isActive: form.isActive,
        permissions: Object.values(form.perms),
      };
      if (editing) {
        await apiFetch(`/api/roles/${editing.id}`, { method: "PUT", token, body: JSON.stringify(payload) });
        toast.success("Role & hak akses diperbarui");
      } else {
        await apiFetch("/api/roles", { method: "POST", token, body: JSON.stringify(payload) });
        toast.success("Role dibuat");
      }
      setOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const remove = async (r: any) => {
    if (!confirm(`Hapus role '${r.name}'?`)) return;
    try {
      await apiFetch(`/api/roles/${r.id}`, { method: "DELETE", token });
      toast.success("Role dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Manajemen Role & Hak Akses"
        subtitle="Atur peran dan matriks izin akses per menu (View, Create, Update, Delete, Approve)"
        actions={
          can("roles", "create") && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Tambah Role
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="p-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="pb-2.5 pr-3 font-medium">Role</th>
                <th className="pb-2.5 pr-3 font-medium">Deskripsi</th>
                <th className="pb-2.5 pr-3 font-medium">Jumlah User</th>
                <th className="pb-2.5 pr-3 font-medium">Tipe</th>
                <th className="pb-2.5 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {roles.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 font-medium">{r.name}</td>
                  <td className="py-2.5 pr-3 text-xs text-muted-foreground">{r.description || "-"}</td>
                  <td className="py-2.5 pr-3 font-mono text-xs">{r._count?.users ?? 0}</td>
                  <td className="py-2.5 pr-3">
                    <Badge variant={r.isSuperAdmin ? "success" : "outline"}>{r.isSuperAdmin ? "Super Admin" : "Kustom"}</Badge>
                  </td>
                  <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                    {can("roles", "update") && (
                      <Button size="icon" variant="ghost" onClick={() => openEdit(r)}><Pencil className="h-3.5 w-3.5" /></Button>
                    )}
                    {can("roles", "delete") && (
                      <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove(r)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? `Edit Role: ${editing.name}` : "Tambah Role Baru"} size="xl">
        <form onSubmit={save} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div><Label>Nama Role</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
            <div><Label>Deskripsi</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={form.isSuperAdmin} onChange={(e) => setForm({ ...form, isSuperAdmin: e.target.checked })} />
            <span>Super Admin (otomatis memiliki semua hak akses & semua plant)</span>
          </label>

          {!form.isSuperAdmin && (
            <div className="overflow-x-auto border rounded-xl">
              <table className="w-full text-xs">
                <thead className="bg-muted/50">
                  <tr className="border-b text-left">
                    <th className="p-2.5 font-medium">Menu</th>
                    <th className="p-2.5 text-center font-medium">View</th>
                    <th className="p-2.5 text-center font-medium">Create</th>
                    <th className="p-2.5 text-center font-medium">Update</th>
                    <th className="p-2.5 text-center font-medium">Delete</th>
                    <th className="p-2.5 text-center font-medium">Approve</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {menus.map((m) => {
                    const p = form.perms[m.id];
                    if (!p) return null;
                    return (
                      <tr key={m.id}>
                        <td className="p-2.5 font-medium">{m.label}</td>
                        {(["canView", "canCreate", "canUpdate", "canDelete", "canApprove"] as const).map((k) => (
                          <td key={k} className="p-2.5 text-center">
                            <input type="checkbox" checked={p[k]} onChange={() => toggle(m.id, k)} />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
            <Button type="submit">Simpan Role</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
