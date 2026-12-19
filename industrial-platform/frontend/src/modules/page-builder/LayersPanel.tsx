import { useMemo, useState, type DragEvent } from "react";
import type { ComponentSpec, DocNode, DocumentContent, NodeType } from "../../shared/api/types";
import {
  canContain,
  collectIds,
  createButtonNode,
  createHeaderSection,
  createMonitoringHeaderSection,
  findNode,
  isLeaf,
  moveViolation,
} from "../../shared/document-engine";
import { localize } from "../../shared/i18n";
import ui from "../../shared/ui/controls.module.css";
import { TrashIcon } from "../../shared/ui/TrashIcon";
import {
  AllGridIcon,
  ButtonTileIcon,
  ColumnTileIcon,
  ComponentTileSvg,
  DangerButtonTileIcon,
  FolderTileIcon,
  HeadingTileIcon,
  KpiHeaderTileIcon,
  ListTileIcon,
  OutlineButtonTileIcon,
  ReturnArrowIcon,
  RowTileIcon,
  SearchGlassIcon,
  SectionTileIcon,
  SelectTileIcon,
  StickyHeaderTileIcon,
  TextTileIcon,
  ToggleSwitchTileIcon,
} from "./BlockCatalogIcons";
import styles from "./Editor.module.css";

const ADDABLE: NodeType[] = ["section", "row", "column", "heading", "text"];

type DropPlace = "before" | "after" | "inside";
interface DropTarget { parentId: string; index: number; hintId: string; place: DropPlace }

function nodeIcon(typeOrNode: NodeType | DocNode, componentKey?: string): string {
  if (typeof typeOrNode === "object") {
    if (typeOrNode.props?.fixedHeader) return "📌";
    if (typeOrNode.props?.asButton) return "🔘";
    return nodeIcon(typeOrNode.type, typeOrNode.component?.definitionKey);
  }
  const type = typeOrNode;
  if (type === "root") return "⊞";
  if (type === "section") return "▣";
  if (type === "row") return "☵";
  if (type === "column") return "❙";
  if (type === "heading") return "T";
  if (type === "text") return "≡";
  if (type === "component") {
    if (componentKey?.includes("inverter")) return "⚡";
    if (componentKey?.includes("solar") || componentKey?.includes("pv")) return "☀️";
    if (componentKey?.includes("battery") || componentKey?.includes("bess")) return "🔋";
    if (componentKey?.includes("tank")) return "🚰";
    if (componentKey?.includes("pump") || componentKey?.includes("motor")) return "⚙";
    if (componentKey?.includes("gauge")) return "⏱";
    if (componentKey?.includes("chart")) return "📈";
    if (componentKey?.includes("map")) return "🗺";
    if (componentKey?.includes("image")) return "🖼";
    if (componentKey?.includes("panel")) return "📊";
    return "◆";
  }
  return "•";
}

function label(node: DocNode): string {
  if (node.props?.fixedHeader) {
    return "هدر ثابت (Sticky Header)";
  }
  if (node.type === "component") {
    const title = localize(node.props?.title as never, "fa");
    const key = node.component?.definitionKey ?? "component";
    return title ? `${key} · ${title}` : key;
  }
  if (node.type === "heading" || node.type === "text") {
    const txt = localize(node.props?.text as never, "fa");
    const prefix = node.props?.asButton ? "دکمه" : node.type;
    const linkIcon = node.props?.link ? " 🔗" : "";
    return txt ? `${prefix} · ${txt.slice(0, 22)}${linkIcon}` : `${prefix}${linkIcon}`;
  }
  return node.type;
}

function variationName(node: DocNode, spec?: ComponentSpec): string {
  if (node.props?.fixedHeader) return "Sticky";
  if (node.props?.asButton) return "Button";
  if (node.type === "section") return "Section";
  if (node.type === "row") return "Row";
  if (node.type === "column") return node.style?.columnSpan ? `Span ${node.style.columnSpan}` : "Col";
  if (node.type === "heading") return String(node.props?.level ?? "H2").toUpperCase();
  if (node.type === "text") return "Text";
  if (node.type === "component") {
    return spec?.key?.split("-")?.pop() ?? "Widget";
  }
  return node.type;
}

interface TreeCtx extends LayersProps {
  specOf: (n: DocNode) => ComponentSpec | undefined;
  nodeIndexMap: Map<string, number>;
  dragId: string | null;
  drop: DropTarget | null;
  collapsed: Set<string>;
  setDragId: (id: string | null) => void;
  setDrop: (d: DropTarget | null) => void;
  toggle: (id: string, open?: boolean) => void;
}

