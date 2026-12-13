import type {
  HeaderSectionId,
  ProjectThemeConfig,
  SiteLayoutConfig,
  ThemeTogglePlacement,
} from "../../shared/site-layout";
import { localize } from "../../shared/i18n";

// ---------------------------------------------------------------------------
// Named Theme Presets
// ---------------------------------------------------------------------------

export interface SiteThemePreset {
  id: string;
  name: string;
  description: string;
  accentHex: string;
  theme: ProjectThemeConfig;
}

export const SITE_THEME_PRESETS: SiteThemePreset[] = [
  {
    id: "industrial-dark",
    name: "صنعتی تاریک",
    description: "آبی آسمانی، تاریک عمیق — استاندارد SCADA",
    accentHex: "#38bdf8",
    theme: {
      brandColor: "#38bdf8",
      accentColor: "#f5a524",
      borderRadius: "md",
      defaultAppearance: "night",
      night: {
        surfaceBase: "#0f1419",
        surfaceRaised: "#15161a",
        textPrimary: "#e6edf3",
        textMuted: "#8b98a5",
        borderSubtle: "#2a3440",
      },
      day: {
        surfaceBase: "#f1f4f8",
        surfaceRaised: "#ffffff",
        textPrimary: "#1f2328",
        textMuted: "#656d76",
        borderSubtle: "#d0d7de",
      },
    },
  },
  {
    id: "petroleum-blue",
    name: "نفتی آبی",
    description: "آبی پتروشیمی با زمینه‌های ارغوانی تیره",
    accentHex: "#2563eb",
    theme: {
      brandColor: "#2563eb",
      accentColor: "#38bdf8",
      borderRadius: "sm",
      defaultAppearance: "night",
      night: {
        surfaceBase: "#0d1117",
        surfaceRaised: "#13161e",
        textPrimary: "#e6edf3",
        textMuted: "#8b98a5",
        borderSubtle: "#263042",
      },
      day: {
        surfaceBase: "#eef2ff",
        surfaceRaised: "#ffffff",
        textPrimary: "#1e293b",
        textMuted: "#64748b",
        borderSubtle: "#cbd5e1",
      },
    },
  },
  {
    id: "green-energy",
    name: "انرژی سبز",
    description: "سبز زیست‌محیطی، زمینه فیروزه‌ای تاریک",
    accentHex: "#10b981",
    theme: {
      brandColor: "#10b981",
      accentColor: "#34d399",
      borderRadius: "md",
      defaultAppearance: "night",
      night: {
        surfaceBase: "#091410",
        surfaceRaised: "#0f1a15",
        textPrimary: "#ecfdf5",
        textMuted: "#86a89a",
        borderSubtle: "#1e3a2f",
      },
      day: {
        surfaceBase: "#ecfdf5",
        surfaceRaised: "#ffffff",
        textPrimary: "#064e3b",
        textMuted: "#4b7a69",
        borderSubtle: "#bbf7d0",
      },
    },
  },
  {
    id: "amber-industrial",
    name: "کهربایی صنعتی",
    description: "زرد توان و هشدار، زمینه قهوه‌ای گرم",
    accentHex: "#f59e0b",
    theme: {
      brandColor: "#f59e0b",
      accentColor: "#fbbf24",
      borderRadius: "sm",
      defaultAppearance: "night",
      night: {
        surfaceBase: "#100e08",
        surfaceRaised: "#18140a",
        textPrimary: "#fef3c7",
        textMuted: "#a89878",
        borderSubtle: "#3a3018",
      },
      day: {
        surfaceBase: "#fffbeb",
        surfaceRaised: "#ffffff",
        textPrimary: "#451a03",
        textMuted: "#785a3a",
        borderSubtle: "#fde68a",
      },
    },
  },
  {
    id: "monitoring-purple",
    name: "بنفش مانیتورینگ",
    description: "بنفش دیجیتال، برای داشبوردهای مانیتورینگ",
    accentHex: "#8b5cf6",
    theme: {
      brandColor: "#8b5cf6",
      accentColor: "#a78bfa",
      borderRadius: "lg",
      defaultAppearance: "night",
      night: {
        surfaceBase: "#0d0b14",
        surfaceRaised: "#13101c",
        textPrimary: "#f5f3ff",
        textMuted: "#988eb5",
        borderSubtle: "#2c2442",
      },
      day: {
        surfaceBase: "#f5f3ff",
        surfaceRaised: "#ffffff",
        textPrimary: "#2e1065",
        textMuted: "#6d5b98",
        borderSubtle: "#ddd6fe",
      },
    },
  },
  {
    id: "emergency-red",
    name: "هشدار قرمز",
    description: "قرمز اضطراری، کنتراست بالا برای وضعیت‌های بحرانی",
    accentHex: "#ef4444",
    theme: {
      brandColor: "#ef4444",
      accentColor: "#f87171",
      borderRadius: "sm",
      defaultAppearance: "night",
      night: {
        surfaceBase: "#120909",
        surfaceRaised: "#1a0f0f",
        textPrimary: "#fef2f2",
        textMuted: "#ad8888",
        borderSubtle: "#3f2020",
      },
      day: {
        surfaceBase: "#fef2f2",
        surfaceRaised: "#ffffff",
        textPrimary: "#450a0a",
        textMuted: "#8c4a4a",
        borderSubtle: "#fecaca",
      },
    },
  },
  {
    id: "clean-light",
    name: "تمیز روشن",
    description: "آبی آسمانی، زمینه‌های سفید، برای داشبوردهای روشن",
    accentHex: "#0ea5e9",
    theme: {
      brandColor: "#0ea5e9",
      accentColor: "#0284c7",
      borderRadius: "full",
      defaultAppearance: "day",
      night: {
        surfaceBase: "#0f1419",
        surfaceRaised: "#15161a",
        textPrimary: "#e6edf3",
        textMuted: "#8b98a5",
        borderSubtle: "#2a3440",
      },
      day: {
        surfaceBase: "#f0f9ff",
        surfaceRaised: "#ffffff",
        textPrimary: "#0f172a",
        textMuted: "#64748b",
        borderSubtle: "#bae6fd",
      },
    },
  },
  {
    id: "graphite",
    name: "گرافیتی",
    description: "خاکستری خنثی، مینیمال، برای محیط‌های صنعتی سنگین",
    accentHex: "#64748b",
    theme: {
      brandColor: "#64748b",
      accentColor: "#94a3b8",
      borderRadius: "md",
      defaultAppearance: "night",
      night: {
        surfaceBase: "#0a0b0d",
        surfaceRaised: "#111214",
        textPrimary: "#f1f5f9",
        textMuted: "#94a3b8",
        borderSubtle: "#27292e",
      },
      day: {
        surfaceBase: "#f1f5f9",
        surfaceRaised: "#ffffff",
        textPrimary: "#0f172a",
        textMuted: "#64748b",
        borderSubtle: "#cbd5e1",
      },
    },
  },
];

