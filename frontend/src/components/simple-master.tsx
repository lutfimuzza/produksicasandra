"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, Modal, PageHeader, Select } from "@/components/ui/primitives";

export interface FieldDef {
  key: string;
  label: string;
  type?: "text" | "number" | "color" | "textarea" | "checkbox" | "select";
  options?: { value: string; label: string }[];
  required?: boolean;
  placeholder?: string;
  defaultValue?: any;
}

export function SimpleMasterPage({
  title,
  subtitle,
  endpoint,
  slug,
  fields,
  columns,
}: {
  title: string;
  subtitle: string;
  endpoint: string;
  slug: string;
  fields: FieldDef[];
  columns: { key: string; label: string; render?: (row: any) => React.ReactNode }[];
}) {
  const { token, can } = useApp();
  const [rows, setRows] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await apiFetch(`${endpoint}?search=${encodeURIComponent(search)}`, { token });
      setRows(res.data || []);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [token, search]);

  const openCreate = () => {
    setEditing(null);
    const init: Record<string, any> = {};
    fields.forEach((f) => (init[f.key] = f.defaultValue ?? (f.type === "checkbox" ? true : f.type === "number" ? 0 : "")));
    setForm(init);
    setOpen(true);
  };

  const openEdit = (row: any) => {
    setEditing(row);
    const init: Record<string, any> = {};
    fields.forEach((f) => (init[f.key] = row[f.key] ?? (f.type === "checkbox" ? true : "")));
    setForm(init);
    setOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`${endpoint}/${editing.id}`, { method: "PUT", token, body: JSON.stringify(form) });
        toast.success("Data diperbarui");
      } else {
        await apiFetch(endpoint, { method: "POST", token, body: JSON.stringify(form) });
        toast.success("Data ditambahkan");
      }
      setOpen(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: any) => {
    if (!confirm(`Hapus data '${row.name || row.code || row.id}'?`)) return;
    try {
      await apiFetch(`${endpoint}/${row.id}`, { method: "DELETE", token });
      toast.success("Data dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          can(slug, "create") && (
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" /> Tambah
            </Button>
          )
        }
      />

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 mb-4 max-w-sm">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari data..." className="pl-9" />
            </div>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground py-8 text-center">Memuat data...</p>
          ) : rows.length === 0 ? (
            <EmptyState title="Belum ada data" desc="Klik tombol Tambah untuk membuat data baru." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    {columns.map((c) => (
                      <th key={c.key} className="pb-2.5 pr-4 font-medium">
                        {c.label}
                      </th>
                    ))}
                    <th className="pb-2.5 text-right font-medium">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-muted/40 transition-colors">
                      {columns.map((c) => (
                        <td key={c.key} className="py-3 pr-4">
                          {c.render ? c.render(r) : r[c.key] ?? "-"}
                        </td>
                      ))}
                      <td className="py-3 text-right whitespace-nowrap space-x-1">
                        {can(slug, "update") && (
                          <Button size="icon" variant="ghost" onClick={() => openEdit(r)} title="Edit">
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {can(slug, "delete") && (
                          <Button size="icon" variant="ghost" onClick={() => remove(r)} title="Hapus" className="text-destructive">
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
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

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? `Edit ${title}` : `Tambah ${title}`}>
        <form onSubmit={save} className="space-y-4">
          {fields.map((f) => (
            <div key={f.key}>
              {f.type === "checkbox" ? (
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form[f.key])}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })}
                    className="rounded border-input"
                  />
                  <span>{f.label}</span>
                </label>
              ) : (
                <>
                  <Label>{f.label}</Label>
                  {f.type === "select" ? (
                    <Select
                      value={form[f.key] ?? ""}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      required={f.required}
                    >
                      {(f.options || []).map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </Select>
                  ) : f.type === "textarea" ? (
                    <textarea
                      className="flex min-h-[72px] w-full rounded-lg border border-input bg-background px-3 py-2 text-sm"
                      value={form[f.key] ?? ""}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      required={f.required}
                      placeholder={f.placeholder}
                    />
                  ) : (
                    <Input
                      type={f.type || "text"}
                      value={form[f.key] ?? ""}
                      onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      required={f.required}
                      placeholder={f.placeholder}
                    />
                  )}
                </>
              )}
            </div>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function StatusBadge({ active }: { active: boolean }) {
  return <Badge variant={active ? "success" : "default"}>{active ? "Aktif" : "Nonaktif"}</Badge>;
}