function dropTargetFor(ctx: TreeCtx, node: DocNode, parent: DocNode | null, ratio: number): DropTarget | null {
  if (!ctx.dragId || ctx.dragId === node.id) return null;
  const dragged = findNode(ctx.document, ctx.dragId)?.node;
  if (!dragged) return null;
  const spec = ctx.specOf(dragged);
  const allowed = (parentId: string) => moveViolation(ctx.document, ctx.dragId!, parentId, spec) === null;
  const container = !isLeaf(node.type);
  const edge = container ? 0.25 : 0.5;

  if (parent && (ratio < edge || ratio > 1 - edge) && allowed(parent.id)) {
    const siblings = (parent.children ?? []).filter((c) => c.id !== ctx.dragId);
    const at = siblings.findIndex((c) => c.id === node.id);
    const place = ratio < edge ? "before" : "after";
    return { parentId: parent.id, index: place === "before" ? at : at + 1, hintId: node.id, place };
  }
  if (container && allowed(node.id)) {
    const count = (node.children ?? []).filter((c) => c.id !== ctx.dragId).length;
    return { parentId: node.id, index: count, hintId: node.id, place: "inside" };
  }
  return null;
}

function Tree({ node, parent, ctx }: { node: DocNode; parent: DocNode | null; ctx: TreeCtx }) {
  const selected = ctx.selectedId === node.id;
  const hasChildren = (node.children?.length ?? 0) > 0;
  const open = !ctx.collapsed.has(node.id);
  const hint = ctx.drop?.hintId === node.id ? ctx.drop.place : null;
  const hintClass = hint === "before" ? styles.dropBefore : hint === "after" ? styles.dropAfter : hint === "inside" ? styles.dropInside : "";
  const nodeIndex = ctx.nodeIndexMap.get(node.id);
  const spec = ctx.specOf(node);
  const varBadge = variationName(node, spec);

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const target = dropTargetFor(ctx, node, parent, rect.height ? (e.clientY - rect.top) / rect.height : 0.5);
    if (!target) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    if (target.place === "inside" && !open) ctx.toggle(node.id, true);
    if (ctx.drop?.hintId !== target.hintId || ctx.drop.place !== target.place) ctx.setDrop(target);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (ctx.dragId && ctx.drop) ctx.onMoveTo(ctx.dragId, ctx.drop.parentId, ctx.drop.index);
    ctx.setDragId(null);
    ctx.setDrop(null);
  };

  return (
    <li role="treeitem" aria-expanded={hasChildren ? open : undefined} aria-selected={selected}>
      <div
        className={`${styles.layer} ${selected ? styles.layerSelected : ""} ${ctx.errorIds.has(node.id) ? styles.layerError : ""} ${hintClass} ${ctx.dragId === node.id ? styles.layerDragging : ""}`}
        data-testid={`layer-${node.id}`}
        draggable={node.type !== "root"}
        onDragStart={(e) => {
          e.stopPropagation();
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", node.id);
          ctx.setDragId(node.id);
        }}
        onDragEnd={() => { ctx.setDragId(null); ctx.setDrop(null); }}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onClick={() => ctx.onSelect(node.id)}
      >
        {hasChildren
          ? <button className={styles.toggle} onClick={(e) => { e.stopPropagation(); ctx.toggle(node.id); }} aria-label={open ? "بستن" : "باز کردن"}>{open ? "▾" : "◂"}</button>
          : <span className={styles.togglePlaceholder} />}
        {nodeIndex !== undefined && (
          <span className={styles.layerIndex}>{nodeIndex}</span>
        )}
        {node.type !== "root" && <span className={styles.handle} aria-hidden>⋮⋮</span>}
        <span className={styles.layerIcon} aria-hidden>{nodeIcon(node)}</span>
        <button
          type="button"
          className={styles.layerName}
          onClick={(e) => { e.stopPropagation(); ctx.onSelect(node.id); }}
          aria-pressed={selected}
        >
          {label(node)}
        </button>
        {node.type !== "root" && (
          <span className={styles.layerVariationBadge}>{varBadge}</span>
        )}
        {node.type !== "root" && selected && (
          <span className={styles.layerActions} onClick={(e) => e.stopPropagation()}>
            <button type="button" className={ui.button} title="انتقال به بالا" aria-label="انتقال به بالا" onClick={() => ctx.onMove(node.id, -1)}>↑</button>
            <button type="button" className={ui.button} title="انتقال به پایین" aria-label="انتقال به پایین" onClick={() => ctx.onMove(node.id, 1)}>↓</button>
            <button type="button" className={`${ui.button} ${ui.iconButton} ${ui.dangerIcon}`} title="حذف" aria-label="حذف"
              onClick={() => ctx.onRemove(node.id)}><TrashIcon size={13} /></button>
          </span>
        )}
      </div>
      {hasChildren && open && (
        <ul className={styles.tree} role="group">{node.children!.map((c) => <Tree key={c.id} node={c} parent={node} ctx={ctx} />)}</ul>
      )}
    </li>
  );
}

