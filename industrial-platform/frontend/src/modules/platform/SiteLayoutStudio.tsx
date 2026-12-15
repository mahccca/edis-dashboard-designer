import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { http } from "../../shared/api/http";
import type { DocumentContent, PageSummary, Project } from "../../shared/api/types";
import { history, type History } from "../../shared/document-engine";
import { localize } from "../../shared/i18n";
import {
  fetchProjectSiteLayout,
  fetchProjectSiteLayoutHistory,
  loadSiteLayout,
  projectThemeToCssVars,
  saveProjectSiteLayoutRemote,
  saveSiteLayout,
  SiteFooter,
  SiteHeader,
  type FooterConfig,
  type HeaderConfig,
  type HeaderKpiWidget,
  type HeaderSectionId,
  type MenuItemConfig,
  type ProjectThemeConfig,
  type SiteLayoutConfig,
  type SiteLayoutDragKind,
  type SiteLayoutDropTarget,
  type ThemeTogglePlacement,
} from "../../shared/site-layout";
import { testApiEndpoint } from "../../shared/site-layout/kpi-api";
import type { AppearanceMode } from "../../shared/style-engine/parts";
import type { ResponsiveViewport } from "../../shared/rendering/DocumentRenderer";
import { ViewportSwitcher } from "../../shared/ui/ViewportSwitcher";
import ui from "../../shared/ui/controls.module.css";
import { ThemeToggle } from "../../shared/ui/ThemeToggle";
import { ResizeHandle, usePanelWidth } from "../page-builder/ResizeHandle";
import {
  appendSiteLayoutHistory,
  loadSiteLayoutHistory,
  SiteLayoutHistoryDrawer,
  type SiteLayoutHistoryEntry,
} from "./SiteLayoutHistoryDrawer";
import {
  CheckIcon,
  ClockIcon,
  EyeIcon,
  MoonIcon,
  RedoIcon,
  RotateCcwIcon,
  SaveIcon,
  SunIcon,
  SyncIcon,
  ThemeStudioLogoIcon,
  UndoIcon,
} from "./SiteLayoutIcons";
import { SiteLayoutInspector } from "./SiteLayoutInspector";
import { SiteLayoutLayersPanel } from "./SiteLayoutLayersPanel";
import {
  buildSiteLayoutTree,
  DEFAULT_HEADER_ORDER,
  flattenLayers,
  PLACEMENT_OPTIONS,
  type SiteThemePreset,
} from "./siteLayoutNodes";
import styles from "./SiteLayoutStudio.module.css";

interface Props {
  project: Project;
  appearanceMode?: AppearanceMode;
  onOpenPage?: (page: PageSummary) => void;
  embedded?: boolean;
}

