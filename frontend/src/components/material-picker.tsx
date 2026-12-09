"use client";

import React, { useMemo, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/primitives";
import { formatNum, formatRp } from "@/lib/utils";

export interface PickerMaterial {
  id: number;
  code: string;
  name: string;
  price: string | number;
  stock: string | number;
  unitId: number;
  unit?: { id: number; code: string; name: string };
  plant?: { id: number; code: string; name: string };
}

export function MaterialSearchPicker({
  materials,
  onSelect,
  placeholder = "Ketik kode atau nama bahan baku untuk ditambahkan...",
  showPlant = false,
}: {
  materials: PickerMaterial[];
  onSelect: (m: PickerMaterial) => void;
  placeholder?: string;
  showPlant?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return materials.slice(0, 8);
    return materials
      .filter((m) => m.code.toLowerCase().includes(q) || m.name.toLowerCase().includes(q))
      .slice(0, 12);
  }, [materials, query]);

  const pick = (m: PickerMaterial) => {
    onSelect(m);
    setQuery("");
    setOpen(false);
  };

  return (
    <div className="relative">
      <div className="relative">
        <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground pointer-events-none" />
        <Input
          value={query}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 160)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="pl-9"
        />
      </div>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1 max-h-60 overflow-y-auto rounded-xl border bg-popover text-popover-foreground shadow-lg divide-y">
          {filtered.length === 0 ? (
            <div className="p-3 text-xs text-muted-foreground text-center">
              Bahan baku tidak ditemukan untuk &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((m) => (
              <button
                key={m.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(m);
                }}
                className="w-full text-left px-3 py-2 hover:bg-accent/70 transition-colors flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-primary">{m.code}</span>
                    {showPlant && m.plant && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{m.plant.code}</span>
                    )}
                    <span className="text-xs font-medium truncate">{m.name}</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Stok: {formatNum(m.stock)} {m.unit?.code} • {formatRp(m.price)}/{m.unit?.code}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary shrink-0">
                  <Plus className="h-3.5 w-3.5" /> Pilih
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