export const BRAND_PALETTES = [
  { name: "فیروزه‌ای صنعتی", hex: "#0ea5e9" },
  { name: "آبی نفتی پتروشیمی", hex: "#2563eb" },
  { name: "سبز انرژی و پایدار", hex: "#10b981" },
  { name: "کهربایی هشدار و توان", hex: "#f59e0b" },
  { name: "بنفش مانیتورینگ", hex: "#8b5cf6" },
  { name: "زرشکی اضطراری", hex: "#ef4444" },
];

export const LOGO_ICONS = ["⚡", "🏭", "⚙", "🌊", "🛡", "🔬", "🚀", "💡", "🌐", "📊", "🔥", "💎"];

export const DEFAULT_HEADER_ORDER: HeaderSectionId[] = ["logo", "menu", "kpis", "extra", "themeToggle"];

export const HEADER_BLOCK_META: Record<HeaderSectionId, { label: string; shortLabel: string; desc: string }> = {
  logo: { label: "لوگو و نام برند", shortLabel: "Logo", desc: "نمایش نماد، نام پروژه و زیرعنوان" },
  menu: { label: "جایگاه منو در هدر", shortLabel: "Menu Slot", desc: "محل قرارگیری لینک‌های ناوبری در هدر" },
  kpis: { label: "شاخص‌های تله‌متری", shortLabel: "KPIs", desc: "پایش بلادرنگ توان، فشار، دما و وضعیت" },
  extra: { label: "نشانگر وضعیت سیستم", shortLabel: "Badge", desc: "برچسب وضعیت سیستم (آنلاین/شیفت)" },
  themeToggle: { label: "دکمه تغییر تم روز/شب", shortLabel: "ThemeBtn", desc: "سوئیچ بین حالت تاریک و روشن" },
};

