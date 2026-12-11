"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { useSubmitLock } from "@/lib/use-submit-lock";

export default function MasterRecipesPage() {
  const { token, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [types, setTypes] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ msku: "", name: "", categoryId: "", typeId: "", description: "", isActive: true });
  const { busy, run } = useSubmitLock();

  const load = async () => {
    if (!token) return;
    const [r, c, t] = await Promise.all([
      apiFetch(`/api/master-recipes?search=${encodeURIComponent(search)}`, { token }),
      apiFetch("/api/categories?active=true", { token }),
      apiFetch("/api/types?active=true", { token }),
    ]);
    setRows(r.data || []);
    setCategories(c.data || []);
    setTypes(t.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token, search]);

  const openCreate = () => {
    setEditing(null);
    setForm({ msku: "", name: "", categoryId: String(categories[0]?.id ?? ""), typeId: String(types[0]?.id ?? ""), description: "", isActive: true });
    setOpen(true);
  };

  const openEdit = (r: any) => {
    setEditing(r);
    setForm({ msku: r.msku, name: r.name, categoryId: String(r.categoryId), typeId: String(r.typeId), description: r.description || "", isActive: r.isActive });
    setOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    await run(async () => {
      try {
        const body = JSON.stringify({ ...form, categoryId: Number(form.categoryId), typeId: Number(form.typeId) });
        if (editing) {
          await apiFetch(`/api/master-recipes/${editing.id}`, { method: "PUT", token, body });
          toast.success("Resep Master diperbarui");
        } else {
          await apiFetch("/api/master-recipes", { method: "POST", token, body });
          toast.success("Resep Master dibuat");
        }
        setOpen(false);
        load();
      } catch (e: any) {
        toast.error(e.message);
      }
    });
  };

  const remove = async (r: any) => {
    if (!confirm(`Hapus Resep Master '${r.name}'?`)) return;
    try {
      await apiFetch(`/api/master-recipes/${r.id}`, { method: "DELETE", token });
      toast.success("Dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Resep Master (MSKU)"
        subtitle="Cetak biru induk model pakaian dengan MSKU auto-generate"
        actions={
          can("master-recipes", "create") && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Tambah Resep Master
            </Button>
          )
        }
      />
      <Card>
        <CardContent className="p-4">
          <div className="mb-4 max-w-sm relative">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari MSKU atau nama master..." className="pl-9" />
          </div>

          {rows.length === 0 ? (
            <EmptyState title="Belum ada Resep Master" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2.5 pr-3 font-medium">MSKU</th>
                    <th className="pb-2.5 pr-3 font-medium">Nama Master</th>
                    <th className="pb-2.5 pr-3 font-medium">Kategori</th>
                    <th className="pb-2.5 pr-3 font-medium">Jenis</th>
                    <th className="pb-2.5 pr-3 font-medium text-right">Varian SKU</th>
                    <th className="pb-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/40">
                      <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-primary">{r.msku}</td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium">{r.name}</p>
                        {r.description && <p className="text-xs text-muted-foreground line-clamp-1">{r.description}</p>}
                      </td>
                      <td className="py-2.5 pr-3"><Badge variant="outline">{r.category?.name}</Badge></td>
                      <td className="py-2.5 pr-3 text-xs">{r.type?.name}</td>
                      <td className="py-2.5 pr-3 text-right font-mono text-xs">{r._count?.recipes ?? 0}</td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                        {can("master-recipes", "update") && (
                          <Button size="icon" variant="ghost" onClick={() => openEdit(r)}><Pencil className="h-3.5 w-3.5" /></Button>
                        )}
                        {can("master-recipes", "delete") && (
                          <Button size="icon" variant="ghost" className="text-destructive" onClick={() => remove(r)}><Trash2 className="h-3.5 w-3.5" /></Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit Resep Master" : "Tambah Resep Master"}>
        <form onSubmit={save} className="space-y-4">
          <div>
            <Label>MSKU (kosongkan untuk auto-generate)</Label>
            <Input value={form.msku} onChange={(e) => setForm({ ...form, msku: e.target.value })} placeholder="Auto: 111666347" />
          </div>
          <div>
            <Label>Nama Master</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Contoh: Sedra Crop" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Kategori</Label>
              <Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} required>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Jenis</Label>
              <Select value={form.typeId} onChange={(e) => setForm({ ...form, typeId: e.target.value })} required>
                {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <Label>Deskripsi / Catatan</Label>
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>Batal</Button>
            <Button type="submit" disabled={busy}>{busy ? "Menyimpan..." : "Simpan"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
