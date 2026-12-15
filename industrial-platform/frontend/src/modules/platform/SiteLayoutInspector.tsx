import { useState } from "react";
import type { PageSummary, Project } from "../../shared/api/types";
import { localize } from "../../shared/i18n";
import type {
  FooterConfig,
  HeaderConfig,
  HeaderKpiWidget,
  HeaderSectionId,
  MenuItemConfig,
  MenuPosition,
  ProjectThemeConfig,
  ResponsiveVisibility,
  SiteLayoutConfig,
  ThemeTogglePlacement,
} from "../../shared/site-layout";
import type { AppearanceMode } from "../../shared/style-engine/parts";
import ui from "../../shared/ui/controls.module.css";
import { TrashIcon } from "../../shared/ui/TrashIcon";
import { MediaPickerModal } from "./MediaLibrary";
import {
  CheckIcon,
  CopyIcon,
  DataEnvIcon,
  PlusIcon,
  SyncIcon,
  ZapIcon,
} from "./SiteLayoutIcons";
import {
  BRAND_PALETTES,
  DEFAULT_HEADER_ORDER,
  HEADER_BLOCK_META,
  LOGO_ICONS,
  PLACEMENT_OPTIONS,
  SITE_THEME_PRESETS,
  textFa,
  type SiteLayoutLayerNode,
  type SiteThemePreset,
} from "./siteLayoutNodes";
import styles from "./SiteLayoutStudio.module.css";

interface Props {
  project: Project;
  layout: SiteLayoutConfig;
  selectedNode: SiteLayoutLayerNode;
  selectedIndex: number;
  totalNodes: number;
  pages: PageSummary[];
  previewMode: AppearanceMode;
  onPreviewModeChange: (mode: AppearanceMode) => void;
  onSelect: (id: string) => void;
  onUpdateLayout: (updater: (prev: SiteLayoutConfig) => SiteLayoutConfig) => void;
  onUpdateHeader: (patch: Partial<HeaderConfig>) => void;
  onUpdateFooter: (patch: Partial<FooterConfig>) => void;
  onUpdateTheme: (patch: Partial<ProjectThemeConfig>) => void;
  onAddMenuItem: () => void;
  onDuplicateMenuItem: (id: string) => void;
  onUpdateMenuItem: (id: string, patch: Partial<MenuItemConfig>) => void;
  onRemoveMenuItem: (id: string) => void;
  onMoveMenuItem: (index: number, delta: -1 | 1) => void;
  onAddHeaderKpi: () => void;
  onDuplicateHeaderKpi: (id: string) => void;
  onUpdateHeaderKpi: (id: string, patch: Partial<HeaderKpiWidget>) => void;
  onRemoveHeaderKpi: (id: string) => void;
  onMoveHeaderKpi: (index: number, delta: -1 | 1) => void;
  onAddFooterLink: () => void;
  onDuplicateFooterLink: (id: string) => void;
  onUpdateFooterLink: (id: string, patch: Partial<MenuItemConfig>) => void;
  onRemoveFooterLink: (id: string) => void;
  onMoveFooterLink: (index: number, delta: -1 | 1) => void;
  onMoveHeaderBlock: (index: number, delta: -1 | 1) => void;
  onTestKpiApi: (kpi: HeaderKpiWidget) => void;
  apiTestResults: Record<string, { loading?: boolean; result?: string; error?: string }>;
  syncingTheme: boolean;
  syncResult: { text: string; error?: boolean } | null;
  onSyncThemeToAllPages: () => void;
  onApplyPreset: (preset: SiteThemePreset) => void;
}