export interface LayersProps {
  document: DocumentContent;
  selectedId: string | null;
  components: ComponentSpec[];
  errorIds: Set<string>;
  onSelect: (id: string) => void;
  onAdd: (parentId: string, type: NodeType, spec?: ComponentSpec, customNode?: DocNode) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
  /** Re-parents a node with its subtree; index counts positions among the new parent's children. */
  onMoveTo: (id: string, parentId: string, index?: number) => void;
}

export function LayersPanel(props: LayersProps) {
  const [leftTab, setLeftTab] = useState<"blocks" | "layers">("layers");
  const [blockSearch, setBlockSearch] = useState("");
  const [libraryCategory, setLibraryCategory] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<DropTarget | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const toggle = (id: string, open?: boolean) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (open ?? next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const specOf = (n: DocNode) =>
    n.component ? props.components.find((c) => c.id === n.component!.definitionId && c.version === n.component!.version) : undefined;

  const nodeIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    let i = 1;
    const traverse = (n: DocNode) => {
      if (n.type !== "root") {
        map.set(n.id, i++);
      }
      n.children?.forEach(traverse);
    };
    traverse(props.document.root);
    return map;
  }, [props.document]);

  const layerCount = nodeIndexMap.size;
  const ctx: TreeCtx = { ...props, specOf, nodeIndexMap, dragId, drop, collapsed, setDragId, setDrop, toggle };
  const target = findNode(props.document, props.selectedId ?? "root")?.node ?? props.document.root;

  return (
    <div className={styles.panel}>
      {/* Sunken Pill Segmented Tab Toggle (Blocks vs. Layers) matching the screenshot */}
      <div className={styles.segmentedTabContainer}>
        <div className={styles.segmentedTabTrack} role="tablist">
          <button
            type="button"
            className={`${styles.segmentedTabBtn} ${leftTab === "blocks" ? styles.segmentedTabBtnActive : ""}`}
            onClick={() => setLeftTab("blocks")}
            role="tab"
            aria-selected={leftTab === "blocks"}
          >
            بلاک‌ها (Blocks)
          </button>
          <button
            type="button"
            className={`${styles.segmentedTabBtn} ${leftTab === "layers" ? styles.segmentedTabBtnActive : ""}`}
            onClick={() => setLeftTab("layers")}
            role="tab"
            aria-selected={leftTab === "layers"}
          >
            لایه‌ها ({layerCount})
          </button>
        </div>
      </div>

      {/* VIEW 1: LAYERS TREE HIERARCHY */}
      {leftTab === "layers" && (
        <>
          <ul className={styles.tree} role="tree" onDragLeave={(e) => { if (e.currentTarget === e.target) setDrop(null); }}>
            <Tree node={props.document.root} parent={null} ctx={ctx} />
          </ul>

          {/* Quick add section at bottom of layers to keep fast in-place insertion and tests 100% reliable */}
          <div className={styles.addSection}>
            <div className={styles.panelTitle}>
              <span>+</span> افزودن به «{target.type}»
            </div>

            {target.type === "root" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 6 }}>
                <button
                  type="button"
                  className={ui.button}
                  style={{
                    width: "100%",
                    borderColor: "rgba(56, 189, 248, 0.4)",
                    color: "#38bdf8",
                    background: "rgba(56, 189, 248, 0.08)",
                    justifyContent: "center",
                    fontWeight: 600,
                  }}
                  onClick={() => {
                    const node = createHeaderSection(collectIds(props.document));
                    props.onAdd("root", "section", undefined, node);
                  }}
                >
                  <span>📌</span> + افزودن هدر ساده (Sticky Header)
                </button>
                <button
                  type="button"
                  className={ui.button}
                  style={{
                    width: "100%",
                    borderColor: "rgba(16, 185, 129, 0.4)",
                    color: "#10b981",
                    background: "rgba(16, 185, 129, 0.08)",
                    justifyContent: "center",
                    fontWeight: 600,
                  }}
                  onClick={() => {
                    const kpiSpec = props.components.find((c) => c.key?.includes("kpi"));
                    const node = createMonitoringHeaderSection(collectIds(props.document), kpiSpec);
                    props.onAdd("root", "section", undefined, node);
                  }}
                >
                  <span>📊</span> + هدر مانیتورینگ با ویجت‌های KPI
                </button>
              </div>
            )}

            <div className={styles.addGrid}>
              <button
                type="button"
                className={ui.button}
                style={{ borderColor: "var(--ui-accent-border, rgba(56, 189, 248, 0.42))" }}
                disabled={!canContain(target.type, "text", undefined, props.document.documentType)}
                onClick={() => {
                  const node = createButtonNode(collectIds(props.document));
                  props.onAdd(target.id, "text", undefined, node);
                }}
              >
                <span>🔘</span> + دکمه تعاملی
              </button>

              {ADDABLE.map((type) => (
                <button
                  key={type}
                  type="button"
                  className={ui.button}
                  disabled={!canContain(target.type, type, undefined, props.document.documentType)}
                  onClick={() => props.onAdd(target.id, type)}
                >
                  <span>{nodeIcon(type)}</span> + {type}
                </button>
              ))}
            </div>

            {props.components.length > 0 && (
              <>
                <div className={styles.addSectionHeader} style={{ marginTop: 6 }}>
                  <span>ویجت‌های صنعتی:</span>
                </div>
                <div className={styles.addGrid}>
                  {props.components.map((spec) => (
                    <button
                      key={`${spec.id}@${spec.version}`}
                      type="button"
                      className={ui.button}
                      disabled={!canContain(target.type, "component", spec, props.document.documentType)}
                      onClick={() => props.onAdd(target.id, "component", spec)}
                    >
                      <span>{nodeIcon("component", spec.key)}</span> + {localize(spec.name, "fa")}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* VIEW 2: BLOCKS / COMPONENT LIBRARY (Envision-inspired Tile Grid + Category Library) */}
      {leftTab === "blocks" && (() => {
        const q = blockSearch.trim().toLowerCase();

        const standardItems = [
          {
            id: "sticky-header",
            label: "هدر ثابت",
            desc: "نوار بالای صفحه ثابت و چسبان با لوگو و وضعیت",
            icon: <StickyHeaderTileIcon />,
            onClick: () => {
              const node = createHeaderSection(collectIds(props.document));
              props.onAdd("root", "section", undefined, node);
              setLeftTab("layers");
            },
          },
          {
            id: "kpi-header",
            label: "هدر KPI",
            desc: "هدر ویژه با چیپ‌های پایش آنلاین تله‌متری",
            icon: <KpiHeaderTileIcon />,
            onClick: () => {
              const kpiSpec = props.components.find((c) => c.key?.includes("kpi"));
              const node = createMonitoringHeaderSection(collectIds(props.document), kpiSpec);
              props.onAdd("root", "section", undefined, node);
              setLeftTab("layers");
            },
          },
          {
            id: "section",
            label: "بخش",
            desc: "بلوک کانتینر برای گروه‌بندی سطرها و ویجت‌ها (Section)",
            icon: <SectionTileIcon />,
            onClick: () => {
              props.onAdd(target.id, "section");
              setLeftTab("layers");
            },
          },
          {
            id: "row",
            label: "سطر",
            desc: "سطر افقی انعطاف‌پذیر با ستون‌بندی ۱۲ تایی (Row)",
            icon: <RowTileIcon />,
            onClick: () => {
              props.onAdd(target.id, "row");
              setLeftTab("layers");
            },
          },
          {
            id: "column",
            label: "ستون",
            desc: "ستون با عرض قابل تنظیم داخل سطر (Column)",
            icon: <ColumnTileIcon />,
            onClick: () => {
              props.onAdd(target.id, "column");
              setLeftTab("layers");
            },
          },
          {
            id: "button-primary",
            label: "دکمه اصلی",
            desc: "دکمه اصلی (Primary) با پشتیبانی از لینک و اکشن AJAX",
            icon: <ButtonTileIcon />,
            onClick: () => {
              const node = createButtonNode(collectIds(props.document));
              props.onAdd(target.id, "text", undefined, {
                ...node,
                props: { ...(node.props ?? {}), buttonVariant: "primary", text: { fa: "دکمه اصلی", en: "Primary" } },
              });
              setLeftTab("layers");
            },
          },
          {
            id: "button-secondary",
            label: "دکمه ثانویه",
            desc: "دکمه ثانویه (Secondary) با پشتیبانی از لینک و اکشن AJAX",
            icon: <ButtonTileIcon />,
            onClick: () => {
              const node = createButtonNode(collectIds(props.document));
              props.onAdd(target.id, "text", undefined, {
                ...node,
                props: { ...(node.props ?? {}), buttonVariant: "secondary", text: { fa: "دکمه ثانویه", en: "Secondary" } },
              });
              setLeftTab("layers");
            },
          },
          {
            id: "button-outline",
            label: "دکمه خطی",
            desc: "دکمه با حاشیه شفاف (Outline)",
            icon: <OutlineButtonTileIcon />,
            onClick: () => {
              const node = createButtonNode(collectIds(props.document));
              props.onAdd(target.id, "text", undefined, {
                ...node,
                props: { ...(node.props ?? {}), buttonVariant: "outline", text: { fa: "مشاهده بیشتر", en: "Outline" } },
              });
              setLeftTab("layers");
            },
          },
          {
            id: "button-danger",
            label: "دکمه هشدار",
            desc: "دکمه قرمز اضطراری / حذف (Danger)",
            icon: <DangerButtonTileIcon />,
            onClick: () => {
              const node = createButtonNode(collectIds(props.document));
              props.onAdd(target.id, "text", undefined, {
                ...node,
                props: { ...(node.props ?? {}), buttonVariant: "danger", text: { fa: "توقف / هشدار", en: "Danger" } },
              });
              setLeftTab("layers");
            },
          },
          {
            id: "toggle-switch",
            label: "تاگل / کلید",
            desc: "کلید دوحالته روشن/خاموش (Toggle Switch)",
            icon: <ToggleSwitchTileIcon />,
            onClick: () => {
              const switchSpec = props.components.find((c) => c.key === "industrial.switch");
              if (switchSpec) {
                props.onAdd(target.id, "component", switchSpec);
              } else {
                const node = createButtonNode(collectIds(props.document));
                props.onAdd(target.id, "text", undefined, {
                  ...node,
                  props: { ...(node.props ?? {}), buttonVariant: "outline", text: { fa: "تاگل وضعیت", en: "Toggle" } },
                });
              }
              setLeftTab("layers");
            },
          },
          {
            id: "select-list",
            label: "لیست کشویی",
            desc: "منوی انتخاب کشویی (Select / Dropdown)",
            icon: <SelectTileIcon />,
            onClick: () => {
              const selectSpec = props.components.find((c) => c.key === "industrial.select");
              if (selectSpec) {
                props.onAdd(target.id, "component", selectSpec);
              } else {
                props.onAdd(target.id, "text");
              }
              setLeftTab("layers");
            },
          },
          {
            id: "item-list",
            label: "لیست آیتم‌ها",
            desc: "لیست عمودی قابل ویرایش با ۳ آیتم آماده (List)",
            icon: <ListTileIcon />,
            onClick: () => {
              const used = collectIds(props.document);
              let seq = 1;
              const nextId = (prefix: string) => {
                while (used.has(`${prefix}-${seq}`)) seq++;
                const id = `${prefix}-${seq}`;
                used.add(id);
                return id;
              };
              const listNode: DocNode = {
                id: nextId("list"),
                type: "stack",
                style: { display: "flex", direction: "column", gap: "8px", padding: "12px" },
                children: [
                  { id: nextId("li"), type: "text", props: { text: { fa: "• آیتم اول لیست", en: "• List item 1" } } },
                  { id: nextId("li"), type: "text", props: { text: { fa: "• آیتم دوم لیست", en: "• List item 2" } } },
                  { id: nextId("li"), type: "text", props: { text: { fa: "• آیتم سوم لیست", en: "• List item 3" } } },
                ],
              };
              props.onAdd(target.id, "stack", undefined, listNode);
              setLeftTab("layers");
            },
          },
          {
            id: "heading",
            label: "تیتر",
            desc: "عنوان سطح H1 تا H4 با سایزبندی داینامیک (Heading)",
            icon: <HeadingTileIcon />,
            onClick: () => {
              props.onAdd(target.id, "heading");
              setLeftTab("layers");
            },
          },
          {
            id: "text",
            label: "متن",
            desc: "متن توضیحات و لیبل همراه با پشتیبانی چندزبانه (Text)",
            icon: <TextTileIcon />,
            onClick: () => {
              props.onAdd(target.id, "text");
              setLeftTab("layers");
            },
          },
        ].filter(
          (item) =>
            !q ||
            item.label.toLowerCase().includes(q) ||
            item.desc.toLowerCase().includes(q) ||
            item.id.includes(q),
        );

        const categorizeSpec = (spec: ComponentSpec): string => {
          const k = spec.key.toLowerCase();
          if (k.includes("form") || k.includes("input") || k.includes("password") || k.includes("select") || k.includes("switch") || k.includes("submit") || k.includes("textarea")) {
            return "forms";
          }
          if (k.includes("inverter") || k.includes("solar") || k.includes("pv") || k.includes("battery") || k.includes("bess") || k.includes("power")) {
            return "power";
          }
          if (k.includes("tank") || k.includes("pump") || k.includes("motor") || k.includes("valve")) {
            return "process";
          }
          if (k.includes("chart") || k.includes("trend") || k.includes("gauge") || k.includes("kpi") || k.includes("panel") || k.includes("table")) {
            return "telemetry";
          }
          return "display";
        };

        const categoryDefs = [
          { id: "all", label: "همه ویجت‌ها" },
          { id: "forms", label: "فرم و ورودی‌ها" },
          { id: "power", label: "برق و انرژی" },
          { id: "process", label: "فرآیند و تجهیزات" },
          { id: "telemetry", label: "پایش و جداول" },
          { id: "display", label: "نمایش و رسانه" },
        ];

        const filteredComponents = props.components.filter((spec) => {
          const nameFa = localize(spec.name, "fa").toLowerCase();
          const key = spec.key.toLowerCase();
          const matchesQuery = !q || nameFa.includes(q) || key.includes(q);
          if (!matchesQuery) return false;
          if (!q && libraryCategory && libraryCategory !== "all") {
            return categorizeSpec(spec) === libraryCategory;
          }
          return true;
        });

        const makeUid = () => {
          const used = collectIds(props.document);
          let seq = 1;
          return (prefix: string) => {
            while (used.has(`${prefix}-${seq}`)) seq++;
            const id = `${prefix}-${seq}`;
            used.add(id);
            return id;
          };
        };

        const findComp = (keyPart: string) =>
          props.components.find((c) => c.key === keyPart) ??
          props.components.find((c) => c.key.toLowerCase().includes(keyPart.toLowerCase()));

        const makeCompNode = (nextId: (p: string) => string, spec: ComponentSpec, customProps?: Record<string, unknown>): DocNode => ({
          id: nextId("comp"),
          type: "component",
          component: { definitionId: spec.id, definitionKey: spec.key, version: spec.version },
          props: { ...(spec.defaults ?? {}), ...(customProps ?? {}) },
        });

        const prebuiltSections = [
          {
            id: "tpl-kpi-row",
            label: "نوار ۴ کارت KPI",
            desc: "بخش آماده شامل ۴ ستون کارت شاخص کلیدی کنار هم",
            icon: <AllGridIcon />,
            onClick: () => {
              const nextId = makeUid();
              const kpiSpec = findComp("industrial.kpi-card");
              const titles = ["توان تولیدی", "راندمان سیستم", "دمای خط اصلی", "شاخص پایداری"];
              const sec: DocNode = {
                id: nextId("section"),
                type: "section",
                style: { padding: "16px" },
                children: [
                  {
                    id: nextId("row"),
                    type: "row",
                    style: { gap: "16px" },
                    children: titles.map((t) => ({
                      id: nextId("col"),
                      type: "column",
                      style: { columnSpan: 3 },
                      children: [
                        kpiSpec
                          ? makeCompNode(nextId, kpiSpec, { title: { fa: t, en: t } })
                          : {
                              id: nextId("card"),
                              type: "container",
                              style: { padding: "16px" },
                              children: [
                                { id: nextId("h"), type: "heading", props: { level: 3, text: { fa: t } } },
                                { id: nextId("t"), type: "text", props: { text: { fa: "— مقدار زنده —" } } },
                              ],
                            },
                      ],
                    })),
                  },
                ],
              };
              props.onAdd("root", "section", undefined, sec);
              setLeftTab("layers");
            },
          },
          {
            id: "tpl-chart-table",
            label: "نمودار + جدول",
            desc: "چیدمان ۲ ستونه آماده شامل نمودار روند و جدول داده‌ها",
            icon: <RowTileIcon />,
            onClick: () => {
              const nextId = makeUid();
              const chartSpec = findComp("industrial.chart") ?? findComp("chart");
              const tableSpec = findComp("industrial.data-table") ?? findComp("table");
              const sec: DocNode = {
                id: nextId("section"),
                type: "section",
                style: { padding: "16px" },
                children: [
                  {
                    id: nextId("row"),
                    type: "row",
                    style: { gap: "16px" },
                    children: [
                      {
                        id: nextId("col"),
                        type: "column",
                        style: { columnSpan: 7 },
                        children: [
                          chartSpec
                            ? makeCompNode(nextId, chartSpec, { title: { fa: "روند لحظه‌ای سیستم" } })
                            : { id: nextId("h"), type: "heading", props: { level: 3, text: { fa: "محل نمودار" } } },
                        ],
                      },
                      {
                        id: nextId("col"),
                        type: "column",
                        style: { columnSpan: 5 },
                        children: [
                          tableSpec
                            ? makeCompNode(nextId, tableSpec, { title: { fa: "جدول آخرین گزارش‌ها" } })
                            : { id: nextId("h"), type: "heading", props: { level: 3, text: { fa: "محل جدول" } } },
                        ],
                      },
                    ],
                  },
                ],
              };
              props.onAdd("root", "section", undefined, sec);
              setLeftTab("layers");
            },
          },
          {
            id: "tpl-form-card",
            label: "کارت فرم آماده",
            desc: "فرم کامل شامل عنوان، ورودی متن، لیست کشویی، تاگل و دکمه ارسال",
            icon: <ListTileIcon />,
            onClick: () => {
              const nextId = makeUid();
              const inputSpec = findComp("industrial.input");
              const selectSpec = findComp("industrial.select");
              const switchSpec = findComp("industrial.switch");
              const submitSpec = findComp("industrial.submit");
              const kids: DocNode[] = [
                { id: nextId("heading"), type: "heading", props: { level: 3, text: { fa: "فرم ثبت تنظیمات" } } },
              ];
              if (inputSpec) kids.push(makeCompNode(nextId, inputSpec, { label: { fa: "عنوان درخواست" }, fieldName: "title" }));
              if (selectSpec) kids.push(makeCompNode(nextId, selectSpec, { label: { fa: "انتخاب تجهیز" }, options: "پمپ ۱, پمپ ۲, توربین ۱", fieldName: "device" }));
              if (switchSpec) kids.push(makeCompNode(nextId, switchSpec, { label: { fa: "فعال‌سازی خودکار" }, fieldName: "enabled" }));
              if (submitSpec) kids.push(makeCompNode(nextId, submitSpec, { label: { fa: "ثبت و ارسال" } }));
              const sec: DocNode = {
                id: nextId("section"),
                type: "section",
                style: { padding: "16px" },
                children: [
                  {
                    id: nextId("container"),
                    type: "container",
                    style: { display: "flex", direction: "column", gap: "12px", padding: "20px", maxWidth: "560px" },
                    children: kids,
                  },
                ],
              };
              props.onAdd("root", "section", undefined, sec);
              setLeftTab("layers");
            },
          },
          {
            id: "tpl-hero",
            label: "بخش معرفی (Hero)",
            desc: "عنوان اصلی، متن توضیح و دو دکمه اقدام کنار هم",
            icon: <SectionTileIcon />,
            onClick: () => {
              const nextId = makeUid();
              const sec: DocNode = {
                id: nextId("section"),
                type: "section",
                style: { padding: "32px 24px" },
                children: [
                  {
                    id: nextId("stack"),
                    type: "stack",
                    style: { display: "flex", direction: "column", gap: "12px", align: "flex-start" },
                    children: [
                      { id: nextId("heading"), type: "heading", props: { level: 1, text: { fa: "داشبورد هوشمند پایش و کنترل" } } },
                      { id: nextId("text"), type: "text", props: { text: { fa: "مشاهده لحظه‌ای وضعیت تجهیزات، نمودارها و گزارش‌های عملیاتی در یک نگاه." } } },
                      {
                        id: nextId("stack"),
                        type: "stack",
                        style: { display: "flex", direction: "row", gap: "10px", wrap: "wrap" },
                        children: [
                          { id: nextId("btn"), type: "text", props: { asButton: true, buttonVariant: "primary", text: { fa: "مشاهده گزارش زنده" } } },
                          { id: nextId("btn"), type: "text", props: { asButton: true, buttonVariant: "outline", text: { fa: "تنظیمات سیستم" } } },
                        ],
                      },
                    ],
                  },
                ],
              };
              props.onAdd("root", "section", undefined, sec);
              setLeftTab("layers");
            },
          },
        ].filter(
          (item) =>
            !q ||
            item.label.toLowerCase().includes(q) ||
            item.desc.toLowerCase().includes(q) ||
            item.id.includes(q),
        );

        const activeCategoryLabel =
          categoryDefs.find((c) => c.id === libraryCategory)?.label ?? "همه دسته‌ها";

        return (
          <div className={styles.blocksContainer}>
            {/* Top Search Bar */}
            <div className={styles.blocksSearchRow}>
              <div className={styles.blocksSearchInputWrap}>
                <SearchGlassIcon size={14} className={styles.blocksSearchIcon} />
                <input
                  type="search"
                  className={styles.blocksSearchInput}
                  placeholder="جستجوی کامپوننت..."
                  value={blockSearch}
                  onChange={(e) => setBlockSearch(e.target.value)}
                  aria-label="جستجوی کامپوننت"
                />
              </div>
              {blockSearch && (
                <button
                  type="button"
                  className={styles.blocksSearchClearBtn}
                  onClick={() => setBlockSearch("")}
                >
                  پاک کردن
                </button>
              )}
            </div>

            {/* Section 1: Standard Objects (Tile Grid) */}
            {standardItems.length > 0 && (
              <div className={styles.blockCategory}>
                <div className={styles.blockCategoryHeader}>
                  <span className={styles.blockCategoryTitle}>اشیاء و ساختار پایه (Standard Objects)</span>
                </div>
                <div className={styles.tileGrid}>
                  {standardItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.tileCard}
                      onClick={item.onClick}
                      title={item.desc}
                    >
                      <span className={styles.tileIcon}>{item.icon}</span>
                      <span className={styles.tileLabel}>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Section 1.5: Ready-Made Pre-built Sections */}
            {prebuiltSections.length > 0 && (
              <div className={styles.blockCategory}>
                <div className={styles.blockCategoryHeader}>
                  <span className={styles.blockCategoryTitle}>بخش‌های آماده (Ready Sections)</span>
                </div>
                <div className={styles.tileGrid}>
                  {prebuiltSections.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={styles.tileCard}
                      onClick={item.onClick}
                      title={item.desc}
                    >
                      <span className={styles.tileIcon}>{item.icon}</span>
                      <span className={styles.tileLabel}>{item.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Section 2: Library (Category Folders -> Drill-down with Blue Return Tile) */}
            <div className={styles.blockCategory}>
              <div className={styles.blockCategoryHeader}>
                <span className={styles.blockCategoryTitle}>کتابخانه (Library)</span>
                <span className={styles.blockBreadcrumb}>
                  {q ? `نتایج جستجو (${filteredComponents.length})` : libraryCategory ? `1 ${activeCategoryLabel}` : `${props.components.length} ویجت`}
                </span>
              </div>

              {!q && !libraryCategory ? (
                <div className={styles.tileGrid}>
                  {categoryDefs
                    .filter((cat) => cat.id === "all" || props.components.some((s) => categorizeSpec(s) === cat.id))
                    .map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        className={styles.tileCard}
                        onClick={() => setLibraryCategory(cat.id)}
                        title={`باز کردن دسته ${cat.label}`}
                      >
                        <span className={styles.tileIcon}>
                          {cat.id === "all" ? <AllGridIcon /> : <FolderTileIcon />}
                        </span>
                        <span className={styles.tileLabel}>{cat.label}</span>
                      </button>
                    ))}
                </div>
              ) : (
                <div className={styles.tileGrid}>
                  {!q && libraryCategory && (
                    <button
                      type="button"
                      className={`${styles.tileCard} ${styles.tileCardReturn}`}
                      onClick={() => setLibraryCategory(null)}
                      title="بازگشت به دسته‌بندی‌ها"
                    >
                      <span className={styles.tileIcon}>
                        <ReturnArrowIcon />
                      </span>
                      <span className={styles.tileLabel}>بازگشت</span>
                    </button>
                  )}
                  {filteredComponents.map((spec) => (
                    <button
                      key={`${spec.id}@${spec.version}`}
                      type="button"
                      className={styles.tileCard}
                      onClick={() => {
                        props.onAdd(target.id, "component", spec);
                        setLeftTab("layers");
                      }}
                      title={`${localize(spec.name, "fa")} (${spec.key} · نسخه ${spec.version})`}
                    >
                      <span className={styles.tileIcon}>
                        <ComponentTileSvg componentKey={spec.key} />
                      </span>
                      <span className={styles.tileLabel}>{localize(spec.name, "fa")}</span>
                    </button>
                  ))}
                  {filteredComponents.length === 0 && (
                    <div className={styles.blocksEmptyHint}>کامپوننتی یافت نشد</div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