export function SiteLayoutStudio({
  project,
  appearanceMode = "night",
  onOpenPage,
  embedded = false,
}: Props) {
  const initialLayout = useMemo(
    () => loadSiteLayout(project.id, project.name, project.slug),
    [project.id, project.name, project.slug],
  );

  const [docHistory, setDocHistory] = useState<History<SiteLayoutConfig>>(() =>
    history.init(initialLayout),
  );
  const [saved, setSaved] = useState<SiteLayoutConfig>(initialLayout);
  const [selectedId, setSelectedId] = useState<string>("site-root");
  const [previewMode, setPreviewMode] = useState<AppearanceMode>(appearanceMode);
  const [viewport, setViewport] = useState<ResponsiveViewport>("desktop");

  useEffect(() => {
    setPreviewMode(appearanceMode);
  }, [appearanceMode]);
  const [previewPath, setPreviewPath] = useState<string>("/");
  const [pages, setPages] = useState<PageSummary[]>([]);
  const [toastMsg, setToastMsg] = useState<{ text: string; tone?: "success" | "info" } | null>(null);
  const [apiTestResults, setApiTestResults] = useState<
    Record<string, { loading?: boolean; result?: string; error?: string }>
  >({});

  // History Drawer state
  const [showHistory, setShowHistory] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<SiteLayoutHistoryEntry[]>(() =>
    loadSiteLayoutHistory(project.id),
  );

  // Resizable left panel width matching Page Builder
  const layersSize = usePanelWidth("ip.studio.themeLayersWidth", 290, 220, 520);

  // Canvas Drag & Drop State
  const [canvasDragActiveId, setCanvasDragActiveId] = useState<string | null>(null);
  const [canvasDragKind, setCanvasDragKind] = useState<SiteLayoutDragKind | null>(null);
  const [canvasDropTarget, setCanvasDropTarget] = useState<SiteLayoutDropTarget | null>(null);
  const [dragOverThemePlacement, setDragOverThemePlacement] =
    useState<ThemeTogglePlacement | null>(null);

  // Sync theme across all pages state
  const [syncingTheme, setSyncingTheme] = useState(false);
  const [syncResult, setSyncResult] = useState<{ text: string; error?: boolean } | null>(null);

  // Re-initialize if project switches, then hydrate from server DB
  useEffect(() => {
    let cancelled = false;
    const fresh = loadSiteLayout(project.id, project.name, project.slug);
    setDocHistory(history.init(fresh));
    setSaved(fresh);
    setHistoryEntries(loadSiteLayoutHistory(project.id));
    setSelectedId("site-root");

    fetchProjectSiteLayout(project.id, project.name, project.slug).then((res) => {
      if (cancelled || !res.fromServer) return;
      setDocHistory(history.init(res.layout));
      setSaved(res.layout);
    });
    fetchProjectSiteLayoutHistory(project.id).then((items) => {
      if (cancelled || !items || items.length === 0) return;
      setHistoryEntries(
        items.map((item) => ({
          id: item.id,
          versionNo: item.versionNo,
          savedAt: item.savedAt,
          summary: item.note || "ذخیره تنظیمات قالب و تم",
          config: item.config,
        })),
      );
    });

    return () => {
      cancelled = true;
    };
  }, [project.id, project.name, project.slug]);

  useEffect(() => {
    if (!showHistory) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowHistory(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showHistory]);

  useEffect(() => {
    http
      .get<{ items: PageSummary[] }>(`/projects/${project.id}/pages`)
      .then((res) => setPages(res.data.items))
      .catch(() => setPages([]));
  }, [project.id]);

  const layout = docHistory.present;
  const dirty = layout !== saved;

  const showToast = useCallback((text: string, tone: "success" | "info" = "success") => {
    setToastMsg({ text, tone });
    setTimeout(() => setToastMsg(null), 3500);
  }, []);

  const commitLayout = useCallback((updater: (prev: SiteLayoutConfig) => SiteLayoutConfig) => {
    setDocHistory((h) => history.push(h, updater(h.present)));
  }, []);

  const updateHeader = (patch: Partial<HeaderConfig>) => {
    commitLayout((prev) => ({ ...prev, header: { ...prev.header, ...patch } }));
  };

  const updateFooter = (patch: Partial<FooterConfig>) => {
    commitLayout((prev) => ({ ...prev, footer: { ...prev.footer, ...patch } }));
  };

  const updateTheme = (patch: Partial<ProjectThemeConfig>) => {
    commitLayout((prev) => ({ ...prev, theme: { ...prev.theme, ...patch } }));
  };

  // Layer tree computation
  const tree = useMemo(() => buildSiteLayoutTree(layout), [layout]);
  const flatLayers = useMemo(() => flattenLayers(tree), [tree]);
  const selectedLayerIndex = Math.max(
    1,
    flatLayers.findIndex((n) => n.id === selectedId) + 1 || 1,
  );
  const selectedNode =
    flatLayers.find((n) => n.id === selectedId) ?? flatLayers[0]!;

  // Save & Reset handlers
  const handleSave = () => {
    const note = "ذخیره تنظیمات قالب، هدر، منو و تم";
    saveSiteLayout(layout, project.slug);
    setSaved(layout);
    const localHistory = appendSiteLayoutHistory(project.id, layout, note);
    setHistoryEntries(localHistory);
    showToast("تنظیمات قالب، هدر، منو و تم با موفقیت ذخیره شد.");

    void saveProjectSiteLayoutRemote(layout, project.slug, note).then((res) => {
      if (res.savedToServer && res.historyEntry) {
        const entry: SiteLayoutHistoryEntry = {
          id: res.historyEntry.id,
          versionNo: res.historyEntry.versionNo,
          savedAt: res.historyEntry.savedAt,
          summary: res.historyEntry.note || note,
          config: res.historyEntry.config,
        };
        setHistoryEntries((prev) => {
          const filtered = prev.filter((e) => e.id !== entry.id && e.versionNo !== entry.versionNo);
          return [entry, ...filtered];
        });
      }
    });
  };

  const handleReset = () => {
    if (!dirty) return;
    setDocHistory(history.init(saved));
    showToast("تمامی تغییرات ذخیره‌نشده به آخرین وضعیت ذخیره‌شده بازنشانی شدند.", "info");
  };

  const handleRestoreHistory = (entry: SiteLayoutHistoryEntry) => {
    const cloned = JSON.parse(JSON.stringify(entry.config)) as SiteLayoutConfig;
    commitLayout(() => cloned);
    setShowHistory(false);
    showToast(`نسخهٔ ${entry.versionNo} از تاریخچه در استودیو بارگذاری شد (برای اعمال نهایی ذخیره کنید).`, "info");
  };

  const handleApplyPreset = (preset: SiteThemePreset) => {
    commitLayout((prev) => ({ ...prev, theme: preset.theme }));
    if (preset.theme.defaultAppearance === "day") {
      setPreviewMode("day");
    } else {
      setPreviewMode("night");
    }
  };

  const handleSyncThemeToAllPages = async () => {
    setSyncingTheme(true);
    setSyncResult(null);
    try {
      saveSiteLayout(layout, project.slug);
      setSaved(layout);

      const pagesRes = await http.get<{ items: PageSummary[] }>(`/projects/${project.id}/pages`);
      const allPages =
        pagesRes.data?.items && pagesRes.data.items.length > 0 ? pagesRes.data.items : pages;
      let updatedCount = 0;

      for (const p of allPages) {
        try {
          const pageRes = await http.get<{
            id: string;
            status: string;
            headRevision: number;
            document: DocumentContent;
          }>(`/pages/${p.id}`);

          const doc = pageRes.data?.document;
          if (!doc) continue;

          const revNo = pageRes.data?.headRevision ?? p.headRevision ?? 1;
          const ifMatchTag = pageRes.etag
            ? pageRes.etag.startsWith('"') || pageRes.etag.startsWith('W/"')
              ? pageRes.etag
              : `"${pageRes.etag}"`
            : `"rev-${revNo}"`;

          const nextSettings = { ...(doc.settings ?? {}) };
          if (
            layout.theme.defaultAppearance === "day" ||
            layout.theme.defaultAppearance === "night"
          ) {
            nextSettings.colorScheme = layout.theme.defaultAppearance;
          } else {
            delete nextSettings.colorScheme;
          }
          nextSettings.direction = (nextSettings.direction as string) ?? "rtl";

          const saveRes = await http.put<{ revisionNo: number }>(`/pages/${p.id}/document`, {
            body: { content: { ...doc, settings: nextSettings } },
            ifMatch: ifMatchTag,
          });
          updatedCount++;

          if (p.status === "published" || pageRes.data?.status === "published") {
            try {
              await http.post(`/pages/${p.id}/publish`, {
                body: { revisionNo: saveRes.data.revisionNo },
              });
            } catch {
              /* document update is still saved */
            }
          }
        } catch (err) {
          console.warn(`Failed to sync theme for page ${p.id}:`, err);
        }
      }

      if (
        layout.theme.defaultAppearance === "day" ||
        layout.theme.defaultAppearance === "night"
      ) {
        try {
          localStorage.setItem(
            `ip.appearanceMode.${project.slug}`,
            layout.theme.defaultAppearance,
          );
          localStorage.setItem(
            `ip.appearanceMode.${project.id}`,
            layout.theme.defaultAppearance,
          );
          localStorage.setItem("ip.appearanceMode", layout.theme.defaultAppearance);
        } catch {
          /* ignore */
        }
      }

      const updatedHistory = appendSiteLayoutHistory(
        project.id,
        layout,
        `ذخیره و همگام‌سازی سراسری روی ${updatedCount} برگه`,
      );
      setHistoryEntries(updatedHistory);

      window.dispatchEvent(
        new CustomEvent("ip-site-layout-change", { detail: { projectId: project.id } }),
      );
      window.dispatchEvent(new Event("storage"));

      setSyncResult({
        text: `قالب و تم پروژه با موفقیت روی تمامی ${updatedCount} برگه اعمال و ذخیره شد.`,
      });
      showToast(`قالب و تم با موفقیت روی تمام ${updatedCount} صفحه همگام‌سازی شد.`, "info");
    } catch {
      setSyncResult({
        text: "خطا در ارتباط با سرور برای همگام‌سازی برگه‌ها.",
        error: true,
      });
    } finally {
      setSyncingTheme(false);
    }
  };

  // Header ordering helpers
  const currentHeaderOrder: HeaderSectionId[] =
    layout.header.headerOrder && layout.header.headerOrder.length > 0
      ? layout.header.headerOrder
      : DEFAULT_HEADER_ORDER;

  const reorderHeaderBlock = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    const newOrder = [...currentHeaderOrder];
    const [moved] = newOrder.splice(fromIndex, 1);
    if (!moved) return;
    newOrder.splice(toIndex, 0, moved);
    updateHeader({ headerOrder: newOrder });
  };

  const moveHeaderBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= currentHeaderOrder.length) return;
    reorderHeaderBlock(index, target);
  };

  // Menu items CRUD
  const addMenuItem = () => {
    const newId = `menu-${Date.now()}`;
    const newItem: MenuItemConfig = {
      id: newId,
      label: { fa: "آیتم جدید", en: "New Item" },
      icon: "📌",
      link: pages[0]?.path ?? "/",
      target: "_self",
      isButton: false,
    };
    commitLayout((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        menu: { ...prev.header.menu, items: [...prev.header.menu.items, newItem] },
      },
    }));
    setSelectedId(`menu:${newId}`);
  };

  const duplicateMenuItem = (id: string) => {
    const orig = layout.header.menu.items.find((it) => it.id === id);
    if (!orig) return;
    const copyId = `menu-${Date.now()}`;
    const copy: MenuItemConfig = {
      ...orig,
      id: copyId,
      label: { fa: `${localize(orig.label, "fa")} (کپی)`, en: `${localize(orig.label, "en")} Copy` },
    };
    commitLayout((prev) => {
      const items = [...prev.header.menu.items];
      const idx = items.findIndex((it) => it.id === id);
      items.splice(idx + 1, 0, copy);
      return { ...prev, header: { ...prev.header, menu: { ...prev.header.menu, items } } };
    });
    setSelectedId(`menu:${copyId}`);
  };

  const updateMenuItem = (id: string, patch: Partial<MenuItemConfig>) => {
    commitLayout((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        menu: {
          ...prev.header.menu,
          items: prev.header.menu.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
        },
      },
    }));
  };

  const removeMenuItem = (id: string) => {
    commitLayout((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        menu: {
          ...prev.header.menu,
          items: prev.header.menu.items.filter((it) => it.id !== id),
        },
      },
    }));
    if (selectedId === `menu:${id}`) setSelectedId("menu-section");
  };

  const reorderMenuItem = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    commitLayout((prev) => {
      const items = [...prev.header.menu.items];
      const [moved] = items.splice(fromIndex, 1);
      if (!moved) return prev;
      items.splice(toIndex, 0, moved);
      return { ...prev, header: { ...prev.header, menu: { ...prev.header.menu, items } } };
    });
  };

  const moveMenuItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= layout.header.menu.items.length) return;
    reorderMenuItem(index, target);
  };

  // Header KPI CRUD
  const addHeaderKpi = () => {
    const newId = `kpi-${Date.now()}`;
    const newKpi: HeaderKpiWidget = {
      id: newId,
      label: { fa: "شاخص جدید", en: "New KPI" },
      value: "100",
      unit: "kW",
      status: "good",
      icon: "⚡",
    };
    commitLayout((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        kpiWidgets: [...(prev.header.kpiWidgets ?? []), newKpi],
      },
    }));
    setSelectedId(`kpi:${newId}`);
  };

  const duplicateHeaderKpi = (id: string) => {
    const orig = (layout.header.kpiWidgets ?? []).find((k) => k.id === id);
    if (!orig) return;
    const copyId = `kpi-${Date.now()}`;
    const copy: HeaderKpiWidget = {
      ...orig,
      id: copyId,
      label: { fa: `${localize(orig.label, "fa")} (کپی)`, en: `${localize(orig.label, "en")} Copy` },
    };
    commitLayout((prev) => {
      const list = [...(prev.header.kpiWidgets ?? [])];
      const idx = list.findIndex((k) => k.id === id);
      list.splice(idx + 1, 0, copy);
      return { ...prev, header: { ...prev.header, kpiWidgets: list } };
    });
    setSelectedId(`kpi:${copyId}`);
  };

  const updateHeaderKpi = (id: string, patch: Partial<HeaderKpiWidget>) => {
    commitLayout((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        kpiWidgets: (prev.header.kpiWidgets ?? []).map((k) =>
          k.id === id ? { ...k, ...patch } : k,
        ),
      },
    }));
  };

  const removeHeaderKpi = (id: string) => {
    commitLayout((prev) => ({
      ...prev,
      header: {
        ...prev.header,
        kpiWidgets: (prev.header.kpiWidgets ?? []).filter((k) => k.id !== id),
      },
    }));
    if (selectedId === `kpi:${id}`) setSelectedId("slot:kpis");
  };

  const reorderHeaderKpi = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    commitLayout((prev) => {
      const items = [...(prev.header.kpiWidgets ?? [])];
      const [moved] = items.splice(fromIndex, 1);
      if (!moved) return prev;
      items.splice(toIndex, 0, moved);
      return { ...prev, header: { ...prev.header, kpiWidgets: items } };
    });
  };

  const moveHeaderKpi = (index: number, delta: -1 | 1) => {
    const items = layout.header.kpiWidgets ?? [];
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    reorderHeaderKpi(index, target);
  };

  // Footer links CRUD
  const addFooterLink = () => {
    const newId = `flink-${Date.now()}`;
    const newLink: MenuItemConfig = {
      id: newId,
      label: { fa: "لینک جدید", en: "New Link" },
      link: pages[0]?.path ?? "/",
      target: "_self",
    };
    commitLayout((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        links: [...(prev.footer.links ?? []), newLink],
      },
    }));
    setSelectedId(`footerLink:${newId}`);
  };

  const duplicateFooterLink = (id: string) => {
    const orig = (layout.footer.links ?? []).find((l) => l.id === id);
    if (!orig) return;
    const copyId = `flink-${Date.now()}`;
    const copy: MenuItemConfig = {
      ...orig,
      id: copyId,
      label: { fa: `${localize(orig.label, "fa")} (کپی)`, en: `${localize(orig.label, "en")} Copy` },
    };
    commitLayout((prev) => {
      const list = [...(prev.footer.links ?? [])];
      const idx = list.findIndex((l) => l.id === id);
      list.splice(idx + 1, 0, copy);
      return { ...prev, footer: { ...prev.footer, links: list } };
    });
    setSelectedId(`footerLink:${copyId}`);
  };

  const updateFooterLink = (id: string, patch: Partial<MenuItemConfig>) => {
    commitLayout((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        links: (prev.footer.links ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l)),
      },
    }));
  };

  const removeFooterLink = (id: string) => {
    commitLayout((prev) => ({
      ...prev,
      footer: {
        ...prev.footer,
        links: (prev.footer.links ?? []).filter((l) => l.id !== id),
      },
    }));
    if (selectedId === `footerLink:${id}`) setSelectedId("footer");
  };

  const reorderFooterLink = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    commitLayout((prev) => {
      const links = [...(prev.footer.links ?? [])];
      const [moved] = links.splice(fromIndex, 1);
      if (!moved) return prev;
      links.splice(toIndex, 0, moved);
      return { ...prev, footer: { ...prev.footer, links } };
    });
  };

  const moveFooterLink = (index: number, delta: -1 | 1) => {
    const links = layout.footer.links ?? [];
    const target = index + delta;
    if (target < 0 || target >= links.length) return;
    reorderFooterLink(index, target);
  };

  // Canvas Drag & Drop handlers
  const handleCanvasSelect = (id: string, kind: SiteLayoutDragKind) => {
    void kind;
    setSelectedId(id);
  };

  const handleCanvasDragStart = (id: string, kind: SiteLayoutDragKind) => {
    setCanvasDragActiveId(id);
    setCanvasDragKind(kind);
    setCanvasDropTarget(null);
    setSelectedId(id);
  };

  const handleCanvasDragOver = (
    id: string,
    kind: SiteLayoutDragKind,
    placement: "before" | "after",
  ) => {
    void kind;
    if (id === canvasDragActiveId) return;
    setCanvasDropTarget({ targetId: id, placement });
  };

  const handleCanvasDragLeave = (id: string) => {
    if (canvasDropTarget?.targetId === id) {
      setCanvasDropTarget(null);
    }
  };

  const handleCanvasDrop = (targetId: string, placement: "before" | "after") => {
    if (!canvasDragActiveId || canvasDragActiveId === targetId) {
      setCanvasDragActiveId(null);
      setCanvasDragKind(null);
      setCanvasDropTarget(null);
      return;
    }

    if (canvasDragActiveId.startsWith("slot:") && targetId.startsWith("slot:")) {
      const fromSlot = canvasDragActiveId.replace("slot:", "") as HeaderSectionId;
      const toSlot = targetId.replace("slot:", "") as HeaderSectionId;
      const fromIdx = currentHeaderOrder.indexOf(fromSlot);
      const toIdx = currentHeaderOrder.indexOf(toSlot);
      if (fromIdx !== -1 && toIdx !== -1) {
        const newOrder = [...currentHeaderOrder];
        const [moved] = newOrder.splice(fromIdx, 1);
        if (moved) {
          const newToIdx = newOrder.indexOf(toSlot);
          const insertIdx = placement === "after" ? newToIdx + 1 : newToIdx;
          newOrder.splice(insertIdx, 0, moved);
          updateHeader({ headerOrder: newOrder });
        }
      }
    } else if (canvasDragActiveId.startsWith("menu:") && targetId.startsWith("menu:")) {
      const fromId = canvasDragActiveId.replace("menu:", "");
      const toId = targetId.replace("menu:", "");
      commitLayout((prev) => {
        const items = [...prev.header.menu.items];
        const fromIdx = items.findIndex((it) => it.id === fromId);
        const toIdx = items.findIndex((it) => it.id === toId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const [moved] = items.splice(fromIdx, 1);
        if (!moved) return prev;
        const newToIdx = items.findIndex((it) => it.id === toId);
        const insertIdx = placement === "after" ? newToIdx + 1 : newToIdx;
        items.splice(insertIdx, 0, moved);
        return { ...prev, header: { ...prev.header, menu: { ...prev.header.menu, items } } };
      });
    } else if (canvasDragActiveId.startsWith("kpi:") && targetId.startsWith("kpi:")) {
      const fromId = canvasDragActiveId.replace("kpi:", "");
      const toId = targetId.replace("kpi:", "");
      commitLayout((prev) => {
        const kpis = [...(prev.header.kpiWidgets ?? [])];
        const fromIdx = kpis.findIndex((k) => k.id === fromId);
        const toIdx = kpis.findIndex((k) => k.id === toId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const [moved] = kpis.splice(fromIdx, 1);
        if (!moved) return prev;
        const newToIdx = kpis.findIndex((k) => k.id === toId);
        const insertIdx = placement === "after" ? newToIdx + 1 : newToIdx;
        kpis.splice(insertIdx, 0, moved);
        return { ...prev, header: { ...prev.header, kpiWidgets: kpis } };
      });
    } else if (canvasDragActiveId.startsWith("footerLink:") && targetId.startsWith("footerLink:")) {
      const fromId = canvasDragActiveId.replace("footerLink:", "");
      const toId = targetId.replace("footerLink:", "");
      commitLayout((prev) => {
        const links = [...(prev.footer.links ?? [])];
        const fromIdx = links.findIndex((l) => l.id === fromId);
        const toIdx = links.findIndex((l) => l.id === toId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const [moved] = links.splice(fromIdx, 1);
        if (!moved) return prev;
        const newToIdx = links.findIndex((l) => l.id === toId);
        const insertIdx = placement === "after" ? newToIdx + 1 : newToIdx;
        links.splice(insertIdx, 0, moved);
        return { ...prev, footer: { ...prev.footer, links } };
      });
    }

    setCanvasDragActiveId(null);
    setCanvasDragKind(null);
    setCanvasDropTarget(null);
  };

  const handleCanvasDragEnd = () => {
    setCanvasDragActiveId(null);
    setCanvasDragKind(null);
    setCanvasDropTarget(null);
    setDragOverThemePlacement(null);
  };

  const handleDropThemePlacement = (placement: ThemeTogglePlacement) => {
    commitLayout((prev) => ({
      ...prev,
      themeTogglePlacement: placement,
      header: { ...prev.header, themeTogglePlacement: placement },
      footer: { ...prev.footer, themeTogglePlacement: placement },
    }));
    setCanvasDragActiveId(null);
    setCanvasDragKind(null);
    setCanvasDropTarget(null);
    setDragOverThemePlacement(null);
    const opt = PLACEMENT_OPTIONS.find((p) => p.id === placement);
    showToast(`موقعیت دکمه تم به «${opt?.title ?? placement}» منتقل شد.`, "info");
  };

  const handleTestKpiApi = async (kpi: HeaderKpiWidget) => {
    if (!kpi.apiUrl) return;
    setApiTestResults((prev) => ({ ...prev, [kpi.id]: { loading: true } }));
    const res = await testApiEndpoint(kpi.apiUrl, kpi.apiMethod || "GET", kpi.apiJsonPath);
    if (res.success) {
      setApiTestResults((prev) => ({
        ...prev,
        [kpi.id]: {
          loading: false,
          result: `موفق! مقدار دریافت‌شده: ${res.formatted ?? "—"}`,
        },
      }));
      if (res.formatted) {
        updateHeaderKpi(kpi.id, { value: res.formatted });
      }
    } else {
      setApiTestResults((prev) => ({
        ...prev,
        [kpi.id]: {
          loading: false,
          error: res.error || "خطا در برقراری ارتباط با API",
        },
      }));
    }
  };

  const currentPageSummary = pages.find((p) => p.path === previewPath);
  const themeVars = projectThemeToCssVars(layout.theme, previewMode);
  const activeHash = useMemo(() => JSON.stringify(layout), [layout]);

  return (
    <div
      className={`${styles.studio} ${embedded ? styles.studioEmbedded : ""}`}
      dir="rtl"
    >
      {/* TOP BAR (Consistent with Page Builder Editor) */}
      <header className={styles.topBar}>
        <div className={styles.projectInfo}>
          <div className={styles.projectGlyph} aria-hidden="true">
            <ThemeStudioLogoIcon size={16} />
          </div>
          <div className={styles.projectTitles}>
            <strong className={styles.projectTitle}>قالب و تم سایت</strong>
            <code className={styles.projectSlug}>{project.slug}</code>
          </div>
        </div>

        <span className={styles.spacer} />

        {/* Responsive Viewport Switcher */}
        <ViewportSwitcher value={viewport} onChange={setViewport} />

        {/* Preview Night/Day Pill Toggle */}
        <div className={styles.themeToggleGroup} role="group" aria-label="حالت پیش‌نمایش">
          <button
            type="button"
            className={previewMode === "night" ? styles.themeActiveNight : ""}
            onClick={() => setPreviewMode("night")}
            title="پیش‌نمایش در حالت شب"
            aria-pressed={previewMode === "night"}
          >
            <MoonIcon size={13} />
            <span>شب</span>
          </button>
          <button
            type="button"
            className={previewMode === "day" ? styles.themeActiveDay : ""}
            onClick={() => setPreviewMode("day")}
            title="پیش‌نمایش در حالت روز"
            aria-pressed={previewMode === "day"}
          >
            <SunIcon size={13} />
            <span>روز</span>
          </button>
        </div>

        {/* Undo / Redo History Group */}
        <div className={styles.historyGroup}>
          <button
            type="button"
            disabled={!docHistory.past.length}
            onClick={() => setDocHistory(history.undo(docHistory))}
            title="واگرد (Undo)"
            aria-label="واگرد"
          >
            <UndoIcon size={13} />
          </button>
          <button
            type="button"
            disabled={!docHistory.future.length}
            onClick={() => setDocHistory(history.redo(docHistory))}
            title="ازنو (Redo)"
            aria-label="ازنو"
          >
            <RedoIcon size={13} />
          </button>
        </div>

        {/* Saved Status Pill (opens history drawer) */}
        <button
          type="button"
          className={`${styles.savedPill} ${showHistory ? styles.historyToggleBtnActive : ""}`}
          onClick={() => setShowHistory((v) => !v)}
          title={
            dirty
              ? "تغییرات ذخیره‌نشده دارید — کلیک برای تاریخچه"
              : "تمامی تغییرات ذخیره شده‌اند — کلیک برای تاریخچه"
          }
          aria-expanded={showHistory}
        >
          <span className={`${styles.savedPillDot} ${dirty ? styles.savedPillDotDirty : ""}`} />
          <span>{dirty ? "ذخیره نشده" : "Saved layout"}</span>
        </button>

        {/* History Drawer Toggle Button */}
        <button
          type="button"
          className={`${styles.historyToggleBtn} ${
            showHistory ? styles.historyToggleBtnActive : ""
          }`}
          onClick={() => setShowHistory((v) => !v)}
          title="مشاهده تاریخچه نسخه‌های قالب و تم (کلیک مجدد برای بستن)"
          aria-expanded={showHistory}
        >
          <ClockIcon size={13} />
          <span>تاریخچه نسخه‌ها</span>
          {historyEntries.length > 0 && (
            <span className={styles.historyBadge}>{historyEntries.length}</span>
          )}
        </button>

        {/* Reset to Saved State Button */}
        <button
          type="button"
          className={styles.resetBtn}
          disabled={!dirty}
          onClick={handleReset}
          title={
            dirty
              ? "بازنشانی تغییرات به آخرین وضعیت ذخیره‌شده"
              : "هیچ تغییری برای بازنشانی وجود ندارد"
          }
        >
          <RotateCcwIcon size={12} />
          <span>Reset</span>
        </button>

        {/* Save Button */}
        <button
          type="button"
          className={styles.saveBtn}
          disabled={!dirty}
          onClick={handleSave}
          aria-label="ذخیره"
        >
          {dirty && <span className={styles.dirtyBadge} aria-hidden="true" />}
          <SaveIcon size={13} />
          <span>ذخیره</span>
        </button>

        {/* Sync to All Pages Button */}
        <button
          type="button"
          className={styles.syncBtn}
          disabled={syncingTheme}
          onClick={handleSyncThemeToAllPages}
          title="اعمال و همگام‌سازی تم و رنگ‌های پروژه روی تمامی صفحات موجود"
        >
          <SyncIcon size={13} />
          <span>{syncingTheme ? "در حال همگام‌سازی…" : "همگام‌سازی صفحات"}</span>
        </button>
      </header>

      {/* 3-PANE WORKSPACE (Matches Page Builder Architecture) */}
      <div
        className={styles.workspace}
        style={{ "--layers-width": `${layersSize.width}px` } as CSSProperties}
      >
        {/* Pane 1: Left / Start Column (Blocks / Layers N) */}
        <div className={styles.layersColumn}>
          <SiteLayoutLayersPanel
            layout={layout}
            selectedId={selectedNode.id}
            onSelect={setSelectedId}
            onAddMenuItem={addMenuItem}
            onAddHeaderKpi={addHeaderKpi}
            onAddFooterLink={addFooterLink}
            onReorderHeaderBlock={reorderHeaderBlock}
            onReorderMenuItem={reorderMenuItem}
            onReorderHeaderKpi={reorderHeaderKpi}
            onReorderFooterLink={reorderFooterLink}
            onQuickBrandColor={(hex) => updateTheme({ brandColor: hex })}
            onQuickToggleHeader={() => updateHeader({ enabled: !layout.header.enabled })}
            onQuickToggleFooter={() => updateFooter({ enabled: !layout.footer.enabled })}
            onQuickDataEnv={(mode) =>
              commitLayout((prev) => ({ ...prev, dataEnvironment: mode }))
            }
            onApplyPreset={handleApplyPreset}
          />
          <ResizeHandle size={layersSize} label="تغییر اندازهٔ پنل لایه‌های قالب" />
        </div>

        {/* Pane 2: Center Live Interactive Preview Canvas */}
        <main
          className={`${styles.previewPanel} ${
            previewMode === "day" ? styles.canvasDay : styles.canvasNight
          }`}
        >
          <div className={styles.previewToolbar}>
            <div className={styles.previewTitle}>
              <EyeIcon size={14} />
              <span>پیش‌نمایش زنده پوسته سایت</span>
              <code className={styles.projectSlug} dir="ltr">
                {previewPath}
              </code>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {currentPageSummary && onOpenPage && (
                <button
                  type="button"
                  className={styles.syncBtn}
                  style={{
                    fontSize: "0.74rem",
                    height: 28,
                    padding: "0 10px",
                    borderColor: "rgba(56, 189, 248, 0.4)",
                    color: "#38bdf8",
                  }}
                  onClick={() => onOpenPage(currentPageSummary)}
                  title="باز کردن این صفحه در صفحه‌ساز"
                >
                  ویرایش این صفحه ↗
                </button>
              )}
              <button
                type="button"
                className={styles.syncBtn}
                style={{ fontSize: "0.74rem", height: 28, padding: "0 10px" }}
                onClick={() => setPreviewPath("/")}
              >
                بازنشانی مسیر
              </button>
            </div>
          </div>

          <div className={styles.canvasScroll}>
            <div
              className={`${styles.previewCanvas} ${
                viewport === "tablet"
                  ? styles.previewCanvasTablet
                  : viewport === "mobile"
                  ? styles.previewCanvasMobile
                  : ""
              }`}
              data-viewport={viewport}
              data-theme={previewMode}
              style={themeVars as CSSProperties}
            >
              {/* Visual Canvas Drag & Drop Hint Bar */}
              <div className={styles.canvasInteractiveBanner}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className={styles.canvasBannerPill}>Canvas Interactive</span>
                  <span>
                    روی هر المان هدر، منو، KPI یا فوتر کلیک کنید تا مستقیماً انتخاب و تنظیم شود (یا برای چیدمان بکشید).
                  </span>
                </div>
                <span style={{ fontSize: "0.74rem", opacity: 0.9 }}>
                  انتخاب فعلی:{" "}
                  <code dir="ltr" style={{ color: "#38bdf8" }}>
                    {selectedNode.id}
                  </code>
                </span>
              </div>

              {/* Live Header Rendering */}
              <SiteHeader
                config={layout.header}
                theme={layout.theme}
                appearanceMode={previewMode}
                onAppearanceModeChange={setPreviewMode}
                siteSlug={project.slug}
                currentPath={previewPath}
                onNavigate={(path) => setPreviewPath(path)}
                dataMode={layout.dataEnvironment ?? "auto"}
                showDataModeBadge={
                  layout.showDataModeBadge ?? layout.header.showDataModeBadge ?? true
                }
                canvasDrag={{
                  enabled: true,
                  activeId: canvasDragActiveId,
                  dropTarget: canvasDropTarget,
                  selectedId: selectedNode.id,
                  onSelect: handleCanvasSelect,
                  onDragStart: handleCanvasDragStart,
                  onDragOver: handleCanvasDragOver,
                  onDragLeave: handleCanvasDragLeave,
                  onDrop: handleCanvasDrop,
                  onDragEnd: handleCanvasDragEnd,
                }}
              />

              {/* Scrollable Mock Body */}
              <div className={styles.previewBody}>
                <div className={styles.mockCard}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <h2
                      style={{
                        margin: 0,
                        fontSize: "1.12rem",
                        color: "var(--color-text-primary, #e6edf3)",
                      }}
                    >
                      نمای زنده صفحه:{" "}
                      <code dir="ltr" style={{ color: "var(--color-brand, #38bdf8)" }}>
                        {previewPath}
                      </code>
                    </h2>
                    <span className={ui.hint}>اسکرول کنید تا چسبندگی هدر و فوتر را ببینید</span>
                  </div>
                  <p
                    style={{
                      margin: 0,
                      color: "var(--color-text-muted, #8b98a5)",
                      lineHeight: 1.6,
                      fontSize: "0.86rem",
                    }}
                  >
                    این ناحیه پیش‌نمایش محتوای صفحات سایت است. رنگ برند، سطوح، منو، لوگو، شاخص‌های هدر و فوتر به صورت لحظه‌ای اینجا نمایش داده می‌شوند.
                  </p>
                </div>

                <div className={styles.mockGrid}>
                  <div className={styles.mockCard}>
                    <div
                      style={{
                        fontSize: "0.82rem",
                        color: "var(--color-text-muted, #8b98a5)",
                      }}
                    >
                      وضعیت خط تولید
                    </div>
                    <div
                      style={{
                        fontSize: "1.65rem",
                        fontWeight: 700,
                        color: "var(--color-brand, #38bdf8)",
                      }}
                    >
                      ۹۸.۴٪
                    </div>
                    <div style={{ fontSize: "0.74rem", color: "#3fb950" }}>
                      عملکرد بهینه و پایدار
                    </div>
                  </div>
                  <div className={styles.mockCard}>
                    <div
                      style={{
                        fontSize: "0.82rem",
                        color: "var(--color-text-muted, #8b98a5)",
                      }}
                    >
                      دمای محفظه واکنش
                    </div>
                    <div
                      style={{
                        fontSize: "1.65rem",
                        fontWeight: 700,
                        color: "var(--color-text-primary, #e6edf3)",
                      }}
                    >
                      ۲۸۴.۶ °C
                    </div>
                    <div
                      style={{
                        fontSize: "0.74rem",
                        color: "var(--color-text-muted, #8b98a5)",
                      }}
                    >
                      محدوده مجاز فرآیند
                    </div>
                  </div>
                  <div className={styles.mockCard}>
                    <div
                      style={{
                        fontSize: "0.82rem",
                        color: "var(--color-text-muted, #8b98a5)",
                      }}
                    >
                      فشار مخزن ۳
                    </div>
                    <div
                      style={{
                        fontSize: "1.65rem",
                        fontWeight: 700,
                        color: "var(--color-text-primary, #e6edf3)",
                      }}
                    >
                      ۶.۲ Bar
                    </div>
                    <div style={{ fontSize: "0.74rem", color: "#3fb950" }}>
                      تنظیم خودکار شیر فشارشکن
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Footer Rendering */}
              <SiteFooter
                config={layout.footer}
                theme={layout.theme}
                appearanceMode={previewMode}
                onAppearanceModeChange={setPreviewMode}
                themeTogglePlacement={
                  layout.header.themeTogglePlacement ?? layout.themeTogglePlacement
                }
                siteSlug={project.slug}
                onNavigate={(path) => setPreviewPath(path)}
                canvasDrag={{
                  enabled: true,
                  activeId: canvasDragActiveId,
                  dropTarget: canvasDropTarget,
                  selectedId: selectedNode.id,
                  onSelect: (id, kind) => handleCanvasSelect(id, kind as SiteLayoutDragKind),
                  onDragStart: (id, kind) =>
                    handleCanvasDragStart(id, kind as SiteLayoutDragKind),
                  onDragOver: (id, kind, placement) =>
                    handleCanvasDragOver(id, kind as SiteLayoutDragKind, placement),
                  onDragLeave: handleCanvasDragLeave,
                  onDrop: handleCanvasDrop,
                  onDragEnd: handleCanvasDragEnd,
                }}
              />

              {/* Floating theme toggle preview inside canvas if selected */}
              {((layout.header.themeTogglePlacement ?? layout.themeTogglePlacement) ===
                "floating-bottom-left" ||
                (layout.header.themeTogglePlacement ?? layout.themeTogglePlacement) ===
                  "floating-bottom-right") && (
                <div
                  className={
                    (layout.header.themeTogglePlacement ?? layout.themeTogglePlacement) ===
                    "floating-bottom-left"
                      ? styles.previewFloatingToggleLeft
                      : styles.previewFloatingToggleRight
                  }
                  title="برای جابجایی دکمه تم، با ماوس بکشید"
                  draggable
                  onClick={() => setSelectedId("slot:themeToggle")}
                  onDragStart={(e) => {
                    e.stopPropagation();
                    e.dataTransfer.setData("text/plain", "slot:themeToggle");
                    handleCanvasDragStart("slot:themeToggle", "themeToggle");
                  }}
                  onDragEnd={handleCanvasDragEnd}
                >
                  <ThemeToggle mode={previewMode} onChange={setPreviewMode} />
                </div>
              )}

              {/* Interactive Theme Placement Drop Targets Overlay */}
              {(canvasDragKind === "themeToggle" ||
                canvasDragActiveId === "slot:themeToggle") && (
                <div className={styles.themePlacementOverlay}>
                  <div className={styles.themePlacementHeader}>
                    <span>دکمه تغییر تم را در یکی از موقعیت‌های زیر رها کنید:</span>
                    <button
                      type="button"
                      className={ui.button}
                      style={{ fontSize: "0.75rem" }}
                      onClick={handleCanvasDragEnd}
                    >
                      انصراف
                    </button>
                  </div>
                  <div className={styles.themePlacementGrid}>
                    {PLACEMENT_OPTIONS.filter((p) => p.id !== "hidden").map((target) => {
                      const isHovered = dragOverThemePlacement === target.id;
                      const isCurrent =
                        (layout.header.themeTogglePlacement ?? layout.themeTogglePlacement) ===
                        target.id;
                      return (
                        <div
                          key={target.id}
                          className={`${styles.themeDropTargetCard} ${
                            isHovered ? styles.themeDropTargetCardActive : ""
                          }`}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            e.dataTransfer.dropEffect = "move";
                            setDragOverThemePlacement(target.id);
                          }}
                          onDragLeave={() => {
                            if (dragOverThemePlacement === target.id) {
                              setDragOverThemePlacement(null);
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleDropThemePlacement(target.id);
                          }}
                          onClick={() => handleDropThemePlacement(target.id)}
                        >
                          <span className={styles.themeDropTargetTitle}>{target.title}</span>
                          <span className={styles.themeDropTargetDesc}>{target.desc}</span>
                          {isCurrent && (
                            <span className={styles.currentPlacementTag}>موقعیت فعلی</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>

        {/* Pane 3: Right / End Column (Inspector: Style vs component detail) */}
        <aside className={styles.rightColumn}>
          <SiteLayoutInspector
            project={project}
            layout={layout}
            selectedNode={selectedNode}
            selectedIndex={selectedLayerIndex}
            totalNodes={flatLayers.length}
            pages={pages}
            previewMode={previewMode}
            onPreviewModeChange={setPreviewMode}
            onSelect={setSelectedId}
            onUpdateLayout={commitLayout}
            onUpdateHeader={updateHeader}
            onUpdateFooter={updateFooter}
            onUpdateTheme={updateTheme}
            onAddMenuItem={addMenuItem}
            onDuplicateMenuItem={duplicateMenuItem}
            onUpdateMenuItem={updateMenuItem}
            onRemoveMenuItem={removeMenuItem}
            onMoveMenuItem={moveMenuItem}
            onAddHeaderKpi={addHeaderKpi}
            onDuplicateHeaderKpi={duplicateHeaderKpi}
            onUpdateHeaderKpi={updateHeaderKpi}
            onRemoveHeaderKpi={removeHeaderKpi}
            onMoveHeaderKpi={moveHeaderKpi}
            onAddFooterLink={addFooterLink}
            onDuplicateFooterLink={duplicateFooterLink}
            onUpdateFooterLink={updateFooterLink}
            onRemoveFooterLink={removeFooterLink}
            onMoveFooterLink={moveFooterLink}
            onMoveHeaderBlock={moveHeaderBlock}
            onTestKpiApi={handleTestKpiApi}
            apiTestResults={apiTestResults}
            syncingTheme={syncingTheme}
            syncResult={syncResult}
            onSyncThemeToAllPages={handleSyncThemeToAllPages}
            onApplyPreset={handleApplyPreset}
          />
        </aside>
      </div>

      {/* Collapsible Version History Drawer */}
      {showHistory && (
        <SiteLayoutHistoryDrawer
          entries={historyEntries}
          activeHash={activeHash}
          canRestore={!dirty}
          onRestore={handleRestoreHistory}
          onClose={() => setShowHistory(false)}
        />
      )}

      {/* Feedback Toast */}
      {toastMsg && (
        <div
          className={styles.successToast}
          style={
            toastMsg.tone === "info"
              ? { background: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)" }
              : undefined
          }
        >
          <CheckIcon size={15} />
          <span>{toastMsg.text}</span>
        </div>
      )}
    </div>
  );
}