export const PLACEMENT_OPTIONS: Array<{
  id: ThemeTogglePlacement;
  title: string;
  desc: string;
  shortTag: string;
}> = [
  {
    id: "header-left",
    title: "هدر - سمت چپ (پیشنهادی)",
    desc: "در نوار بالای سایت در سمت چپ، کنار نشانگر و آیتم‌های وضعیت",
    shortTag: "Header L",
  },
  {
    id: "header-right",
    title: "هدر - سمت راست",
    desc: "در ابتدای نوار بالا، در کنار لوگو و نام برند صنعتی",
    shortTag: "Header R",
  },
  {
    id: "header-menu",
    title: "داخل منوی ناوبری",
    desc: "به عنوان آخرین آیتم تعاملی در نوار منوی اصلی سایت",
    shortTag: "In Menu",
  },
  {
    id: "footer",
    title: "داخل فوتر سایت",
    desc: "در نوار پایین صفحه، در کنار کپی‌رایت و اطلاعات نسخه",
    shortTag: "Footer",
  },
  {
    id: "floating-bottom-left",
    title: "شناور پایین - چپ",
    desc: "دکمه گرد شناور و ثابت در گوشه سمت چپ پایین صفحه",
    shortTag: "Float L",
  },
  {
    id: "floating-bottom-right",
    title: "شناور پایین - راست",
    desc: "دکمه گرد شناور و ثابت در گوشه سمت راست پایین صفحه",
    shortTag: "Float R",
  },
  {
    id: "hidden",
    title: "مخفی / غیرفعال",
    desc: "دکمه تغییر تم از ظاهر سایت حذف می‌شود",
    shortTag: "Hidden",
  },
];

export function textFa(text: unknown): string {
  if (!text) return "";
  if (typeof text === "string") return text;
  if (typeof text === "object" && text !== null && "fa" in text) {
    return String((text as Record<string, string>).fa ?? "");
  }
  return "";
}

export type LayerNodeKind =
  | "root"
  | "header"
  | "slot"
  | "menuItem"
  | "kpi"
  | "footer"
  | "footerLink"
  | "dataMode";

export interface SiteLayoutLayerNode {
  id: string;
  label: string;
  badge: string;
  kind: LayerNodeKind;
  slotKey?: HeaderSectionId;
  itemId?: string;
  draggableKind?: "headerBlock" | "menuItem" | "kpi" | "footerLink";
  draggableIndex?: number;
  children?: SiteLayoutLayerNode[];
}

