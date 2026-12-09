import {
  AlertTriangle, BookOpen, Boxes, Building2, Circle, CreditCard, Database, Factory, History,
  Landmark, Layers, LayoutDashboard, ListTree, Maximize2, PackageCheck, Palette, Ruler,
  Scissors, Send, Settings2, ShieldCheck, ShoppingCart, Sliders, Tags, Truck,
  UserCog, Users, Wallet, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  AlertTriangle, BookOpen, Boxes, Building2, Circle, CreditCard, Database, Factory, History,
  Landmark, Layers, LayoutDashboard, ListTree, Maximize2, PackageCheck, Palette, Ruler,
  Scissors, Send, Settings2, ShieldCheck, ShoppingCart, Sliders, Tags, Truck,
  UserCog, Users, Wallet,
};

export function DynamicIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = (name && ICONS[name]) || Circle;
  return <Icon className={className} />;
}
