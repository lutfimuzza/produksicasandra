"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowRightLeft, Plus, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useApp } from "@/components/providers";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Modal, PageHeader, Select } from "@/components/ui/primitives";
import { formatNum } from "@/lib/utils";

export default function UnitsPage() {
  const { token, can } = useApp();
  const [units, setUnits] = useState<any[]>([]);
  const [convs, setConvs] = useState<any[]>([]);
  const [openUnit, setOpenUnit] = useState(false);
  const [openConv, setOpenConv] = useState(false);
  const [unitForm, setUnitForm] = useState({ code: "", name: "" });
  const [convForm, setConvForm] = useState({ fromUnitId: "", toUnitId: "", factor: "" });

  const load = async () => {
    if (!token) return;
    const [u, c] = await Promise.all([apiFetch("/api/units", { token }), apiFetch("/api/unit-conversions", { token })]);
    setUnits(u.data || []);
    setConvs(c.data || []);
  };

  useEffect(() => {
    load().catch((e) => toast.error(e.message));
  }, [token]);

  const addUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/units", { method: "POST", token, body: JSON.stringify(unitForm) });
      toast.success("Satuan ditambahkan");
      setUnitForm({ code: "", name: "" });
      setOpenUnit(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const addConv = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/unit-conversions", { method: "POST", token, body: JSON.stringify(convForm) });
      toast.success("Konversi satuan ditambahkan");
      setConvForm({ fromUnitId: "", toUnitId: "", factor: "" });
      setOpenConv(false);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const delConv = async (id: number) => {
    if (!confirm("Hapus relasi konversi ini?")) return;
    try {
      await apiFetch(`/api/unit-conversions/${id}`, { method: "DELETE", token });
      toast.success("Konversi dihapus");
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Satuan & Konversi"
        subtitle="Kelola satuan bahan baku serta faktor konversi dua arah otomatis"
        actions={
          can("units", "create") && (
            <>
              <Button variant="outline" onClick={() => setOpenUnit(true)}>
                <Plus className="h-4 w-4" /> Tambah Satuan
              </Button>
              <Button onClick={() => setOpenConv(true)}>
                <ArrowRightLeft className="h-4 w-4" /> Tambah Konversi
              </Button>
            </>
          )
        }
      />

      <div className="grid lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Daftar Satuan</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="pb-2 font-medium">Kode</th>
                  <th className="pb-2 font-medium">Nama Satuan</th>
                  <th className="pb-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {units.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 font-mono text-xs font-semibold">{u.code}</td>
                    <td className="py-2.5">{u.name}</td>
                    <td className="py-2.5">
                      <Badge variant={u.isActive ? "success" : "default"}>{u.isActive ? "Aktif" : "Nonaktif"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Relasi Konversi Antar Satuan</CardTitle>
            <p className="text-xs text-muted-foreground">Konversi arah sebaliknya (1/faktor) dan konversi bertingkat dihitung otomatis oleh sistem.</p>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="pb-2 font-medium">Konversi Utama</th>
                  <th className="pb-2 font-medium">Kebalikan Otomatis</th>
                  <th className="pb-2 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {convs.map((c) => {
                  const inv = Number(c.factor) > 0 ? 1 / Number(c.factor) : 0;
                  return (
                    <tr key={c.id}>
                      <td className="py-2.5 font-medium">
                        1 {c.fromUnit?.code} = {formatNum(c.factor, 6)} {c.toUnit?.code}
                      </td>
                      <td className="py-2.5 text-muted-foreground text-xs">
                        1 {c.toUnit?.code} = {formatNum(inv, 6)} {c.fromUnit?.code}
                      </td>
                      <td className="py-2.5 text-right">
                        {can("units", "delete") && (
                          <Button size="icon" variant="ghost" className="text-destructive" onClick={() => delConv(c.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <Modal open={openUnit} onClose={() => setOpenUnit(false)} title="Tambah Satuan">
        <form onSubmit={addUnit} className="space-y-4">
          <div>
            <Label>Kode Satuan</Label>
            <Input value={unitForm.code} onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value })} placeholder="Yard / Meter / Pcs" required />
          </div>
          <div>
            <Label>Nama Lengkap</Label>
            <Input value={unitForm.name} onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })} placeholder="Yard" required />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpenUnit(false)}>Batal</Button>
            <Button type="submit">Simpan</Button>
          </div>
        </form>
      </Modal>

      <Modal open={openConv} onClose={() => setOpenConv(false)} title="Tambah Konversi Satuan" description="Contoh: 1 Yard = 0.9144 Meter">
        <form onSubmit={addConv} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Dari Satuan (1 unit)</Label>
              <Select value={convForm.fromUnitId} onChange={(e) => setConvForm({ ...convForm, fromUnitId: e.target.value })} required>
                <option value="">Pilih...</option>
                {units.map((u) => <option key={u.id} value={u.id}>{u.code} - {u.name}</option>)}
              </Select>
            </div>
            <div>
              <Label>Ke Satuan</Label>
              <Select value={convForm.toUnitId} onChange={(e) => setConvForm({ ...convForm, toUnitId: e.target.value })} required>
                <option value="">Pilih...</option>
                {units.map((u) => <option key={u.id} value={u.id}>{u.code} - {u.name}</option>)}
              </Select>
            </div>
          </div>
          <div>
            <Label>Faktor Pengali</Label>
            <Input type="number" step="any" value={convForm.factor} onChange={(e) => setConvForm({ ...convForm, factor: e.target.value })} placeholder="0.9144" required />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpenConv(false)}>Batal</Button>
            <Button type="submit">Simpan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
