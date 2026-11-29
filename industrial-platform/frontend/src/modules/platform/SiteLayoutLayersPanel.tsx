import { useMemo, useState, type DragEvent } from "react";
import type { SiteLayoutConfig } from "../../shared/site-layout";
import {
  BellBadgeIcon,
  DataEnvIcon,
  FooterIcon,
  HeaderIcon,
  KpiSignalIcon,
  LinkIcon,
  LogoBrandIcon,
  MenuIcon,
  PaletteIcon,
  PlusIcon,
  SunIcon,
} from "./SiteLayoutIcons";
import {
  BRAND_PALETTES,
  buildSiteLayoutTree,
  flattenLayers,
  type SiteLayoutLayerNode,
} from "./siteLayoutNodes";
import styles from "./SiteLayoutStudio.module.css";

interface Props {
  layout: SiteLayoutConfig;
  selectedId: string;
  onSelect: (id: string) => void;
  onAddMenuItem: () => void;
  onAddHeaderKpi: () => void;
  onAddFooterLink: () => void;
  onReorderHeaderBlock: (fromIdx: number, toIdx: number) => void;
  onReorderMenuItem: (fromIdx: number, toIdx: number) => void;
  onReorderHeaderKpi: (fromIdx: number, toIdx: number) => void;
  onReorderFooterLink: (fromIdx: number, toIdx: number) => void;
  onQuickBrandColor: (hex: string) => void;
  onQuickToggleHeader: () => void;
  onQuickToggleFooter: () => void;
  onQuickDataEnv: (mode: "auto" | "test" | "live") => void;
}

function LayerNodeIcon({ node }: { node: SiteLayoutLayerNode }) {
  if (node.kind === "root") return <PaletteIcon size={14} />;
  if (node.kind === "header") return <HeaderIcon size={14} />;
  if (node.kind === "footer") return <FooterIcon size={14} />;
  if (node.kind === "dataMode") return <DataEnvIcon size={14} />;
  if (node.kind === "menuItem" || node.kind === "footerLink") return <LinkIcon size={13} />;
  if (node.kind === "kpi") return <KpiSignalIcon size={13} />;
  if (node.slotKey === "logo") return <LogoBrandIcon size={14} />;
  if (node.slotKey === "menu") return <MenuIcon size={14} />;
  if (node.slotKey === "kpis") return <KpiSignalIcon size={14} />;
  if (node.slotKey === "extra") return <BellBadgeIcon size={14} />;
  if (node.slotKey === "themeToggle") return <SunIcon size={14} />;
  return <PaletteIcon size={14} />;
}

interface DragPayload {
  kind: "headerBlock" | "menuItem" | "kpi" | "footerLink";
  index: number;
}

interface TreeProps {
  node: SiteLayoutLayerNode;
  selectedId: string;
  indexMap: Map<string, number>;
  dragging: DragPayload | null;
  dropTargetId: string | null;
  onSelect: (id: string) => void;
  onDragStart: (payload: DragPayload) => void;
  onDragOver: (node: SiteLayoutLayerNode, e: DragEvent) => void;
  onDragLeave: (nodeId: string) => void;
  onDrop: (node: SiteLayoutLayerNode, e: DragEvent) => void;
  onDragEnd: () => void;
}