export function buildSiteLayoutTree(layout: SiteLayoutConfig): SiteLayoutLayerNode {
  const headerOrder: HeaderSectionId[] =
    layout.header.headerOrder && layout.header.headerOrder.length > 0
      ? layout.header.headerOrder
      : DEFAULT_HEADER_ORDER;

  const headerChildren: SiteLayoutLayerNode[] = headerOrder.map((slotKey, index) => {
    const meta = HEADER_BLOCK_META[slotKey];
    let badge = meta.shortLabel;
    let subChildren: SiteLayoutLayerNode[] | undefined;

    if (slotKey === "logo") {
      badge = layout.header.logo.enabled ? `Logo · ${layout.header.logo.size}` : "Off";
    } else if (slotKey === "menu") {
      badge = layout.header.menu.enabled ? layout.header.menu.position : "Off";
    } else if (slotKey === "kpis") {
      const kpis = layout.header.kpiWidgets ?? [];
      badge = `${kpis.length} KPI`;
      subChildren = kpis.map((kpi, kIdx) => ({
        id: `kpi:${kpi.id}`,
        label: localize(kpi.label, "fa") || "شاخص KPI",
        badge: kpi.dataSourceType === "api" ? "API" : kpi.dataSourceType === "binding" ? "Live" : "Static",
        kind: "kpi",
        itemId: kpi.id,
        draggableKind: "kpi",
        draggableIndex: kIdx,
      }));
    } else if (slotKey === "extra") {
      badge = layout.header.extraText.enabled ? layout.header.extraText.badgeStyle : "Off";
    } else if (slotKey === "themeToggle") {
      const plc = layout.header.themeTogglePlacement ?? layout.themeTogglePlacement ?? "header-left";
      badge = PLACEMENT_OPTIONS.find((p) => p.id === plc)?.shortTag ?? plc;
    }

    return {
      id: `slot:${slotKey}`,
      label: meta.label,
      badge,
      kind: "slot",
      slotKey,
      draggableKind: "headerBlock",
      draggableIndex: index,
      children: subChildren,
    };
  });

  const menuChildren: SiteLayoutLayerNode[] = layout.header.menu.items.map((item, idx) => ({
    id: `menu:${item.id}`,
    label: localize(item.label, "fa") || "آیتم منو",
    badge: item.isButton ? "Button" : "Link",
    kind: "menuItem",
    itemId: item.id,
    draggableKind: "menuItem",
    draggableIndex: idx,
  }));

  const footerChildren: SiteLayoutLayerNode[] = (layout.footer.links ?? []).map((link, idx) => ({
    id: `footerLink:${link.id}`,
    label: localize(link.label, "fa") || "لینک فوتر",
    badge: link.target === "_blank" ? "Blank" : "Link",
    kind: "footerLink",
    itemId: link.id,
    draggableKind: "footerLink",
    draggableIndex: idx,
  }));

  return {
    id: "site-root",
    label: "تم و پوسته کلی سایت (Root)",
    badge: layout.theme.defaultAppearance ?? "system",
    kind: "root",
    children: [
      {
        id: "header",
        label: "هدر سایت (Global Header)",
        badge: layout.header.enabled ? (layout.header.sticky ? "Sticky" : "On") : "Off",
        kind: "header",
        children: headerChildren,
      },
      {
        id: "menu-section",
        label: "منو و ناوبری (Navigation)",
        badge: `${menuChildren.length} آیتم`,
        kind: "slot",
        slotKey: "menu",
        children: menuChildren,
      },
      {
        id: "footer",
        label: "فوتر سایت (Global Footer)",
        badge: layout.footer.enabled ? (layout.footer.sticky ? "Sticky" : "On") : "Off",
        kind: "footer",
        children: footerChildren,
      },
      {
        id: "data-mode",
        label: "محیط و ایمنی داده‌ها",
        badge:
          layout.dataEnvironment === "live"
            ? "Live"
            : layout.dataEnvironment === "test"
            ? "Test"
            : "Auto",
        kind: "dataMode",
      },
    ],
  };
}

export function flattenLayers(root: SiteLayoutLayerNode): SiteLayoutLayerNode[] {
  const result: SiteLayoutLayerNode[] = [];
  const visit = (n: SiteLayoutLayerNode) => {
    result.push(n);
    if (n.children) {
      for (const c of n.children) visit(c);
    }
  };
  visit(root);
  return result;
}