function ResponsiveVisibilityControl({
  value,
  onChange,
}: {
  value?: ResponsiveVisibility;
  onChange: (next: ResponsiveVisibility) => void;
}) {
  const v = value ?? {};
  const toggle = (key: keyof ResponsiveVisibility) => onChange({ ...v, [key]: !v[key] });
  return (
    <div style={{ marginTop: 10 }}>
      <div className={styles.inspectorSectionTitle}>
        <span>نمایش در دستگاه‌ها (RESPONSIVE VISIBILITY)</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
        {(
          [
            { key: "hideOnDesktop", label: "دسکتاپ" },
            { key: "hideOnTablet", label: "تبلت" },
            { key: "hideOnMobile", label: "موبایل" },
          ] as const
        ).map((dev) => {
          const hidden = Boolean(v[dev.key]);
          return (
            <button
              key={dev.key}
              type="button"
              className={`${styles.segmentedChoiceBtn} ${!hidden ? styles.segmentedChoiceBtnActive : ""}`}
              style={{
                border: "1px solid var(--dp-edge)",
                opacity: hidden ? 0.52 : 1,
              }}
              onClick={() => toggle(dev.key)}
              title={hidden ? `در ${dev.label} مخفی است (کلیک برای نمایش)` : `در ${dev.label} نمایش داده می‌شود`}
            >
              {hidden ? `مخفی · ${dev.label}` : dev.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ColorPickerRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
}) {
  return (
    <label className={ui.field}>
      <span className={ui.label}>{label}</span>
      <div className={styles.row}>
        <input
          type="color"
          className={styles.colorSwatchInput}
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#0ea5e9"}
          onChange={(e) => onChange(e.target.value)}
        />
        <input
          className={ui.input}
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </label>
  );
}

export function SiteLayoutInspector({
  project,
  layout,
  selectedNode,
  selectedIndex,
  totalNodes,
  pages,
  previewMode,
  onPreviewModeChange,
  onSelect,
  onUpdateLayout,
  onUpdateHeader,
  onUpdateFooter,
  onUpdateTheme,
  onAddMenuItem,
  onDuplicateMenuItem,
  onUpdateMenuItem,
  onRemoveMenuItem,
  onMoveMenuItem,
  onAddHeaderKpi,
  onDuplicateHeaderKpi,
  onUpdateHeaderKpi,
  onRemoveHeaderKpi,
  onMoveHeaderKpi,
  onAddFooterLink,
  onDuplicateFooterLink,
  onUpdateFooterLink,
  onRemoveFooterLink,
  onMoveFooterLink,
  onMoveHeaderBlock,
  onTestKpiApi,
  apiTestResults,
  syncingTheme,
  syncResult,
  onSyncThemeToAllPages,
  onApplyPreset,
}: Props) {
  const [rightTab, setRightTab] = useState<"style" | "detail">("detail");
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);

  const currentHeaderOrder: HeaderSectionId[] =
    layout.header.headerOrder && layout.header.headerOrder.length > 0
      ? layout.header.headerOrder
      : DEFAULT_HEADER_ORDER;

  const isMenuItem = selectedNode.kind === "menuItem" && selectedNode.itemId;
  const isKpiItem = selectedNode.kind === "kpi" && selectedNode.itemId;
  const isFooterLink = selectedNode.kind === "footerLink" && selectedNode.itemId;

  const activeMenuItem = isMenuItem
    ? layout.header.menu.items.find((m) => m.id === selectedNode.itemId)
    : undefined;
  const activeKpi = isKpiItem
    ? (layout.header.kpiWidgets ?? []).find((k) => k.id === selectedNode.itemId)
    : undefined;
  const activeFooterLink = isFooterLink
    ? (layout.footer.links ?? []).find((f) => f.id === selectedNode.itemId)
    : undefined;

  const canDuplicateOrRemove = Boolean(activeMenuItem || activeKpi || activeFooterLink);

  const handleDuplicate = () => {
    if (activeMenuItem) onDuplicateMenuItem(activeMenuItem.id);
    else if (activeKpi) onDuplicateHeaderKpi(activeKpi.id);
    else if (activeFooterLink) onDuplicateFooterLink(activeFooterLink.id);
  };

  const handleRemove = () => {
    if (activeMenuItem) onRemoveMenuItem(activeMenuItem.id);
    else if (activeKpi) onRemoveHeaderKpi(activeKpi.id);
    else if (activeFooterLink) onRemoveFooterLink(activeFooterLink.id);
  };

  const placementValue: ThemeTogglePlacement =
    layout.header.themeTogglePlacement ?? layout.themeTogglePlacement ?? "header-left";

  const setPlacement = (plc: ThemeTogglePlacement) => {
    onUpdateLayout((prev) => ({
      ...prev,
      themeTogglePlacement: plc,
      header: { ...prev.header, themeTogglePlacement: plc },
      footer: { ...prev.footer, themeTogglePlacement: plc },
    }));
  };

  // Determine logical context section for rendering clean detail vs style panels
  const renderDetailSection = () => {
    // 1. Specific Menu Item
    if (activeMenuItem) {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>تنظیمات لینک و محتوای آیتم منو</span>
            <button
              type="button"
              className={styles.backToParentBtn}
              onClick={() => onSelect("menu-section")}
            >
              کل منو ↑
            </button>
          </div>

          <label className={ui.field}>
            <span className={ui.label}>عنوان آیتم (فارسی):</span>
            <input
              className={ui.input}
              value={textFa(activeMenuItem.label)}
              placeholder="عنوان آیتم منو"
              onChange={(e) =>
                onUpdateMenuItem(activeMenuItem.id, {
                  label: { fa: e.target.value, en: e.target.value },
                })
              }
            />
          </label>

          <label className={ui.field}>
            <span className={ui.label}>نماد یا آیکون آیتم:</span>
            <input
              className={ui.input}
              value={activeMenuItem.icon ?? ""}
              placeholder="مثلاً ⚡ یا کد کوتاه"
              onChange={(e) => onUpdateMenuItem(activeMenuItem.id, { icon: e.target.value })}
            />
          </label>

          <div className={ui.field}>
            <span className={ui.label}>مقصد لینک (صفحه پروژه یا آدرس وب):</span>
            {pages.length > 0 && (
              <select
                className={ui.select}
                style={{ marginBottom: 6 }}
                value={pages.some((p) => p.path === activeMenuItem.link) ? activeMenuItem.link : ""}
                onChange={(e) => {
                  if (e.target.value) onUpdateMenuItem(activeMenuItem.id, { link: e.target.value });
                }}
              >
                <option value="">-- انتخاب از صفحات پروژه --</option>
                {pages.map((p) => (
                  <option key={p.id} value={p.path}>
                    {localize(p.title, "fa")} ({p.path})
                  </option>
                ))}
              </select>
            )}
            <input
              className={ui.input}
              dir="ltr"
              placeholder="/monitoring یا https://..."
              value={activeMenuItem.link}
              onChange={(e) => onUpdateMenuItem(activeMenuItem.id, { link: e.target.value })}
            />
          </div>

          <label className={ui.field}>
            <span className={ui.label}>نحوه باز شدن لینک:</span>
            <select
              className={ui.select}
              value={activeMenuItem.target ?? "_self"}
              onChange={(e) =>
                onUpdateMenuItem(activeMenuItem.id, { target: e.target.value as "_self" | "_blank" })
              }
            >
              <option value="_self">در همین صفحه (_self)</option>
              <option value="_blank">در تب جدید (_blank)</option>
            </select>
          </label>
        </div>
      );
    }

    // 2. Specific KPI Widget
    if (activeKpi) {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>اطلاعات و اتصال داده شاخص KPI</span>
            <button
              type="button"
              className={styles.backToParentBtn}
              onClick={() => onSelect("slot:kpis")}
            >
              لیست شاخص‌ها ↑
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 90px", gap: 8 }}>
            <label className={ui.field}>
              <span className={ui.label}>عنوان شاخص:</span>
              <input
                className={ui.input}
                value={textFa(activeKpi.label)}
                placeholder="مثلاً توان خط ۱"
                onChange={(e) =>
                  onUpdateHeaderKpi(activeKpi.id, {
                    label: { fa: e.target.value, en: e.target.value },
                  })
                }
              />
            </label>
            <label className={ui.field}>
              <span className={ui.label}>نماد:</span>
              <input
                className={ui.input}
                value={activeKpi.icon ?? ""}
                placeholder="⚡"
                onChange={(e) => onUpdateHeaderKpi(activeKpi.id, { icon: e.target.value })}
              />
            </label>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label className={ui.field}>
              <span className={ui.label}>مقدار پیش‌فرض:</span>
              <input
                className={ui.input}
                dir="ltr"
                value={activeKpi.value}
                placeholder="312.4"
                onChange={(e) => onUpdateHeaderKpi(activeKpi.id, { value: e.target.value })}
              />
            </label>
            <label className={ui.field}>
              <span className={ui.label}>واحد اندازه‌گیری:</span>
              <input
                className={ui.input}
                dir="ltr"
                value={activeKpi.unit ?? ""}
                placeholder="kW, Bar, °C"
                onChange={(e) => onUpdateHeaderKpi(activeKpi.id, { unit: e.target.value })}
              />
            </label>
          </div>

          {/* Live Data Connection Box */}
          <div className={styles.dataBindCard}>
            <div className={styles.inspectorSectionTitle} style={{ marginBottom: 6 }}>
              <span style={{ color: "var(--dp-accent-blue)" }}>اتصال داده زنده (Data Source)</span>
            </div>
            <select
              className={ui.select}
              value={activeKpi.dataSourceType || "static"}
              onChange={(e) =>
                onUpdateHeaderKpi(activeKpi.id, {
                  dataSourceType: e.target.value as "static" | "api" | "binding",
                })
              }
            >
              <option value="static">مقدار دستی (Static)</option>
              <option value="api">اتصال به API زنده (REST API)</option>
              <option value="binding">بایندینگ پلتفرم (Live Binding)</option>
            </select>

            {activeKpi.dataSourceType === "api" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: 8 }}>
                  <label className={ui.field}>
                    <span className={ui.label}>روش:</span>
                    <select
                      className={ui.select}
                      value={activeKpi.apiMethod || "GET"}
                      onChange={(e) =>
                        onUpdateHeaderKpi(activeKpi.id, {
                          apiMethod: e.target.value as "GET" | "POST",
                        })
                      }
                    >
                      <option value="GET">GET</option>
                      <option value="POST">POST</option>
                    </select>
                  </label>
                  <label className={ui.field}>
                    <span className={ui.label}>آدرس API:</span>
                    <input
                      className={ui.input}
                      dir="ltr"
                      value={activeKpi.apiUrl ?? ""}
                      placeholder="/api/v1/telemetry/power"
                      onChange={(e) => onUpdateHeaderKpi(activeKpi.id, { apiUrl: e.target.value })}
                    />
                  </label>
                </div>

                <label className={ui.field}>
                  <span className={ui.label}>مسیر JSON (JSONPath):</span>
                  <input
                    className={ui.input}
                    dir="ltr"
                    value={activeKpi.apiJsonPath ?? ""}
                    placeholder="$.value یا data.active_kw"
                    onChange={(e) =>
                      onUpdateHeaderKpi(activeKpi.id, { apiJsonPath: e.target.value })
                    }
                  />
                </label>

                <label className={ui.field}>
                  <span className={ui.label}>بازه بروزرسانی (ثانیه):</span>
                  <input
                    className={ui.input}
                    type="number"
                    min={1}
                    max={3600}
                    dir="ltr"
                    value={activeKpi.apiRefreshSeconds ?? 5}
                    onChange={(e) =>
                      onUpdateHeaderKpi(activeKpi.id, {
                        apiRefreshSeconds: Number(e.target.value) || 5,
                      })
                    }
                  />
                </label>

                <button
                  type="button"
                  className={styles.primaryActionBtn}
                  onClick={() => onTestKpiApi(activeKpi)}
                  disabled={!activeKpi.apiUrl || apiTestResults[activeKpi.id]?.loading}
                >
                  <ZapIcon size={13} />
                  <span>
                    {apiTestResults[activeKpi.id]?.loading
                      ? "در حال فراخوانی…"
                      : "تست زنده اتصال API"}
                  </span>
                </button>
                {apiTestResults[activeKpi.id]?.result && (
                  <span style={{ fontSize: "0.78rem", color: "#10b981", fontWeight: 500 }}>
                    {apiTestResults[activeKpi.id]?.result}
                  </span>
                )}
                {apiTestResults[activeKpi.id]?.error && (
                  <span style={{ fontSize: "0.78rem", color: "#ef4444", fontWeight: 500 }}>
                    {apiTestResults[activeKpi.id]?.error}
                  </span>
                )}
              </div>
            )}

            {activeKpi.dataSourceType === "binding" && (
              <label className={ui.field} style={{ marginTop: 8 }}>
                <span className={ui.label}>شناسه بایندینگ زنده (Binding ID):</span>
                <input
                  className={ui.input}
                  dir="ltr"
                  value={activeKpi.bindingId ?? ""}
                  placeholder="power_signal یا temp_tank"
                  onChange={(e) => onUpdateHeaderKpi(activeKpi.id, { bindingId: e.target.value })}
                />
                <span className={ui.hint}>
                  مقدار این شاخص به صورت بلادرنگ از سوکت داده‌های پلتفرم خوانده می‌شود.
                </span>
              </label>
            )}
          </div>
        </div>
      );
    }

    // 3. Specific Footer Link
    if (activeFooterLink) {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>تنظیمات لینک فوتر</span>
            <button
              type="button"
              className={styles.backToParentBtn}
              onClick={() => onSelect("footer")}
            >
              تنظیمات فوتر ↑
            </button>
          </div>

          <label className={ui.field}>
            <span className={ui.label}>عنوان لینک:</span>
            <input
              className={ui.input}
              value={textFa(activeFooterLink.label)}
              placeholder="عنوان لینک فوتر"
              onChange={(e) =>
                onUpdateFooterLink(activeFooterLink.id, {
                  label: { fa: e.target.value, en: e.target.value },
                })
              }
            />
          </label>

          <div className={ui.field}>
            <span className={ui.label}>مقصد لینک:</span>
            {pages.length > 0 && (
              <select
                className={ui.select}
                style={{ marginBottom: 6 }}
                value={pages.some((p) => p.path === activeFooterLink.link) ? activeFooterLink.link : ""}
                onChange={(e) => {
                  if (e.target.value) onUpdateFooterLink(activeFooterLink.id, { link: e.target.value });
                }}
              >
                <option value="">-- انتخاب از صفحات پروژه --</option>
                {pages.map((p) => (
                  <option key={p.id} value={p.path}>
                    {localize(p.title, "fa")} ({p.path})
                  </option>
                ))}
              </select>
            )}
            <input
              className={ui.input}
              dir="ltr"
              placeholder="/monitoring یا https://..."
              value={activeFooterLink.link}
              onChange={(e) => onUpdateFooterLink(activeFooterLink.id, { link: e.target.value })}
            />
          </div>

          <label className={ui.field}>
            <span className={ui.label}>نحوه باز شدن:</span>
            <select
              className={ui.select}
              value={activeFooterLink.target ?? "_self"}
              onChange={(e) =>
                onUpdateFooterLink(activeFooterLink.id, {
                  target: e.target.value as "_self" | "_blank",
                })
              }
            >
              <option value="_self">در همین صفحه</option>
              <option value="_blank">در تب جدید (_blank)</option>
            </select>
          </label>
        </div>
      );
    }

    // 4. Global Header
    if (selectedNode.id === "header") {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>رفتار و ساختار هدر سراسری</span>
          </div>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.header.enabled}
              onChange={(e) => onUpdateHeader({ enabled: e.target.checked })}
            />
            <span>نمایش هدر سایت</span>
          </label>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.header.shareMainPageHeader !== false}
              onChange={(e) => onUpdateHeader({ shareMainPageHeader: e.target.checked })}
            />
            <span>اشتراک‌گذاری هدر در تمام صفحات پروژه</span>
          </label>

          <label className={ui.field}>
            <span className={ui.label}>منبع و اولویت هدر سایت:</span>
            <select
              className={ui.select}
              value={layout.header.source || "auto"}
              onChange={(e) =>
                onUpdateHeader({ source: e.target.value as "auto" | "standard" | "page-builder" })
              }
            >
              <option value="auto">هوشمند / خودکار (Auto)</option>
              <option value="standard">همیشه هدر استاندارد سایت</option>
              <option value="page-builder">هدر طراحی‌شده در صفحه‌ساز</option>
            </select>
          </label>

          <div className={styles.inspectorSectionTitle} style={{ marginTop: 8 }}>
            <span>ترتیب افقی بخش‌های هدر</span>
          </div>
          <div className={styles.itemList}>
            {currentHeaderOrder.map((blockId, index) => {
              const meta = HEADER_BLOCK_META[blockId];
              return (
                <div
                  key={blockId}
                  className={styles.compactRowCard}
                  onClick={() => onSelect(`slot:${blockId}`)}
                >
                  <span style={{ fontSize: "0.78rem", fontWeight: 500 }}>
                    {index + 1}. {meta.label}
                  </span>
                  <div className={styles.itemCardActions} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className={styles.miniIconBtn}
                      disabled={index === 0}
                      onClick={() => onMoveHeaderBlock(index, -1)}
                      title="انتقال به راست"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={styles.miniIconBtn}
                      disabled={index === currentHeaderOrder.length - 1}
                      onClick={() => onMoveHeaderBlock(index, 1)}
                      title="انتقال به چپ"
                    >
                      ↓
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // 5. Logo Slot
    if (selectedNode.id === "slot:logo") {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>محتوای لوگو و برند صنعتی</span>
          </div>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.header.logo.enabled}
              onChange={(e) =>
                onUpdateHeader({ logo: { ...layout.header.logo, enabled: e.target.checked } })
              }
            />
            <span>نمایش لوگو در هدر</span>
          </label>

          {layout.header.logo.enabled && (
            <>
              <div className={ui.field}>
                <span className={ui.label}>نماد پیش‌فرض لوگو:</span>
                <div className={styles.iconPickGrid}>
                  {LOGO_ICONS.map((ico) => (
                    <button
                      key={ico}
                      type="button"
                      className={`${styles.iconBtn} ${
                        layout.header.logo.icon === ico ? styles.iconBtnActive : ""
                      }`}
                      onClick={() =>
                        onUpdateHeader({
                          logo: { ...layout.header.logo, icon: ico, imageUrl: "" },
                        })
                      }
                    >
                      {ico}
                    </button>
                  ))}
                </div>
              </div>

              <label className={ui.field}>
                <span className={ui.label}>آدرس تصویر لوگو (URL):</span>
                <div className={styles.row}>
                  <input
                    className={ui.input}
                    dir="ltr"
                    placeholder="https://.../logo.png"
                    value={layout.header.logo.imageUrl ?? ""}
                    onChange={(e) =>
                      onUpdateHeader({ logo: { ...layout.header.logo, imageUrl: e.target.value } })
                    }
                  />
                  <button
                    type="button"
                    className={ui.button}
                    style={{ whiteSpace: "nowrap" }}
                    onClick={() => setMediaPickerOpen(true)}
                  >
                    گالری / آپلود
                  </button>
                </div>
              </label>

              <label className={ui.field}>
                <span className={ui.label}>عنوان برند / پروژه:</span>
                <input
                  className={ui.input}
                  value={textFa(layout.header.logo.title)}
                  placeholder="مثلاً پلتفرم صنعتی فولاد"
                  onChange={(e) =>
                    onUpdateHeader({
                      logo: {
                        ...layout.header.logo,
                        title: { fa: e.target.value, en: e.target.value },
                      },
                    })
                  }
                />
              </label>

              <label className={ui.field}>
                <span className={ui.label}>زیرعنوان / شعار:</span>
                <input
                  className={ui.input}
                  value={textFa(layout.header.logo.subtitle)}
                  placeholder="سامانه تله‌متری و مانیتورینگ"
                  onChange={(e) =>
                    onUpdateHeader({
                      logo: {
                        ...layout.header.logo,
                        subtitle: { fa: e.target.value, en: e.target.value },
                      },
                    })
                  }
                />
              </label>

              <label className={styles.toggleLabel}>
                <input
                  type="checkbox"
                  checked={layout.header.logo.showSubtitle !== false}
                  onChange={(e) =>
                    onUpdateHeader({
                      logo: { ...layout.header.logo, showSubtitle: e.target.checked },
                    })
                  }
                />
                <span>نمایش زیرعنوان زیر نام برند</span>
              </label>
            </>
          )}
        </div>
      );
    }

    // 6. Status Badge Slot
    if (selectedNode.id === "slot:extra") {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>تنظیمات نشانگر وضعیت (Status Badge)</span>
          </div>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.header.extraText.enabled}
              onChange={(e) =>
                onUpdateHeader({
                  extraText: { ...layout.header.extraText, enabled: e.target.checked },
                })
              }
            />
            <span>نمایش نشانگر وضعیت در هدر</span>
          </label>

          {layout.header.extraText.enabled && (
            <label className={ui.field}>
              <span className={ui.label}>متن نشانگر:</span>
              <input
                className={ui.input}
                value={textFa(layout.header.extraText.text)}
                onChange={(e) =>
                  onUpdateHeader({
                    extraText: {
                      ...layout.header.extraText,
                      text: { fa: e.target.value, en: e.target.value },
                    },
                  })
                }
              />
            </label>
          )}
        </div>
      );
    }

    // 7. Theme Toggle Placement Slot
    if (selectedNode.id === "slot:themeToggle") {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>موقعیت دکمه تغییر تم روز و شب</span>
          </div>
          <div className={styles.placementStack}>
            {PLACEMENT_OPTIONS.map((opt) => {
              const isSelected = placementValue === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`${styles.placementCard} ${
                    isSelected ? styles.placementCardActive : ""
                  }`}
                  onClick={() => setPlacement(opt.id)}
                >
                  <div className={styles.placementCardTop}>
                    <span className={styles.placementCardTitle}>{opt.title}</span>
                    {isSelected && <CheckIcon size={14} />}
                  </div>
                  <span className={styles.placementCardDesc}>{opt.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // 8. KPI Group Slot
    if (selectedNode.id === "slot:kpis") {
      const kpis = layout.header.kpiWidgets ?? [];
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>شاخص‌های تله‌متری هدر ({kpis.length})</span>
            <button type="button" className={styles.inlineAddBtn} onClick={onAddHeaderKpi}>
              <PlusIcon size={12} />
              <span>افزودن</span>
            </button>
          </div>

          {kpis.length === 0 ? (
            <div className={ui.hint} style={{ padding: 12, textAlign: "center" }}>
              هنوز هیچ شاخصی تعریف نشده است. روی «افزودن» کلیک کنید.
            </div>
          ) : (
            <div className={styles.itemList}>
              {kpis.map((kpi, idx) => (
                <div
                  key={kpi.id}
                  className={styles.compactRowCard}
                  onClick={() => onSelect(`kpi:${kpi.id}`)}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>
                      {textFa(kpi.label) || "شاخص KPI"}
                    </span>
                    <span style={{ fontSize: "0.7rem", color: "var(--dp-ink-3)" }} dir="ltr">
                      {kpi.value} {kpi.unit ?? ""} · {kpi.dataSourceType ?? "static"}
                    </span>
                  </div>
                  <div className={styles.itemCardActions} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className={styles.miniIconBtn}
                      disabled={idx === 0}
                      onClick={() => onMoveHeaderKpi(idx, -1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={styles.miniIconBtn}
                      disabled={idx === kpis.length - 1}
                      onClick={() => onMoveHeaderKpi(idx, 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className={styles.miniIconBtn}
                      onClick={() => onRemoveHeaderKpi(kpi.id)}
                    >
                      <TrashIcon size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    // 9. Navigation Menu Section
    if (selectedNode.id === "menu-section" || selectedNode.id === "slot:menu") {
      const items = layout.header.menu.items;
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>ناوبری و آیتم‌های منو ({items.length})</span>
            <button type="button" className={styles.inlineAddBtn} onClick={onAddMenuItem}>
              <PlusIcon size={12} />
              <span>افزودن آیتم</span>
            </button>
          </div>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.header.menu.enabled}
              onChange={(e) =>
                onUpdateHeader({ menu: { ...layout.header.menu, enabled: e.target.checked } })
              }
            />
            <span>نمایش منوی ناوبری</span>
          </label>

          <div className={styles.itemList} style={{ marginTop: 4 }}>
            {items.map((item, idx) => (
              <div
                key={item.id}
                className={styles.compactRowCard}
                onClick={() => onSelect(`menu:${item.id}`)}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>
                    {localize(item.label, "fa")}
                  </span>
                  <span style={{ fontSize: "0.7rem", color: "var(--dp-ink-3)" }} dir="ltr">
                    {item.link}
                  </span>
                </div>
                <div className={styles.itemCardActions} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className={styles.miniIconBtn}
                    disabled={idx === 0}
                    onClick={() => onMoveMenuItem(idx, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={styles.miniIconBtn}
                    disabled={idx === items.length - 1}
                    onClick={() => onMoveMenuItem(idx, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={styles.miniIconBtn}
                    onClick={() => onRemoveMenuItem(item.id)}
                  >
                    <TrashIcon size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 10. Footer Section
    if (selectedNode.id === "footer") {
      const links = layout.footer.links ?? [];
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>محتوا و لینک‌های فوتر</span>
            <button type="button" className={styles.inlineAddBtn} onClick={onAddFooterLink}>
              <PlusIcon size={12} />
              <span>لینک جدید</span>
            </button>
          </div>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.footer.enabled}
              onChange={(e) => onUpdateFooter({ enabled: e.target.checked })}
            />
            <span>نمایش فوتر در پایین سایت</span>
          </label>

          <label className={ui.field}>
            <span className={ui.label}>متن کپی‌رایت:</span>
            <input
              className={ui.input}
              value={textFa(layout.footer.copyright)}
              onChange={(e) =>
                onUpdateFooter({ copyright: { fa: e.target.value, en: e.target.value } })
              }
            />
          </label>

          <label className={ui.field}>
            <span className={ui.label}>شرح درباره سیستم:</span>
            <textarea
              className={ui.textarea}
              rows={3}
              value={textFa(layout.footer.aboutText)}
              onChange={(e) =>
                onUpdateFooter({ aboutText: { fa: e.target.value, en: e.target.value } })
              }
            />
          </label>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.footer.showStatusIndicator}
              onChange={(e) => onUpdateFooter({ showStatusIndicator: e.target.checked })}
            />
            <span>نمایش نشانگر وضعیت سرویس</span>
          </label>

          {layout.footer.showStatusIndicator && (
            <label className={ui.field}>
              <span className={ui.label}>متن وضعیت سرویس:</span>
              <input
                className={ui.input}
                value={textFa(layout.footer.statusText)}
                onChange={(e) =>
                  onUpdateFooter({ statusText: { fa: e.target.value, en: e.target.value } })
                }
              />
            </label>
          )}

          <div className={styles.inspectorSectionTitle} style={{ marginTop: 8 }}>
            <span>لینک‌های دسترسی سریع ({links.length})</span>
          </div>
          <div className={styles.itemList}>
            {links.map((link, idx) => (
              <div
                key={link.id}
                className={styles.compactRowCard}
                onClick={() => onSelect(`footerLink:${link.id}`)}
              >
                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>
                    {localize(link.label, "fa")}
                  </span>
                  <span style={{ fontSize: "0.7rem", color: "var(--dp-ink-3)" }} dir="ltr">
                    {link.link}
                  </span>
                </div>
                <div className={styles.itemCardActions} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className={styles.miniIconBtn}
                    disabled={idx === 0}
                    onClick={() => onMoveFooterLink(idx, -1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={styles.miniIconBtn}
                    disabled={idx === links.length - 1}
                    onClick={() => onMoveFooterLink(idx, 1)}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={styles.miniIconBtn}
                    onClick={() => onRemoveFooterLink(link.id)}
                  >
                    <TrashIcon size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    // 11. Data Environment Mode
    if (selectedNode.id === "data-mode") {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>محیط و ایمنی داده‌های پروژه</span>
          </div>
          <p className={ui.hint} style={{ margin: 0, lineHeight: 1.55 }}>
            تفکیک داده‌های شبیه‌سازی‌شده (Test) از داده‌های عملیاتی نیروگاه (Live SCADA) برای تمام صفحات پروژه:
          </p>

          {(
            [
              {
                id: "auto",
                title: "تشخیص خودکار (Auto-Detect)",
                desc: "بر اساس منابع داده فعال هر صفحه تشخیص داده می‌شود.",
                accent: "var(--dp-accent-blue)",
              },
              {
                id: "test",
                title: "حالت آزمایشی / تستی (Test Mode)",
                desc: "نمایش برچسب تستی در هدر و بنر هشدار روی صفحات.",
                accent: "#f59e0b",
              },
              {
                id: "live",
                title: "عملیاتی زنده (Live SCADA)",
                desc: "داده‌های پروژه به عنوان مقادیر معتبر واقعی تلقی می‌شوند.",
                accent: "#10b981",
              },
            ] as const
          ).map((env) => {
            const isSelected = (layout.dataEnvironment ?? "auto") === env.id;
            return (
              <button
                key={env.id}
                type="button"
                className={`${styles.placementCard} ${isSelected ? styles.placementCardActive : ""}`}
                style={isSelected ? { borderColor: env.accent } : undefined}
                onClick={() =>
                  onUpdateLayout((prev) => ({ ...prev, dataEnvironment: env.id }))
                }
              >
                <div className={styles.placementCardTop}>
                  <span className={styles.placementCardTitle} style={isSelected ? { color: env.accent } : undefined}>
                    <DataEnvIcon size={13} />
                    <span>{env.title}</span>
                  </span>
                  {isSelected && <CheckIcon size={14} />}
                </div>
                <span className={styles.placementCardDesc}>{env.desc}</span>
              </button>
            );
          })}

          <label className={styles.toggleLabel} style={{ marginTop: 6 }}>
            <input
              type="checkbox"
              checked={layout.showDataModeBadge ?? true}
              onChange={(e) =>
                onUpdateLayout((prev) => ({ ...prev, showDataModeBadge: e.target.checked }))
              }
            />
            <span>نمایش بج وضعیت داده‌ها در هدر سایت</span>
          </label>
        </div>
      );
    }

    // 12. Default / Root: Global Theme & Sync
    return (
      <div className={styles.inspectorSectionStack}>
        <div className={styles.inspectorSectionTitle}>
          <span>تنظیمات کلی و همگام‌سازی قالب ({project.name})</span>
        </div>

        <div>
          <div className={styles.inspectorSectionTitle}>
            <span>حالت پیش‌فرض نمایش (DEFAULT APPEARANCE)</span>
          </div>
          <div className={styles.segmentedChoiceGroup}>
            {(
              [
                { id: "night", label: "شب" },
                { id: "day", label: "روز" },
                { id: "system", label: "خودکار" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`${styles.segmentedChoiceBtn} ${
                  (layout.theme.defaultAppearance ?? "system") === opt.id
                    ? styles.segmentedChoiceBtnActive
                    : ""
                }`}
                onClick={() => onUpdateTheme({ defaultAppearance: opt.id })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <label className={styles.toggleLabel}>
          <input
            type="checkbox"
            checked={layout.showDataModeBadge ?? true}
            onChange={(e) =>
              onUpdateLayout((prev) => ({ ...prev, showDataModeBadge: e.target.checked }))
            }
          />
          <span>نمایش نشانگر محیط داده‌ها (تستی / واقعی) در هدر</span>
        </label>

        <div className={styles.dataBindCard}>
          <div className={styles.inspectorSectionTitle} style={{ marginBottom: 4 }}>
            <span style={{ color: "var(--dp-accent-blue)" }}>همگام‌سازی سراسری برگه‌ها</span>
          </div>
          <p className={ui.hint} style={{ margin: "0 0 10px", lineHeight: 1.55 }}>
            اعمال رنگ برند، سطوح شب/روز و تنظیمات قالب کلی روی تمام صفحات ساخته‌شده در پروژه.
          </p>
          <button
            type="button"
            className={styles.primaryActionBtn}
            disabled={syncingTheme}
            onClick={onSyncThemeToAllPages}
          >
            <SyncIcon size={13} />
            <span>
              {syncingTheme ? "در حال همگام‌سازی برگه‌ها…" : "همگام‌سازی تم روی تمام صفحات"}
            </span>
          </button>
          {syncResult && (
            <div
              style={{
                marginTop: 8,
                fontSize: "0.78rem",
                color: syncResult.error ? "#ef4444" : "#10b981",
                fontWeight: 600,
              }}
            >
              {syncResult.text}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderStyleSection = () => {
    // 1. Style for Header or Logo or Badge or KPI
    if (selectedNode.id === "header") {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>ظاهر و چسبندگی هدر (HEADER STYLE)</span>
          </div>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.header.sticky}
              onChange={(e) => onUpdateHeader({ sticky: e.target.checked })}
            />
            <span>هدر چسبنده در بالا (Sticky)</span>
          </label>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.header.blur}
              onChange={(e) => onUpdateHeader({ blur: e.target.checked })}
            />
            <span>افکت شیشه‌ای مات (Glassmorphism Blur)</span>
          </label>

          <div>
            <div className={styles.inspectorSectionTitle}>
              <span>تراکم و ارتفاع هدر (DENSITY)</span>
            </div>
            <div className={styles.segmentedChoiceGroup}>
              {(
                [
                  { id: "compact", label: "فشرده" },
                  { id: "normal", label: "استاندارد" },
                  { id: "spacious", label: "جادار" },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    (layout.header.density || "normal") === d.id
                      ? styles.segmentedChoiceBtnActive
                      : ""
                  }`}
                  onClick={() => onUpdateHeader({ density: d.id })}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className={styles.inspectorSectionTitle}>
              <span>نمای چیپ‌های KPI در هدر</span>
            </div>
            <div className={styles.segmentedChoiceGroup}>
              {(
                [
                  { id: "inline", label: "خطی" },
                  { id: "stacked", label: "پشته‌ای" },
                  { id: "card", label: "کارتی" },
                ] as const
              ).map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    (layout.header.kpiLayout || "inline") === k.id
                      ? styles.segmentedChoiceBtnActive
                      : ""
                  }`}
                  onClick={() => onUpdateHeader({ kpiLayout: k.id })}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (selectedNode.id === "slot:logo") {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>ابعاد و چیدمان لوگو (LOGO STYLE)</span>
          </div>

          <div>
            <div className={styles.inspectorSectionTitle}><span>اندازه</span></div>
            <div className={styles.segmentedChoiceGroup}>
              {(
                [
                  { id: "sm", label: "کوچک (32px)" },
                  { id: "md", label: "متوسط (40px)" },
                  { id: "lg", label: "بزرگ (48px)" },
                ] as const
              ).map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    layout.header.logo.size === sz.id ? styles.segmentedChoiceBtnActive : ""
                  }`}
                  onClick={() =>
                    onUpdateHeader({ logo: { ...layout.header.logo, size: sz.id } })
                  }
                >
                  {sz.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className={styles.inspectorSectionTitle}><span>جهت قرارگیری (LAYOUT)</span></div>
            <div className={styles.choiceGrid2}>
              {(
                [
                  { id: "row", label: "افقی" },
                  { id: "column", label: "عمودی" },
                  { id: "row-reverse", label: "افقی معکوس" },
                  { id: "column-reverse", label: "عمودی معکوس" },
                ] as const
              ).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    (layout.header.logo.layout || "row") === l.id
                      ? styles.segmentedChoiceBtnActive
                      : ""
                  }`}
                  onClick={() =>
                    onUpdateHeader({ logo: { ...layout.header.logo, layout: l.id } })
                  }
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className={styles.inspectorSectionTitle}><span>تراز (ALIGNMENT)</span></div>
            <div className={styles.segmentedChoiceGroup}>
              {(
                [
                  { id: "start", label: "شروع" },
                  { id: "center", label: "وسط" },
                  { id: "end", label: "پایان" },
                ] as const
              ).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    (layout.header.logo.align || "center") === a.id
                      ? styles.segmentedChoiceBtnActive
                      : ""
                  }`}
                  onClick={() =>
                    onUpdateHeader({ logo: { ...layout.header.logo, align: a.id } })
                  }
                >
                  {a.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className={styles.inspectorSectionTitle}><span>فاصله (GAP)</span></div>
            <div className={styles.segmentedChoiceGroup}>
              {(
                [
                  { id: "sm", label: "کم" },
                  { id: "md", label: "متوسط" },
                  { id: "lg", label: "زیاد" },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    (layout.header.logo.gap || "md") === g.id
                      ? styles.segmentedChoiceBtnActive
                      : ""
                  }`}
                  onClick={() =>
                    onUpdateHeader({ logo: { ...layout.header.logo, gap: g.id } })
                  }
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    if (selectedNode.id === "slot:extra") {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>رنگ و استایل نشانگر وضعیت (BADGE STYLE)</span>
          </div>
          <div className={styles.segmentedChoiceGroup}>
            {(
              [
                { id: "success", label: "سبز آنلاین" },
                { id: "info", label: "آبی اطلاعات" },
                { id: "warning", label: "زرد هشدار" },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                className={`${styles.segmentedChoiceBtn} ${
                  layout.header.extraText.badgeStyle === st.id
                    ? styles.segmentedChoiceBtnActive
                    : ""
                }`}
                onClick={() =>
                  onUpdateHeader({
                    extraText: { ...layout.header.extraText, badgeStyle: st.id },
                  })
                }
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (activeKpi) {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>وضعیت رنگی شاخص KPI (STATUS COLOR)</span>
          </div>
          <div className={styles.segmentedChoiceGroup}>
            {(
              [
                { id: "good", label: "سبز (نرمال)" },
                { id: "warn", label: "زرد (هشدار)" },
                { id: "crit", label: "قرمز (بحرانی)" },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                className={`${styles.segmentedChoiceBtn} ${
                  (activeKpi.status ?? "good") === st.id ? styles.segmentedChoiceBtnActive : ""
                }`}
                onClick={() => onUpdateHeaderKpi(activeKpi.id, { status: st.id })}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className={styles.inspectorSectionTitle} style={{ marginTop: 8 }}>
            <span>فرمت کلی چیپ‌های KPI در هدر</span>
          </div>
          <div className={styles.segmentedChoiceGroup}>
            {(
              [
                { id: "inline", label: "خطی" },
                { id: "stacked", label: "پشته‌ای" },
                { id: "card", label: "کارتی" },
              ] as const
            ).map((k) => (
              <button
                key={k.id}
                type="button"
                className={`${styles.segmentedChoiceBtn} ${
                  (layout.header.kpiLayout || "inline") === k.id
                    ? styles.segmentedChoiceBtnActive
                    : ""
                }`}
                onClick={() => onUpdateHeader({ kpiLayout: k.id })}
              >
                {k.label}
              </button>
            ))}
          </div>

          <ResponsiveVisibilityControl
            value={activeKpi.responsive}
            onChange={(responsive) => onUpdateHeaderKpi(activeKpi.id, { responsive })}
          />
        </div>
      );
    }

    if (activeMenuItem) {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>استایل نمایش آیتم منو</span>
          </div>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={Boolean(activeMenuItem.isButton)}
              onChange={(e) =>
                onUpdateMenuItem(activeMenuItem.id, { isButton: e.target.checked })
              }
            />
            <span>نمایش به صورت دکمه شاخص (CTA Button)</span>
          </label>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.header.menu.showIcons !== false}
              onChange={(e) =>
                onUpdateHeader({ menu: { ...layout.header.menu, showIcons: e.target.checked } })
              }
            />
            <span>نمایش نماد و آیکون در آیتم‌های منو</span>
          </label>
        </div>
      );
    }

    if (selectedNode.id === "menu-section" || selectedNode.id === "slot:menu") {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>چیدمان و ظاهر منوی ناوبری (MENU STYLE)</span>
          </div>

          <label className={ui.field}>
            <span className={ui.label}>موقعیت منو در صفحه:</span>
            <select
              className={ui.select}
              value={layout.header.menu.position}
              onChange={(e) =>
                onUpdateHeader({
                  menu: { ...layout.header.menu, position: e.target.value as MenuPosition },
                })
              }
            >
              <option value="left">سمت چپ هدر</option>
              <option value="right">سمت راست کنار لوگو</option>
              <option value="bottom">نوار پایین هدر (Sub-Bar)</option>
            </select>
          </label>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.header.menu.hamburger}
              onChange={(e) =>
                onUpdateHeader({ menu: { ...layout.header.menu, hamburger: e.target.checked } })
              }
            />
            <span>منوی همبرگری (Slide Drawer)</span>
          </label>

          {layout.header.menu.hamburger && (
            <div className={styles.segmentedChoiceGroup}>
              {(["right", "left"] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    layout.header.menu.hamburgerSide === side
                      ? styles.segmentedChoiceBtnActive
                      : ""
                  }`}
                  onClick={() =>
                    onUpdateHeader({ menu: { ...layout.header.menu, hamburgerSide: side } })
                  }
                >
                  {side === "right" ? "باز شدن از راست" : "باز شدن از چپ"}
                </button>
              ))}
            </div>
          )}

          <div>
            <div className={styles.inspectorSectionTitle}><span>چیدمان آیتم‌ها</span></div>
            <div className={styles.segmentedChoiceGroup}>
              {(
                [
                  { id: "row", label: "افقی" },
                  { id: "column", label: "عمودی" },
                  { id: "row-reverse", label: "معکوس" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    (layout.header.menu.itemLayout || "row") === m.id
                      ? styles.segmentedChoiceBtnActive
                      : ""
                  }`}
                  onClick={() =>
                    onUpdateHeader({ menu: { ...layout.header.menu, itemLayout: m.id } })
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className={styles.inspectorSectionTitle}><span>فاصله بین آیتم‌ها</span></div>
            <div className={styles.segmentedChoiceGroup}>
              {(
                [
                  { id: "sm", label: "کم (4px)" },
                  { id: "md", label: "متوسط (8px)" },
                  { id: "lg", label: "زیاد (14px)" },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    (layout.header.menu.gap || "md") === g.id
                      ? styles.segmentedChoiceBtnActive
                      : ""
                  }`}
                  onClick={() => onUpdateHeader({ menu: { ...layout.header.menu, gap: g.id } })}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.header.menu.showIcons !== false}
              onChange={(e) =>
                onUpdateHeader({ menu: { ...layout.header.menu, showIcons: e.target.checked } })
              }
            />
            <span>نمایش آیکون در آیتم‌ها</span>
          </label>
        </div>
      );
    }

    if (selectedNode.id === "footer" || activeFooterLink) {
      return (
        <div className={styles.inspectorSectionStack}>
          <div className={styles.inspectorSectionTitle}>
            <span>چیدمان و ظاهر فوتر (FOOTER STYLE)</span>
          </div>

          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={layout.footer.sticky}
              onChange={(e) => onUpdateFooter({ sticky: e.target.checked })}
            />
            <span>فوتر چسبنده در پایین پنجره (Sticky Footer)</span>
          </label>

          <div>
            <div className={styles.inspectorSectionTitle}><span>ساختار ستون‌ها</span></div>
            <div className={styles.segmentedChoiceGroup}>
              {(
                [
                  { id: "3-col", label: "۳ ستونه" },
                  { id: "2-col", label: "۲ ستونه" },
                  { id: "stacked", label: "تک‌ستونه" },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    (layout.footer.columnsLayout || "3-col") === c.id
                      ? styles.segmentedChoiceBtnActive
                      : ""
                  }`}
                  onClick={() => onUpdateFooter({ columnsLayout: c.id })}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className={styles.inspectorSectionTitle}><span>چیدمان پیوندها</span></div>
            <div className={styles.segmentedChoiceGroup}>
              {(
                [
                  { id: "column", label: "عمودی" },
                  { id: "row", label: "افقی" },
                  { id: "grid", label: "شبکه ۲ ستونه" },
                ] as const
              ).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className={`${styles.segmentedChoiceBtn} ${
                    (layout.footer.linksLayout || "column") === l.id
                      ? styles.segmentedChoiceBtnActive
                      : ""
                  }`}
                  onClick={() => onUpdateFooter({ linksLayout: l.id })}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }

    // Global Theme Style (Site Root / Theme / Data Mode / Fallback)
    return (
      <div className={styles.inspectorSectionStack}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span className={styles.inspectorSubtitle}>حالت رنگی پیش‌نمایش:</span>
          <button
            type="button"
            className={styles.segmentedChoiceBtn}
            style={{ width: "auto", padding: "3px 10px", border: "1px solid var(--dp-edge)" }}
            onClick={() => onPreviewModeChange(previewMode === "night" ? "day" : "night")}
          >
            {previewMode === "night" ? "حالت شب" : "حالت روز"}
          </button>
        </div>

        {/* ---- THEME PRESETS (COLLAPSIBLE ACCORDION) ---- */}
        <div className={`t-acc ${styles.presetAccordion}`} data-open={presetsOpen ? "true" : "false"}>
          <button
            type="button"
            className={styles.presetAccordionTrigger}
            onClick={() => setPresetsOpen((v) => !v)}
            aria-expanded={presetsOpen}
          >
            <span className={styles.presetAccordionTitleWrap}>
              <span
                className={styles.presetAccordionDot}
                style={{ background: layout.theme.brandColor }}
              />
              <span>پیش‌تنظیم‌های تم آماده (Theme Presets)</span>
            </span>
            <span className={styles.presetAccordionMeta}>
              <span className={styles.presetAccordionCount}>
                {SITE_THEME_PRESETS.find(
                  (p) =>
                    layout.theme.brandColor.toLowerCase() === p.theme.brandColor.toLowerCase() &&
                    layout.theme.borderRadius === p.theme.borderRadius,
                )?.name ?? `${SITE_THEME_PRESETS.length} تم`}
              </span>
              <svg
                className="t-acc-chevron"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </span>
          </button>
          <div className="t-acc-panel">
            <div className={`t-acc-panel-inner ${styles.presetAccordionBody}`}>
              <div className={styles.presetGrid}>
                {SITE_THEME_PRESETS.map((preset) => {
                  const isActive =
                    layout.theme.brandColor.toLowerCase() === preset.theme.brandColor.toLowerCase() &&
                    layout.theme.borderRadius === preset.theme.borderRadius;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`${styles.presetCard} ${isActive ? styles.presetCardActive : ""}`}
                      onClick={() => onApplyPreset(preset)}
                      title={preset.description}
                    >
                      <span
                        className={styles.presetSwatch}
                        style={{ background: preset.accentHex }}
                      />
                      <div className={styles.presetInfo}>
                        <div className={styles.presetName}>{preset.name}</div>
                        <div className={styles.presetDesc}>{preset.description}</div>
                      </div>
                      {isActive && (
                        <span className={styles.presetActiveCheck}>
                          <CheckIcon size={13} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className={styles.inspectorSectionTitle}>
            <span>رنگ اصلی برند (PRIMARY BRAND COLOR)</span>
            <span className={styles.inspectorSectionBadge} dir="ltr">{layout.theme.brandColor}</span>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {BRAND_PALETTES.map((p) => (
              <button
                key={p.hex}
                type="button"
                className={styles.paletteChipBtn}
                style={{
                  background: p.hex,
                  border:
                    layout.theme.brandColor.toLowerCase() === p.hex.toLowerCase()
                      ? "2px solid #ffffff"
                      : "1px solid rgba(255,255,255,0.2)",
                }}
                onClick={() => onUpdateTheme({ brandColor: p.hex })}
                title={p.name}
              >
                {p.name}
              </button>
            ))}
          </div>
          <ColorPickerRow
            label="کد رنگ دلخواه برند"
            value={layout.theme.brandColor}
            onChange={(val) => onUpdateTheme({ brandColor: val })}
          />
        </div>

        <div>
          <div className={styles.inspectorSectionTitle}>
            <span>استایل گردی گوشه‌ها (BORDER RADIUS)</span>
          </div>
          <div className={styles.segmentedChoiceGroup}>
            {(["sm", "md", "lg", "full"] as const).map((r) => (
              <button
                key={r}
                type="button"
                className={`${styles.segmentedChoiceBtn} ${
                  layout.theme.borderRadius === r ? styles.segmentedChoiceBtnActive : ""
                }`}
                onClick={() => onUpdateTheme({ borderRadius: r })}
              >
                {r === "sm" ? "تیز" : r === "md" ? "معمولی" : r === "lg" ? "گرد" : "کپسولی"}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className={styles.inspectorSectionTitle}>
            <span>رنگ‌های حالت شب (NIGHT PALETTE)</span>
          </div>
          <ColorPickerRow
            label="پس‌زمینه اصلی (Surface Base)"
            value={layout.theme.night.surfaceBase}
            onChange={(val) =>
              onUpdateTheme({ night: { ...layout.theme.night, surfaceBase: val } })
            }
          />
          <ColorPickerRow
            label="سطح کارت‌ها و هدر (Surface Raised)"
            value={layout.theme.night.surfaceRaised}
            onChange={(val) =>
              onUpdateTheme({ night: { ...layout.theme.night, surfaceRaised: val } })
            }
          />
        </div>

        <div>
          <div className={styles.inspectorSectionTitle}>
            <span>رنگ‌های حالت روز (DAY PALETTE)</span>
          </div>
          <ColorPickerRow
            label="پس‌زمینه اصلی (Surface Base)"
            value={layout.theme.day.surfaceBase}
            onChange={(val) =>
              onUpdateTheme({ day: { ...layout.theme.day, surfaceBase: val } })
            }
          />
          <ColorPickerRow
            label="سطح کارت‌ها و هدر (Surface Raised)"
            value={layout.theme.day.surfaceRaised}
            onChange={(val) =>
              onUpdateTheme({ day: { ...layout.theme.day, surfaceRaised: val } })
            }
          />
        </div>
      </div>
    );
  };

  return (
    <div className={styles.rightPanel}>
      {/* Segmented Pill Toggle: Style vs component detail */}
      <div className={styles.segmentedTabContainer}>
        <div className={styles.segmentedTabTrack} role="tablist">
          <button
            type="button"
            className={`${styles.segmentedTabBtn} ${
              rightTab === "style" ? styles.segmentedTabBtnActive : ""
            }`}
            onClick={() => setRightTab("style")}
            role="tab"
            aria-selected={rightTab === "style"}
          >
            Style
          </button>
          <button
            type="button"
            className={`${styles.segmentedTabBtn} ${
              rightTab === "detail" ? styles.segmentedTabBtnActive : ""
            }`}
            onClick={() => setRightTab("detail")}
            role="tab"
            aria-selected={rightTab === "detail"}
          >
            component detail
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className={styles.inspectorBody}>
        <div className={styles.inspectorSubtitle}>
          Changes this block only. Block {selectedIndex} of {totalNodes} in site layout.
        </div>

        <div className={styles.inspectorHeader}>
          <span className={styles.inspectorTitle}>{selectedNode.label}</span>
          {canDuplicateOrRemove && (
            <div className={styles.inspectorActions}>
              <button
                type="button"
                className={styles.inspectorActionBtn}
                onClick={handleDuplicate}
                title="تکثیر این آیتم"
                aria-label="تکثیر"
              >
                <CopyIcon size={14} />
              </button>
              <button
                type="button"
                className={styles.inspectorActionBtn}
                onClick={handleRemove}
                title="حذف این آیتم"
                aria-label="حذف"
              >
                <TrashIcon size={14} />
              </button>
            </div>
          )}
        </div>

        {rightTab === "detail" ? renderDetailSection() : renderStyleSection()}

        {activeMenuItem && (
          <ResponsiveVisibilityControl
            value={activeMenuItem.responsive}
            onChange={(responsive) => onUpdateMenuItem(activeMenuItem.id, { responsive })}
          />
        )}

        {selectedNode.kind === "slot" && selectedNode.slotKey && (
          <ResponsiveVisibilityControl
            value={layout.header.sectionVisibility?.[selectedNode.slotKey]}
            onChange={(vis) =>
              onUpdateHeader({
                sectionVisibility: {
                  ...(layout.header.sectionVisibility ?? {}),
                  [selectedNode.slotKey!]: vis,
                },
              })
            }
          />
        )}
      </div>

      <MediaPickerModal
        open={mediaPickerOpen}
        project={project}
        defaultKind="all"
        onSelect={(asset) => {
          onUpdateHeader({ logo: { ...layout.header.logo, imageUrl: asset.url } });
        }}
        onClose={() => setMediaPickerOpen(false)}
      />
    </div>
  );
}