function LayerTree({
  node,
  selectedId,
  indexMap,
  dragging,
  dropTargetId,
  onSelect,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: TreeProps) {
  const [open, setOpen] = useState(true);
  const children = node.children ?? [];
  const hasChildren = children.length > 0;
  const isSelected = node.id === selectedId;
  const layerNumber = indexMap.get(node.id) ?? 1;
  const isDraggable = Boolean(node.draggableKind && node.draggableIndex !== undefined);
  const isDragTarget = dropTargetId === node.id;

  return (
    <li>
      <div
        className={`${styles.layer} ${isSelected ? styles.layerSelected : ""} ${
          isDragTarget ? styles.layerDropBefore : ""
        }`}
        draggable={isDraggable}
        onClick={() => onSelect(node.id)}
        onDragStart={(e) => {
          if (!isDraggable) return;
          e.stopPropagation();
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", `${node.draggableKind}:${node.draggableIndex}`);
          onDragStart({ kind: node.draggableKind!, index: node.draggableIndex! });
        }}
        onDragOver={(e) => onDragOver(node, e)}
        onDragLeave={() => onDragLeave(node.id)}
        onDrop={(e) => onDrop(node, e)}
        onDragEnd={onDragEnd}
        data-layer-id={node.id}
      >
        <span className={styles.layerIndex}>{layerNumber}</span>

        {hasChildren ? (
          <button
            type="button"
            className={styles.layerChevronBtn}
            aria-label={open ? "جمع کردن" : "باز کردن"}
            onClick={(e) => {
              e.stopPropagation();
              setOpen((o) => !o);
            }}
          >
            {open ? "▾" : "▸"}
          </button>
        ) : (
          <span className={styles.layerChevronSpacer} />
        )}

        {isDraggable && (
          <span className={styles.layerGrip} aria-hidden="true" title="برای جابجایی بکشید">
            ⋮⋮
          </span>
        )}

        <span className={styles.layerIcon}>
          <LayerNodeIcon node={node} />
        </span>

        <span className={styles.layerName}>{node.label}</span>

        <span className={styles.layerBadge}>{node.badge}</span>
      </div>

      {hasChildren && open && (
        <ul className={styles.tree}>
          {children.map((child) => (
            <LayerTree
              key={child.id}
              node={child}
              selectedId={selectedId}
              indexMap={indexMap}
              dragging={dragging}
              dropTargetId={dropTargetId}
              onSelect={onSelect}
              onDragStart={onDragStart}
              onDragOver={onDragOver}
              onDragLeave={onDragLeave}
              onDrop={onDrop}
              onDragEnd={onDragEnd}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function SiteLayoutLayersPanel({
  layout,
  selectedId,
  onSelect,
  onAddMenuItem,
  onAddHeaderKpi,
  onAddFooterLink,
  onReorderHeaderBlock,
  onReorderMenuItem,
  onReorderHeaderKpi,
  onReorderFooterLink,
  onQuickBrandColor,
  onQuickToggleHeader,
  onQuickToggleFooter,
  onQuickDataEnv,
}: Props) {
  const [leftTab, setLeftTab] = useState<"blocks" | "layers">("layers");
  const [dragging, setDragging] = useState<DragPayload | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const tree = useMemo(() => buildSiteLayoutTree(layout), [layout]);
  const flat = useMemo(() => flattenLayers(tree), [tree]);

  const indexMap = useMemo(() => {
    const map = new Map<string, number>();
    flat.forEach((n, idx) => map.set(n.id, idx + 1));
    return map;
  }, [flat]);

  const handleDragOver = (node: SiteLayoutLayerNode, e: DragEvent) => {
    if (!dragging || !node.draggableKind || node.draggableKind !== dragging.kind) return;
    if (node.draggableIndex === dragging.index) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    if (dropTargetId !== node.id) setDropTargetId(node.id);
  };

  const handleDragLeave = (nodeId: string) => {
    if (dropTargetId === nodeId) setDropTargetId(null);
  };

  const handleDrop = (node: SiteLayoutLayerNode, e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragging && node.draggableKind === dragging.kind && node.draggableIndex !== undefined) {
      if (dragging.index !== node.draggableIndex) {
        if (dragging.kind === "headerBlock") onReorderHeaderBlock(dragging.index, node.draggableIndex);
        else if (dragging.kind === "menuItem") onReorderMenuItem(dragging.index, node.draggableIndex);
        else if (dragging.kind === "kpi") onReorderHeaderKpi(dragging.index, node.draggableIndex);
        else if (dragging.kind === "footerLink") onReorderFooterLink(dragging.index, node.draggableIndex);
      }
    }
    setDragging(null);
    setDropTargetId(null);
  };

  const handleDragEnd = () => {
    setDragging(null);
    setDropTargetId(null);
  };

  return (
    <div className={styles.leftPanel}>
      {/* Segmented Pill Toggle: Blocks vs Layers */}
      <div className={styles.segmentedTabContainer}>
        <div className={styles.segmentedTabTrack} role="tablist">
          <button
            type="button"
            className={`${styles.segmentedTabBtn} ${leftTab === "blocks" ? styles.segmentedTabBtnActive : ""}`}
            onClick={() => setLeftTab("blocks")}
            role="tab"
            aria-selected={leftTab === "blocks"}
          >
            Blocks
          </button>
          <button
            type="button"
            className={`${styles.segmentedTabBtn} ${leftTab === "layers" ? styles.segmentedTabBtnActive : ""}`}
            onClick={() => setLeftTab("layers")}
            role="tab"
            aria-selected={leftTab === "layers"}
          >
            <span>Layers</span>
            <span className={styles.layerCountBadge}>{flat.length}</span>
          </button>
        </div>
      </div>

      {/* TAB 1: LAYERS TREE */}
      {leftTab === "layers" && (
        <div className={styles.layersScrollArea}>
          <ul className={styles.tree}>
            <LayerTree
              node={tree}
              selectedId={selectedId}
              indexMap={indexMap}
              dragging={dragging}
              dropTargetId={dropTargetId}
              onSelect={onSelect}
              onDragStart={setDragging}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onDragEnd={handleDragEnd}
            />
          </ul>

          {/* Quick-add buttons at bottom of Layers (consistent with Page Builder) */}
          <div className={styles.addSection}>
            <div className={styles.addSectionHeader}>افزودن سریع به قالب سایت</div>
            <div className={styles.addGrid}>
              <button
                type="button"
                className={styles.quickAddBtn}
                onClick={onAddMenuItem}
              >
                <PlusIcon size={13} />
                <span>آیتم منو</span>
              </button>
              <button
                type="button"
                className={styles.quickAddBtn}
                onClick={onAddHeaderKpi}
              >
                <PlusIcon size={13} />
                <span>شاخص KPI</span>
              </button>
              <button
                type="button"
                className={styles.quickAddBtn}
                onClick={onAddFooterLink}
              >
                <PlusIcon size={13} />
                <span>لینک فوتر</span>
              </button>
              <button
                type="button"
                className={styles.quickAddBtn}
                onClick={() => onSelect("site-root")}
              >
                <PaletteIcon size={13} />
                <span>تنظیمات تم</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: BLOCKS CATALOG & QUICK PRESETS */}
      {leftTab === "blocks" && (
        <div className={styles.blocksContainer}>
          {/* Category 1: Interactive Elements */}
          <div className={styles.blockCategory}>
            <div className={styles.blockCategoryTitle}>المان‌های تعاملی قالب (Template Blocks)</div>
            <div className={styles.blockGrid}>
              <button
                type="button"
                className={styles.blockCard}
                onClick={() => {
                  onAddMenuItem();
                  setLeftTab("layers");
                }}
              >
                <div className={styles.blockIconTile}>
                  <MenuIcon size={15} />
                </div>
                <div className={styles.blockInfo}>
                  <div className={styles.blockTitle}>آیتم منوی جدید (Menu Item)</div>
                  <div className={styles.blockDesc}>افزودن لینک یا دکمه اکشن به منوی ناوبری</div>
                </div>
                <span className={styles.blockAddBtn}>+ افزودن</span>
              </button>

              <button
                type="button"
                className={styles.blockCard}
                onClick={() => {
                  onAddHeaderKpi();
                  setLeftTab("layers");
                }}
              >
                <div className={styles.blockIconTile}>
                  <KpiSignalIcon size={15} />
                </div>
                <div className={styles.blockInfo}>
                  <div className={styles.blockTitle}>شاخص تله‌متری هدر (Header KPI)</div>
                  <div className={styles.blockDesc}>نمایش بلادرنگ مقدار از API یا بایندینگ</div>
                </div>
                <span className={styles.blockAddBtn}>+ افزودن</span>
              </button>

              <button
                type="button"
                className={styles.blockCard}
                onClick={() => {
                  onAddFooterLink();
                  setLeftTab("layers");
                }}
              >
                <div className={styles.blockIconTile}>
                  <LinkIcon size={15} />
                </div>
                <div className={styles.blockInfo}>
                  <div className={styles.blockTitle}>لینک فوتر (Footer Quick Link)</div>
                  <div className={styles.blockDesc}>افزودن پیوند دسترسی سریع در فوتر سایت</div>
                </div>
                <span className={styles.blockAddBtn}>+ افزودن</span>
              </button>
            </div>
          </div>

          {/* Category 2: Quick Structure Toggles */}
          <div className={styles.blockCategory}>
            <div className={styles.blockCategoryTitle}>ساختار و بخش‌های سراسری (Global Sections)</div>
            <div className={styles.blockGrid}>
              <button
                type="button"
                className={styles.blockCard}
                onClick={onQuickToggleHeader}
              >
                <div className={styles.blockIconTile}>
                  <HeaderIcon size={15} />
                </div>
                <div className={styles.blockInfo}>
                  <div className={styles.blockTitle}>هدر سراسری سایت</div>
                  <div className={styles.blockDesc}>
                    وضعیت فعلی: {layout.header.enabled ? "فعال" : "غیرفعال"}
                  </div>
                </div>
                <span className={styles.blockAddBtn}>
                  {layout.header.enabled ? "خاموش" : "روشن"}
                </span>
              </button>

              <button
                type="button"
                className={styles.blockCard}
                onClick={onQuickToggleFooter}
              >
                <div className={styles.blockIconTile}>
                  <FooterIcon size={15} />
                </div>
                <div className={styles.blockInfo}>
                  <div className={styles.blockTitle}>فوتر سراسری سایت</div>
                  <div className={styles.blockDesc}>
                    وضعیت فعلی: {layout.footer.enabled ? "فعال" : "غیرفعال"}
                  </div>
                </div>
                <span className={styles.blockAddBtn}>
                  {layout.footer.enabled ? "خاموش" : "روشن"}
                </span>
              </button>
            </div>
          </div>

          {/* Category 3: Brand Color Palettes */}
          <div className={styles.blockCategory}>
            <div className={styles.blockCategoryTitle}>پالت‌های آماده برند (Brand Presets)</div>
            <div className={styles.blockGrid}>
              {BRAND_PALETTES.map((p) => {
                const isActive = layout.theme.brandColor.toLowerCase() === p.hex.toLowerCase();
                return (
                  <button
                    key={p.hex}
                    type="button"
                    className={styles.blockCard}
                    onClick={() => onQuickBrandColor(p.hex)}
                  >
                    <div
                      className={styles.blockIconTile}
                      style={{ background: p.hex, borderColor: "rgba(255,255,255,0.2)" }}
                    />
                    <div className={styles.blockInfo}>
                      <div className={styles.blockTitle}>{p.name}</div>
                      <div className={styles.blockDesc} dir="ltr">{p.hex}</div>
                    </div>
                    <span className={styles.blockAddBtn}>
                      {isActive ? "فعال" : "اعمال"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category 4: Data Environment Presets */}
          <div className={styles.blockCategory}>
            <div className={styles.blockCategoryTitle}>محیط ایمنی داده‌ها (Data Mode)</div>
            <div className={styles.blockGrid}>
              {(
                [
                  { id: "auto", title: "تشخیص خودکار (Auto)", desc: "بر اساس منابع داده صفحه" },
                  { id: "test", title: "محیط آزمایشی (Test)", desc: "شبیه‌سازی با برچسب هشدار" },
                  { id: "live", title: "عملیاتی زنده (Live SCADA)", desc: "داده‌های معتبر نیروگاهی" },
                ] as const
              ).map((env) => {
                const activeEnv = (layout.dataEnvironment ?? "auto") === env.id;
                return (
                  <button
                    key={env.id}
                    type="button"
                    className={styles.blockCard}
                    onClick={() => onQuickDataEnv(env.id)}
                  >
                    <div className={styles.blockIconTile}>
                      <DataEnvIcon size={15} />
                    </div>
                    <div className={styles.blockInfo}>
                      <div className={styles.blockTitle}>{env.title}</div>
                      <div className={styles.blockDesc}>{env.desc}</div>
                    </div>
                    <span className={styles.blockAddBtn}>{activeEnv ? "فعال" : "انتخاب"}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
