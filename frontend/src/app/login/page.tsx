"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { CheckCircle2, Factory, Lock, User } from "lucide-react";
import { useApp } from "@/components/providers";
import { assetUrl } from "@/lib/utils";
import { Button, Card, CardContent, Input, Label } from "@/components/ui/primitives";

const schema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi"),
  password: z.string().min(1, "Password wajib diisi"),
});

const DEMO_ACCOUNTS = [
  { label: "Super Admin", username: "superadmin" },
  { label: "Manager", username: "manager1" },
  { label: "Purchasing", username: "purchasing1" },
  { label: "Produksi", username: "produksi1" },
  { label: "Keuangan", username: "keuangan1" },
];

export default function LoginPage() {
  const router = useRouter();
  const { appName, appLogo } = useApp();
  const [loading, setLoading] = useState(false);
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { username: "", password: "" },
  });

  const fillDemo = (username: string) => {
    setValue("username", username);
    setValue("password", "password123");
  };

  const onSubmit = async (values: z.infer<typeof schema>) => {
    setLoading(true);
    const res = await signIn("credentials", { ...values, redirect: false });
    setLoading(false);
    if (res?.error) {
      toast.error("Username atau password salah");
      return;
    }
    toast.success("Berhasil masuk ke Produksi Casandra");
    router.push("/dashboard");
    router.refresh();
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-background">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-primary text-primary-foreground relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-10 pointer-events-none"
          style={{
            backgroundImage: "radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />
        <div className="relative z-10 flex items-center gap-3">
          {appLogo ? (
            <img src={assetUrl(appLogo)} alt={appName} className="h-11 w-11 rounded-xl object-cover border border-white/25 bg-black/20 shrink-0" />
          ) : (
            <div className="h-10 w-10 rounded-xl bg-white/15 flex items-center justify-center backdrop-blur-xs border border-white/20">
              <Factory className="h-5 w-5" />
            </div>
          )}
          <div>
            <p className="font-semibold text-lg leading-none tracking-tight">{appName}</p>
            <p className="text-xs opacity-80 mt-1">Multi-Plant Konveksi ERP</p>
          </div>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <h1 className="text-4xl font-semibold tracking-tight leading-tight">
            Kendalikan produksi, bahan baku, dan HPP lintas konveksi dalam satu sistem.
          </h1>
          <div className="space-y-2.5 text-sm opacity-90">
            {[
              "Pembelian multi-item dengan alur verifikasi & approval",
              "Resep MSKU & SKU dengan kalkulasi HPP & konversi satuan",
              "Pemotongan stok atomik & handler bahan baku rusak/shortage",
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 opacity-85" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 text-xs opacity-75">
          &copy; {new Date().getFullYear()} Produksi Casandra. Sistem Terintegrasi Multi-Plant.
        </div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm space-y-6">
          <div className="lg:hidden flex items-center gap-2.5 justify-center">
            {appLogo ? (
              <img src={assetUrl(appLogo)} alt={appName} className="h-9 w-9 rounded-xl object-cover border shrink-0" />
            ) : (
              <div className="h-9 w-9 rounded-xl bg-primary text-primary-foreground flex items-center justify-center">
                <Factory className="h-5 w-5" />
              </div>
            )}
            <span className="font-semibold text-lg tracking-tight">{appName}</span>
          </div>

          <Card className="shadow-lg">
            <CardContent className="p-6 space-y-5">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">Masuk ke Akun</h2>
                <p className="text-xs text-muted-foreground mt-1">Gunakan username atau email terdaftar Anda.</p>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <Label>Username / Email</Label>
                  <div className="relative">
                    <User className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
                    <Input {...register("username")} className="pl-9" placeholder="superadmin" autoComplete="username" />
                  </div>
                  {errors.username && <p className="text-xs text-destructive mt-1">{errors.username.message}</p>}
                </div>

                <div>
                  <Label>Password</Label>
                  <div className="relative">
                    <Lock className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
                    <Input {...register("password")} type="password" className="pl-9" placeholder="••••••••" autoComplete="current-password" />
                  </div>
                  {errors.password && <p className="text-xs text-destructive mt-1">{errors.password.message}</p>}
                </div>

                <Button type="submit" className="w-full" size="lg" disabled={loading}>
                  {loading ? "Memverifikasi..." : "Masuk ke Dashboard"}
                </Button>
              </form>

              <div className="rounded-xl bg-muted/50 border p-3 text-xs space-y-2">
                <p className="font-medium text-foreground">Isi Cepat Akun Demo (password: <code className="font-mono">password123</code>)</p>
                <div className="flex flex-wrap gap-1.5">
                  {DEMO_ACCOUNTS.map((a) => (
                    <button
                      key={a.username}
                      type="button"
                      onClick={() => fillDemo(a.username)}
                      className="rounded-lg border bg-background px-2.5 py-1 text-[11px] font-medium hover:border-primary hover:text-primary transition-colors cursor-pointer"
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
