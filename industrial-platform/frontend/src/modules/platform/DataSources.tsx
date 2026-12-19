import { useEffect, useState, type FormEvent } from "react";
import { ApiError, http } from "../../shared/api/http";
import type { DataSource, Project } from "../../shared/api/types";
import ui from "../../shared/ui/controls.module.css";
import { TrashIcon } from "../../shared/ui/TrashIcon";
import styles from "./DataSources.module.css";

type SourceKind = "http_json" | "websocket_json";
type ResultMode = "scalar" | "json" | "options";
type RefreshUnit = "s" | "m" | "h";

type QueryDraft = {
  key: string;
  name: string;
  method: "GET" | "POST";
  urlPath: string;
  resultMode: ResultMode;
  jsonPath: string;
  itemsPath: string;
  matchField: string;
  matchValue: string;
  unit: string;
  bodyText: string;
  autoRefresh: boolean;
  refreshValue: number;
  refreshUnit: RefreshUnit;
};

type FormState = {
  kind: SourceKind;
  name: string;
  baseUrl: string;
  wsUrl: string;
  authHeader: string;
  authMessageText: string;
  subscribeMessageText: string;
  queries: QueryDraft[];
};

type SignalPreview = {
  path: string;
  name?: string;
  unit: string;
  resultMode?: ResultMode;
  itemsPath?: string;
  lastValue: unknown;
};

const RESULT_MODE_META: Record<ResultMode, { label: string; short: string; desc: string }> = {
  scalar: {
    label: "عدد یا متن تکی",
    short: "مقدار تکی",
    desc: "مناسب گیج، کارت KPI و نمایش یک مقدار مشخص از پاسخ API",
  },
  json: {
    label: "JSON / لیست کامل",
    short: "JSON / لیست",
    desc: "مناسب جدول، نمودار و انتخاب آزادانه فیلدها در صفحه‌ساز",
  },
  options: {
    label: "لیست گزینه‌ها",
    short: "گزینه‌ها",
    desc: "مناسب لیست کشویی (Select) و انتخاب‌گرهای چندگزینه‌ای",
  },
};

const REFRESH_PRESETS: Array<{ label: string; value: number; unit: RefreshUnit }> = [
  { label: "۵ ثانیه", value: 5, unit: "s" },
  { label: "۳۰ ثانیه", value: 30, unit: "s" },
  { label: "۱ دقیقه", value: 1, unit: "m" },
  { label: "۵ دقیقه", value: 5, unit: "m" },
  { label: "۳۰ دقیقه", value: 30, unit: "m" },
  { label: "۱ ساعت", value: 1, unit: "h" },
];

const emptyQuery = (): QueryDraft => ({
  key: "",
  name: "",
  method: "GET",
  urlPath: "/",
  resultMode: "json",
  jsonPath: "$",
  itemsPath: "",
  matchField: "",
  matchValue: "",
  unit: "",
  bodyText: "",
  autoRefresh: false,
  refreshValue: 30,
  refreshUnit: "s",
});

function slugifyKey(raw: string, fallbackIndex: number): string {
  const cleaned = raw
    .trim()
    .replace(/^\/+/, "")
    .replace(/[^a-zA-Z0-9/_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || `query-${fallbackIndex + 1}`;
}

function bodyTextFromConfig(body: unknown): string {
  if (body === undefined || body === null || body === "") return "";
  if (typeof body === "string") {
    try {
      return JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      return body;
    }
  }
  try {
    return JSON.stringify(body, null, 2);
  } catch {
    return "";
  }
}

function parseBodyText(text: string): { ok: true; value: unknown } | { ok: false; message: string } {
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(trimmed) as unknown };
  } catch {
    return { ok: false, message: "بدنهٔ درخواست POST باید JSON معتبر باشد" };
  }
}

function msFromRefresh(value: number, unit: RefreshUnit): number {
  const n = Number.isFinite(value) && value > 0 ? value : 5;
  const ms =
    unit === "h" ? Math.round(n * 3_600_000) : unit === "m" ? Math.round(n * 60_000) : Math.round(n * 1000);
  return Math.max(1000, Math.min(3_600_000, ms));
}

function refreshFromMs(ms: unknown): { refreshValue: number; refreshUnit: RefreshUnit } {
  const n = typeof ms === "number" && Number.isFinite(ms) ? ms : 5000;
  if (n >= 3_600_000 && n % 3_600_000 === 0) {
    return { refreshValue: n / 3_600_000, refreshUnit: "h" };
  }
  if (n >= 60_000 && n % 60_000 === 0) {
    return { refreshValue: n / 60_000, refreshUnit: "m" };
  }
  return { refreshValue: Math.max(1, Math.round(n / 1000)), refreshUnit: "s" };
}

function formatRefreshLabel(value: number, unit: RefreshUnit): string {
  if (unit === "h") return `هر ${value} ساعت`;
  return unit === "m" ? `هر ${value} دقیقه` : `هر ${value} ثانیه`;
}

const emptyForm = (kind: SourceKind = "http_json"): FormState => ({
  kind,
  name: "",
  baseUrl: "",
  wsUrl: "",
  authHeader: "",
  authMessageText: "",
  subscribeMessageText: "",
  queries: [emptyQuery()],
});

const WS_EXAMPLE: FormState = {
  kind: "websocket_json",
  name: "استریم زنده SCADA (WebSocket)",
  baseUrl: "",
  wsUrl: "ws://10.8.0.2:4000/ws",
  authHeader: "",
  authMessageText: "",
  subscribeMessageText: JSON.stringify(
    {
      type: "subscribe",
      subscriptionId: "sub-1",
      signals: ["site/power", "site/voltage"],
      immediate: true,
    },
    null,
    2,
  ),
  queries: [
    {
      key: "ws/snapshot",
      name: "پیام زنده تله‌متری (JSON کامل)",
      method: "GET",
      urlPath: "/",
      resultMode: "json",
      jsonPath: "$",
      itemsPath: "",
      matchField: "type",
      matchValue: "subscription.snapshot",
      unit: "",
      bodyText: "",
      autoRefresh: true,
      refreshValue: 5,
      refreshUnit: "s",
    },
  ],
};

function parseResultMode(raw: unknown): ResultMode {
  if (raw === "json" || raw === "options") return raw;
  return "scalar";
}

const WATCHLISTS_EXAMPLE: FormState = {
  kind: "http_json",
  name: "SCADA Watchlists",
  baseUrl: "http://10.8.0.2:4000",
  wsUrl: "",
  authHeader: "",
  authMessageText: "",
  subscribeMessageText: "",
  queries: [
    {
      key: "watchlists/signals",
      name: "سیگنال‌های watchlist (آپشن‌ها)",
      method: "GET",
      urlPath: "/api/public/subscriptions/watchlists",
      resultMode: "options",
      jsonPath: "$",
      itemsPath: "signals",
      matchField: "",
      matchValue: "",
      unit: "",
      bodyText: "",
      autoRefresh: true,
      refreshValue: 1,
      refreshUnit: "m",
    },
    {
      key: "watchlists/all",
      name: "همه watchlistها (JSON کامل)",
      method: "GET",
      urlPath: "/api/public/subscriptions/watchlists",
      resultMode: "json",
      jsonPath: "$",
      itemsPath: "",
      matchField: "",
      matchValue: "",
      unit: "",
      bodyText: "",
      autoRefresh: true,
      refreshValue: 1,
      refreshUnit: "m",
    },
    {
      key: "watchlists/first-name",
      name: "نام اولین watchlist",
      method: "GET",
      urlPath: "/api/public/subscriptions/watchlists",
      resultMode: "scalar",
      jsonPath: "0.name",
      itemsPath: "",
      matchField: "",
      matchValue: "",
      unit: "",
      bodyText: "",
      autoRefresh: false,
      refreshValue: 5,
      refreshUnit: "m",
    },
  ],
};

const SITES_EXAMPLE: FormState = {
  kind: "http_json",
  name: "اطلاعات سایت‌ها",
  baseUrl: "http://10.8.0.2:4000",
  wsUrl: "",
  authHeader: "",
  authMessageText: "",
  subscribeMessageText: "",
  queries: [
    {
      key: "sites/all",
      name: "همه سایت‌ها (JSON کامل)",
      method: "GET",
      urlPath: "/api/v1/public/sites",
      resultMode: "json",
      jsonPath: "$",
      itemsPath: "",
      matchField: "",
      matchValue: "",
      unit: "",
      bodyText: "",
      autoRefresh: true,
      refreshValue: 30,
      refreshUnit: "s",
    },
    {
      key: "sites/totals",
      name: "مقادیر تجمعی هر سایت",
      method: "GET",
      urlPath: "/api/v1/public/sites",
      resultMode: "options",
      jsonPath: "$",
      itemsPath: "totals",
      matchField: "",
      matchValue: "",
      unit: "",
      bodyText: "",
      autoRefresh: true,
      refreshValue: 30,
      refreshUnit: "s",
    },
    {
      key: "sites/list",
      name: "لیست سایت‌ها",
      method: "GET",
      urlPath: "/api/v1/public/sites",
      resultMode: "options",
      jsonPath: "$",
      itemsPath: "",
      matchField: "",
      matchValue: "",
      unit: "",
      bodyText: "",
      autoRefresh: false,
      refreshValue: 10,
      refreshUnit: "m",
    },
  ],
};

const UNITS = ["", "W", "kW", "MW", "Wh", "kWh", "MWh", "V", "A", "Hz", "°C", "%", "W/m2", "h"];

function formatPreviewValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function formFromSource(ds: DataSource): FormState {
  const cfg = ds.config ?? {};
  const kind: SourceKind = ds.kind === "websocket_json" ? "websocket_json" : "http_json";
  const headers = cfg.headers && typeof cfg.headers === "object" ? (cfg.headers as Record<string, string>) : {};
  const auth = headers.Authorization ?? headers.authorization ?? "";
  const queries = Array.isArray(cfg.queries)
    ? (cfg.queries as Array<Partial<QueryDraft> & { refreshIntervalMs?: number; body?: unknown }>).map((q) => {
      const resultMode = parseResultMode(q.resultMode);
      const refresh = refreshFromMs(q.refreshIntervalMs);
      return {
        key: q.key ?? "",
        name: q.name ?? "",
        method: (q.method === "POST" ? "POST" : "GET") as "GET" | "POST",
        urlPath: q.urlPath ?? "/",
        resultMode,
        jsonPath: q.jsonPath ?? (resultMode === "scalar" ? "0" : "$"),
        itemsPath: q.itemsPath ?? "",
        matchField: q.matchField ?? "",
        matchValue: q.matchValue ?? "",
        unit: q.unit ?? "",
        bodyText: bodyTextFromConfig(q.body),
        autoRefresh: (q as { autoRefresh?: boolean }).autoRefresh !== false,
        refreshValue: refresh.refreshValue,
        refreshUnit: refresh.refreshUnit,
      };
    })
    : [emptyQuery()];
  return {
    kind,
    name: ds.name,
    baseUrl: typeof cfg.baseUrl === "string" ? cfg.baseUrl : "",
    wsUrl: typeof cfg.wsUrl === "string" ? cfg.wsUrl : "",
    authHeader: auth === "***" ? "" : auth,
    authMessageText: bodyTextFromConfig(cfg.authMessage),
    subscribeMessageText: bodyTextFromConfig(cfg.subscribeMessage),
    queries: queries.length ? queries : [emptyQuery()],
  };
}

function buildConfig(form: FormState, previous?: DataSource): { config: Record<string, unknown> } | { error: string } {
  const headers: Record<string, string> = {};
  if (form.authHeader.trim()) {
    headers.Authorization = form.authHeader.trim();
  } else if (previous?.hasCredentials) {
    headers.Authorization = "***";
  }

  if (form.kind === "websocket_json") {
    const authParsed = parseBodyText(form.authMessageText);
    if (!authParsed.ok) return { error: `پیام احراز هویت WebSocket: ${authParsed.message}` };
    const subParsed = parseBodyText(form.subscribeMessageText);
    if (!subParsed.ok) return { error: `پیام اشتراک (Subscribe) WebSocket: ${subParsed.message}` };

    const queries: Record<string, unknown>[] = [];
    const usedKeys = new Set<string>();
    for (let i = 0; i < form.queries.length; i++) {
      const q = form.queries[i]!;
      let key = q.key.trim() || slugifyKey(q.name || `ws-channel-${i + 1}`, i);
      while (usedKeys.has(key)) key = `${key}-${i + 1}`;
      usedKeys.add(key);

      const item: Record<string, unknown> = {
        key,
        name: q.name.trim() || key,
        resultMode: q.resultMode,
        jsonPath: q.resultMode === "scalar" ? q.jsonPath.trim() || "0" : q.jsonPath.trim() || "$",
        unit: q.unit,
      };
      if (q.matchField.trim()) item.matchField = q.matchField.trim();
      if (q.matchValue.trim()) item.matchValue = q.matchValue.trim();
      if (q.resultMode === "options" && q.itemsPath.trim()) item.itemsPath = q.itemsPath.trim();
      queries.push(item);
    }

    return {
      config: {
        wsUrl: form.wsUrl.trim(),
        timeoutMs: 5000,
        ...(Object.keys(headers).length ? { headers } : {}),
        ...(authParsed.value !== undefined ? { authMessage: authParsed.value } : {}),
        ...(subParsed.value !== undefined ? { subscribeMessage: subParsed.value } : {}),
        queries,
      },
    };
  }

  const queries: Record<string, unknown>[] = [];
  const usedKeys = new Set<string>();
  for (let i = 0; i < form.queries.length; i++) {
    const q = form.queries[i]!;
    let key = q.key.trim() || slugifyKey(q.urlPath || q.name, i);
    while (usedKeys.has(key)) {
      key = `${key}-${i + 1}`;
    }
    usedKeys.add(key);

    const urlPath = q.urlPath.trim().startsWith("/") ? q.urlPath.trim() : `/${q.urlPath.trim()}`;
    const base: Record<string, unknown> = {
      key,
      name: q.name.trim() || key,
      method: q.method,
      urlPath,
      resultMode: q.resultMode,
      jsonPath: q.resultMode === "scalar" ? q.jsonPath.trim() || "0" : q.jsonPath.trim() || "$",
      unit: q.unit,
      autoRefresh: q.autoRefresh,
      ...(q.autoRefresh ? { refreshIntervalMs: msFromRefresh(q.refreshValue, q.refreshUnit) } : {}),
    };
    if (q.resultMode === "options") {
      base.itemsPath = q.itemsPath.trim();
    }
    if (q.method === "POST") {
      const parsed = parseBodyText(q.bodyText);
      if (!parsed.ok) {
        return { error: `درخواست ${i + 1}: ${parsed.message}` };
      }
      if (parsed.value !== undefined) {
        base.body = parsed.value;
      }
    }
    queries.push(base);
  }
  return {
    config: {
      baseUrl: form.baseUrl.trim().replace(/\/$/, ""),
      timeoutMs: 5000,
      ...(Object.keys(headers).length ? { headers } : {}),
      queries,
    },
  };
}

export function DataSources({ project }: { project: Project }) {
  const [items, setItems] = useState<DataSource[] | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<Record<string, SignalPreview[]>>({});
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState<DataSource | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const reload = () =>
    http.get<{ items: DataSource[] }>(`/projects/${project.id}/data-sources`).then(({ data }) => setItems(data.items));

  useEffect(() => {
    void reload();
  }, [project.id]);

  const openNewForm = () => {
    setEditing(null);
    setForm(emptyForm());
    setError(null);
    setShowForm(true);
  };

  const closeForm = () => {
    setEditing(null);
    setForm(emptyForm());
    setError(null);
    setShowForm(false);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBanner(null);
    const built = buildConfig(form, editing ?? undefined);
    if ("error" in built) {
      setError(built.error);
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await http.patch(`/data-sources/${editing.id}`, {
          body: { name: form.name.trim(), config: built.config },
          ifMatch: `"v-${editing.lockVersion ?? 1}"`,
        });
        setBanner({ ok: true, text: `تغییرات منبع «${form.name.trim()}» با موفقیت ذخیره شد.` });
      } else {
        await http.post(`/projects/${project.id}/data-sources`, {
          body: { name: form.name.trim(), kind: form.kind, config: built.config },
        });
        setBanner({
          ok: true,
          text: `${form.kind === "websocket_json" ? "منبع WebSocket" : "منبع API"} «${form.name.trim()}» ساخته شد.`,
        });
      }
      closeForm();
      await reload();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.problem.errors?.map((x) => `${x.pointer}: ${x.message}`).join(" | ") || err.message
          : "ذخیرهٔ منبع داده ناموفق بود",
      );
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (ds: DataSource) => {
    setEditing(ds);
    setForm(formFromSource(ds));
    setError(null);
    setConfirmId(null);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const remove = async (ds: DataSource) => {
    setError(null);
    setBusyId(ds.id);
    try {
      await http.delete(`/data-sources/${ds.id}`, { ifMatch: `"v-${ds.lockVersion ?? 1}"` });
      setConfirmId(null);
      if (editing?.id === ds.id) closeForm();
      setBanner({ ok: true, text: `منبع «${ds.name}» حذف شد.` });
      await reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "حذف منبع داده ناموفق بود");
    } finally {
      setBusyId(null);
    }
  };

  const test = async (ds: DataSource) => {
    setBanner(null);
    setBusyId(ds.id);
    try {
      const { data } = await http.post<{ ok: boolean; message: string; latencyMs: number | null }>(
        `/data-sources/${ds.id}/test`,
      );
      setBanner({
        ok: data.ok,
        text: `${ds.name}: ${data.ok ? "اتصال برقرار است" : "اتصال ناموفق"} — ${data.message}${data.latencyMs != null ? ` (${data.latencyMs}ms)` : ""}`,
      });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiError ? err.message : "تست اتصال ناموفق بود" });
    } finally {
      setBusyId(null);
    }
  };

  const loadSignals = async (ds: DataSource) => {
    setBusyId(ds.id);
    try {
      const { data } = await http.get<{ items: SignalPreview[] }>(`/data-sources/${ds.id}/signals`);
      setPreview((prev) => ({ ...prev, [ds.id]: data.items }));
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiError ? err.message : "دریافت نتیجه ناموفق بود" });
    } finally {
      setBusyId(null);
    }
  };

  const executeFirst = async (ds: DataSource) => {
    const q = Array.isArray(ds.config?.queries) ? (ds.config!.queries as Array<{ key: string }>)[0] : null;
    if (!q?.key) {
      setBanner({ ok: false, text: "هیچ درخواستی (Endpoint) در این منبع تعریف نشده است." });
      return;
    }
    setBanner(null);
    setBusyId(ds.id);
    try {
      const { data } = await http.post<{
        ok: boolean;
        message?: string;
        schema?: { version: number; paths: unknown[] };
      }>(`/data-sources/${ds.id}/execute`, { body: { queryKey: q.key, discover: true } });
      setBanner({
        ok: data.ok,
        text: `${ds.name}: ${data.ok ? "داده و ساختار با موفقیت دریافت شد" : "اجرا ناموفق بود"}${data.schema ? ` (${(data.schema.paths ?? []).length} فیلد شناسایی شد)` : ""
          }${data.message ? ` — ${data.message}` : ""}`,
      });
      await loadSignals(ds);
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiError ? err.message : "اجرای API ناموفق بود" });
    } finally {
      setBusyId(null);
    }
  };

  const updateQuery = (i: number, patch: Partial<QueryDraft>) => {
    const queries = [...form.queries];
    const next = { ...queries[i]!, ...patch };
    if (patch.resultMode === "json" || patch.resultMode === "options") {
      if (!next.jsonPath || next.jsonPath === "0") next.jsonPath = "$";
    }
    if (patch.resultMode === "scalar" && (next.jsonPath === "$" || next.jsonPath === "")) {
      next.jsonPath = "0";
    }
    if (patch.resultMode && patch.resultMode !== "options") {
      next.itemsPath = "";
    }
    queries[i] = next;
    setForm({ ...form, queries });
  };

  const filteredItems = (items ?? []).filter((ds) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const baseUrl = typeof ds.config?.baseUrl === "string" ? ds.config.baseUrl.toLowerCase() : "";
    const wsUrl = typeof ds.config?.wsUrl === "string" ? ds.config.wsUrl.toLowerCase() : "";
    return ds.name.toLowerCase().includes(q) || baseUrl.includes(q) || wsUrl.includes(q);
  });

  const cleanBase = form.baseUrl.trim().replace(/\/$/, "");

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.headerText}>
          <h2 className={styles.title}>منابع داده و API</h2>
          <p className={styles.subtitle}>
            سرورهای API پروژه را اینجا تعریف کنید تا در صفحه‌ساز بتوانید گیج‌ها، نمودارها، جدول‌ها و لیست‌های کشویی را به داده‌های زنده متصل کنید.
          </p>
        </div>
        <div className={styles.headerActions}>
          {(items?.length ?? 0) > 0 && (
            <input
              type="search"
              className={`${ui.input} ${styles.searchInput}`}
              placeholder="جستجو در نام یا آدرس API..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          )}
          {!showForm ? (
            <button type="button" className={`${ui.button} ${ui.primary}`} onClick={openNewForm}>
              + افزودن منبع API
            </button>
          ) : (
            <button type="button" className={ui.button} onClick={closeForm}>
              بستن فرم
            </button>
          )}
        </div>
      </div>

      {banner && (
        <div
          className={`${styles.banner} ${banner.ok ? styles.bannerSuccess : styles.bannerError}`}
          role="status"
        >
          <span>{banner.text}</span>
          <button type="button" className={styles.bannerClose} onClick={() => setBanner(null)} aria-label="بستن">
            ✕
          </button>
        </div>
      )}

      {showForm && (
        <form className={styles.editorCard} onSubmit={(e) => void save(e)}>
          <div className={styles.editorHeader}>
            <h3 className={styles.editorTitle}>
              {editing ? `ویرایش منبع API: ${editing.name}` : "تعریف منبع API جدید"}
            </h3>
            <div className={ui.row}>
              {!editing && (
                <button
                  type="button"
                  className={ui.button}
                  onClick={() => {
                    setForm(WS_EXAMPLE);
                    setError(null);
                  }}
                >
                  مثال WebSocket
                </button>
              )}
              <button
                type="button"
                className={ui.button}
                onClick={() => {
                  setForm(WATCHLISTS_EXAMPLE);
                  setError(null);
                }}
              >
                مثال Watchlists
              </button>
              <button
                type="button"
                className={ui.button}
                onClick={() => {
                  setForm(SITES_EXAMPLE);
                  setError(null);
                }}
              >
                مثال سایت‌ها
              </button>
            </div>
          </div>

          {/* Step 1: Server Connection */}
          <div className={styles.stepBlock}>
            <div className={styles.stepHeader}>
              <div className={styles.stepBadgeRow}>
                <span className={styles.stepNum}>۱</span>
                <span className={styles.stepTitle}>نوع اتصال و اطلاعات سرور</span>
              </div>
            </div>

            {!editing && (
              <div className={styles.grid2}>
                <button
                  type="button"
                  className={`${styles.modeCard} ${form.kind === "http_json" ? styles.modeCardActive : ""}`}
                  onClick={() => setForm({ ...form, kind: "http_json" })}
                >
                  <span className={styles.modeCardTitle}>REST API (HTTP JSON)</span>
                  <span className={styles.modeCardDesc}>درخواست GET / POST یک‌باره یا با بازه زمانی دلخواه</span>
                </button>
                <button
                  type="button"
                  className={`${styles.modeCard} ${form.kind === "websocket_json" ? styles.modeCardActive : ""}`}
                  onClick={() => setForm({ ...form, kind: "websocket_json" })}
                >
                  <span className={styles.modeCardTitle}>WebSocket (اتصال لحظه‌ای)</span>
                  <span className={styles.modeCardDesc}>اتصال پایدار با ارسال پیام اشتراک اولیه و دریافت زنده داده</span>
                </button>
              </div>
            )}

            <div className={styles.grid2}>
              <label className={ui.field}>
                <span className={ui.label}>نام نمایشی منبع</span>
                <input
                  className={ui.input}
                  placeholder={form.kind === "websocket_json" ? "مثلاً استریم زنده تله‌متری" : "مثلاً سرور تله‌متری پمپ‌ها"}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                />
              </label>

              {form.kind === "websocket_json" ? (
                <label className={ui.field}>
                  <span className={ui.label}>آدرس WebSocket (WS URL)</span>
                  <input
                    className={ui.input}
                    dir="ltr"
                    placeholder="ws://10.8.0.2:4000/ws"
                    value={form.wsUrl}
                    onChange={(e) => setForm({ ...form, wsUrl: e.target.value })}
                    required
                  />
                  <span className={ui.hint}>باید با ws:// یا wss:// شروع شود.</span>
                </label>
              ) : (
                <label className={ui.field}>
                  <span className={ui.label}>آدرس پایه سرور (Base URL)</span>
                  <input
                    className={ui.input}
                    dir="ltr"
                    placeholder="http://10.8.0.2:4000"
                    value={form.baseUrl}
                    onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
                    required
                  />
                  <span className={ui.hint}>فقط دامنه یا IP و پورت سرور — مسیر endpoint را در مرحله بعد وارد کنید.</span>
                </label>
              )}
            </div>

            {form.kind === "websocket_json" && (
              <label className={ui.field}>
                <span className={ui.label}>پیام اشتراک / پارامترهای اولیه اتصال (Subscribe JSON)</span>
                <textarea
                  className={ui.input}
                  dir="ltr"
                  rows={5}
                  placeholder={'{\n  "type": "subscribe",\n  "subscriptionId": "sub-1",\n  "signals": ["site/power"],\n  "immediate": true\n}'}
                  value={form.subscribeMessageText}
                  onChange={(e) => setForm({ ...form, subscribeMessageText: e.target.value })}
                  style={{ fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12, resize: "vertical" }}
                />
                <span className={ui.hint}>
                  این پیام بلافاصله پس از برقراری اتصال WebSocket به سرور ارسال می‌شود تا مقادیر مورد نظر شما استریم شوند.
                </span>
              </label>
            )}

            <details
              className={styles.advancedDetails}
              open={Boolean(form.authHeader || form.authMessageText || editing?.hasCredentials)}
            >
              <summary className={styles.advancedSummary}>
                احراز هویت و توکن (Authorization — اختیاری)
              </summary>
              <div className={styles.advancedBody}>
                <label className={ui.field}>
                  <span className={ui.label}>هدر Authorization</span>
                  <input
                    className={ui.input}
                    dir="ltr"
                    placeholder={
                      editing?.hasCredentials
                        ? "در صورت خالی گذاشتن، توکن قبلی حفظ می‌شود"
                        : "مثلاً Bearer eyJhbGciOi..."
                    }
                    value={form.authHeader}
                    onChange={(e) => setForm({ ...form, authHeader: e.target.value })}
                    autoComplete="off"
                  />
                </label>
                {form.kind === "websocket_json" && (
                  <label className={ui.field}>
                    <span className={ui.label}>پیام لاگین اولیه (Auth JSON — اختیاری)</span>
                    <textarea
                      className={ui.input}
                      dir="ltr"
                      rows={3}
                      placeholder={'{\n  "type": "auth",\n  "token": "..."\n}'}
                      value={form.authMessageText}
                      onChange={(e) => setForm({ ...form, authMessageText: e.target.value })}
                      style={{ fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12, resize: "vertical" }}
                    />
                  </label>
                )}
              </div>
            </details>
          </div>

          {/* Step 2: Endpoints / Queries */}
          <div className={styles.stepBlock}>
            <div className={styles.stepHeader}>
              <div className={styles.stepBadgeRow}>
                <span className={styles.stepNum}>۲</span>
                <span className={styles.stepTitle}>
                  {form.kind === "websocket_json" ? "کانال‌ها و پیام‌های دریافتی WebSocket" : "درخواست‌ها و مسیرهای API (Endpoints)"}
                </span>
              </div>
              <button
                type="button"
                className={ui.button}
                onClick={() => setForm({ ...form, queries: [...form.queries, emptyQuery()] })}
              >
                {form.kind === "websocket_json" ? "+ افزودن کانال جدید" : "+ افزودن مسیر جدید"}
              </button>
            </div>

            {form.queries.map((q, i) => {
              const pathPreview = q.urlPath.trim().startsWith("/") ? q.urlPath.trim() : `/${q.urlPath.trim()}`;
              return (
                <div key={i} className={styles.queryCard}>
                  <div className={styles.queryCardHeader}>
                    <span className={styles.queryIndex}>
                      {form.kind === "websocket_json" ? `کانال شماره ${i + 1}` : `درخواست شماره ${i + 1}`}
                    </span>
                    {form.queries.length > 1 && (
                      <button
                        type="button"
                        className={`${ui.button} ${ui.danger}`}
                        onClick={() => setForm({ ...form, queries: form.queries.filter((_, j) => j !== i) })}
                      >
                        حذف
                      </button>
                    )}
                  </div>

                  <div className={styles.grid2}>
                    <label className={ui.field}>
                      <span className={ui.label}>
                        {form.kind === "websocket_json" ? "نام فارسی کانال / سیگنال" : "نام فارسی درخواست"}
                      </span>
                      <input
                        className={ui.input}
                        placeholder={form.kind === "websocket_json" ? "مثلاً پیام لحظه‌ای توان مصرفی" : "مثلاً لیست پمپ‌ها یا فشار خط ۱"}
                        value={q.name}
                        onChange={(e) => updateQuery(i, { name: e.target.value })}
                      />
                    </label>

                    {form.kind === "websocket_json" ? (
                      <div className={styles.grid2}>
                        <label className={ui.field}>
                          <span className={ui.label}>فیلتر فیلد پیام (اختیاری)</span>
                          <input
                            className={ui.input}
                            dir="ltr"
                            placeholder="مثلاً type یا path"
                            value={q.matchField}
                            onChange={(e) => updateQuery(i, { matchField: e.target.value })}
                          />
                        </label>
                        <label className={ui.field}>
                          <span className={ui.label}>مقدار فیلتر (اختیاری)</span>
                          <input
                            className={ui.input}
                            dir="ltr"
                            placeholder="مثلاً subscription.snapshot"
                            value={q.matchValue}
                            onChange={(e) => updateQuery(i, { matchValue: e.target.value })}
                          />
                        </label>
                      </div>
                    ) : (
                      <label className={ui.field}>
                        <span className={ui.label}>روش و مسیر API</span>
                        <div className={styles.urlRow}>
                          <select
                            className={ui.select}
                            value={q.method}
                            style={{ width: 92, flexShrink: 0 }}
                            onChange={(e) => updateQuery(i, { method: e.target.value as "GET" | "POST" })}
                          >
                            <option value="GET">GET</option>
                            <option value="POST">POST</option>
                          </select>
                          <input
                            className={ui.input}
                            dir="ltr"
                            placeholder="/api/v1/public/sites"
                            value={q.urlPath}
                            onChange={(e) => updateQuery(i, { urlPath: e.target.value })}
                            required
                          />
                        </div>
                      </label>
                    )}
                  </div>

                  {form.kind === "http_json" && cleanBase && (
                    <div className={styles.urlPreview} dir="ltr">
                      {q.method} {cleanBase}
                      {pathPreview}
                    </div>
                  )}

                  {form.kind === "http_json" && q.method === "POST" && (
                    <label className={ui.field}>
                      <span className={ui.label}>بدنه درخواست POST (فرمت JSON)</span>
                      <textarea
                        className={ui.input}
                        dir="ltr"
                        rows={4}
                        placeholder={'{\n  "siteId": "Darkhoveyn"\n}'}
                        value={q.bodyText}
                        onChange={(e) => updateQuery(i, { bodyText: e.target.value })}
                        style={{ fontFamily: "ui-monospace, Consolas, monospace", fontSize: 12, resize: "vertical" }}
                      />
                    </label>
                  )}

                  <div className={ui.field}>
                    <span className={ui.label}>نوع خروجی این API چیست؟</span>
                    <div className={styles.modeCards}>
                      {(["json", "scalar", "options"] as ResultMode[]).map((modeKey) => {
                        const meta = RESULT_MODE_META[modeKey];
                        const active = q.resultMode === modeKey;
                        return (
                          <button
                            key={modeKey}
                            type="button"
                            className={`${styles.modeCard} ${active ? styles.modeCardActive : ""}`}
                            onClick={() => updateQuery(i, { resultMode: modeKey })}
                          >
                            <span className={styles.modeCardTitle}>{meta.label}</span>
                            <span className={styles.modeCardDesc}>{meta.desc}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {form.kind === "http_json" && (
                    <div className={ui.field}>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: "0.84rem", fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={q.autoRefresh}
                          onChange={(e) => updateQuery(i, { autoRefresh: e.target.checked })}
                        />
                        <span>به‌روزرسانی خودکار داده (Auto-Refresh)</span>
                      </label>
                      {!q.autoRefresh ? (
                        <span className={ui.hint}>
                          فقط یک‌بار هنگام بارگذاری صفحه از API خوانده می‌شود (بدون فراخوانی دوره‌ای).
                        </span>
                      ) : (
                        <>
                          <span className={ui.hint}>
                            بازه فعلی: <strong>{formatRefreshLabel(q.refreshValue, q.refreshUnit)}</strong>
                          </span>
                          <div className={styles.refreshPills}>
                            {REFRESH_PRESETS.map((preset) => {
                              const active = q.refreshValue === preset.value && q.refreshUnit === preset.unit;
                              return (
                                <button
                                  key={preset.label}
                                  type="button"
                                  className={`${styles.refreshPill} ${active ? styles.refreshPillActive : ""}`}
                                  onClick={() => updateQuery(i, { refreshValue: preset.value, refreshUnit: preset.unit })}
                                >
                                  {preset.label}
                                </button>
                              );
                            })}
                            <input
                              className={ui.input}
                              type="number"
                              min={1}
                              max={q.refreshUnit === "h" ? 1 : q.refreshUnit === "m" ? 60 : 3600}
                              step={1}
                              value={q.refreshValue}
                              style={{ width: 72 }}
                              aria-label="مقدار دلخواه بازه"
                              onChange={(e) => updateQuery(i, { refreshValue: Math.max(1, Number(e.target.value) || 1) })}
                            />
                            <select
                              className={ui.select}
                              value={q.refreshUnit}
                              style={{ width: 92 }}
                              aria-label="واحد دلخواه بازه"
                              onChange={(e) => {
                                const nextUnit = e.target.value as RefreshUnit;
                                updateQuery(i, {
                                  refreshUnit: nextUnit,
                                  refreshValue: nextUnit === "h" ? 1 : q.refreshValue,
                                });
                              }}
                            >
                              <option value="s">ثانیه</option>
                              <option value="m">دقیقه</option>
                              <option value="h">ساعت</option>
                            </select>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <details
                    className={styles.advancedDetails}
                    open={q.resultMode === "scalar" || (q.resultMode === "options" && Boolean(q.itemsPath))}
                  >
                    <summary className={styles.advancedSummary}>
                      تنظیمات استخراج داده و شناسه (مسیر JSON، واحد، کلید سیستمی)
                    </summary>
                    <div className={styles.advancedBody}>
                      <div className={styles.grid3}>
                        <label className={ui.field}>
                          <span className={ui.label}>مسیر فیلد در پاسخ (jsonPath)</span>
                          <input
                            className={ui.input}
                            dir="ltr"
                            placeholder={q.resultMode === "scalar" ? "مثلاً 0.name یا data.temp" : "$ (کل پاسخ)"}
                            value={q.jsonPath}
                            onChange={(e) => updateQuery(i, { jsonPath: e.target.value })}
                            required={q.resultMode === "scalar"}
                          />
                        </label>

                        <label className={ui.field}>
                          <span className={ui.label}>واحد اندازه‌گیری</span>
                          <select
                            className={ui.select}
                            value={q.unit}
                            onChange={(e) => updateQuery(i, { unit: e.target.value })}
                          >
                            {UNITS.map((u) => (
                              <option key={u || "none"} value={u}>
                                {u || "بدون واحد"}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className={ui.field}>
                          <span className={ui.label}>شناسه سیستمی (اختیاری)</span>
                          <input
                            className={ui.input}
                            dir="ltr"
                            placeholder="خودکار ساخته می‌شود"
                            value={q.key}
                            onChange={(e) => updateQuery(i, { key: e.target.value })}
                          />
                        </label>
                      </div>

                      {q.resultMode === "options" && (
                        <label className={ui.field}>
                          <span className={ui.label}>فیلد زیرآیتم‌ها (itemsPath — اختیاری)</span>
                          <input
                            className={ui.input}
                            dir="ltr"
                            placeholder="مثلاً signals یا totals (اگر گزینه‌ها داخل یک فیلد تودرتو هستند)"
                            value={q.itemsPath}
                            onChange={(e) => updateQuery(i, { itemsPath: e.target.value })}
                          />
                        </label>
                      )}
                    </div>
                  </details>
                </div>
              );
            })}
          </div>

          {error && <div className={ui.alert}>{error}</div>}

          <div className={styles.editorFooter}>
            <button type="button" className={ui.button} onClick={closeForm}>
              انصراف
            </button>
            <button type="submit" className={`${ui.button} ${ui.primary}`} disabled={saving}>
              {saving ? "در حال ذخیره..." : editing ? "ذخیره تغییرات" : "ثبت منبع API"}
            </button>
          </div>
        </form>
      )}

      {items === null ? (
        <div className={ui.muted}>در حال بارگذاری منابع داده...</div>
      ) : filteredItems.length === 0 ? (
        <div className={styles.emptyState}>
          <div className={styles.emptyTitle}>
            {search.trim() ? "منبع داده‌ای با این جستجو پیدا نشد" : "هنوز منبع API تعریف نشده است"}
          </div>
          <div className={styles.emptyDesc}>
            با افزودن یک منبع API می‌توانید داده‌های زنده تجهیزات، جدول‌ها و لیست‌های کشویی را مستقیم به صفحات خود متصل کنید.
          </div>
          {!showForm && (
            <button type="button" className={`${ui.button} ${ui.primary}`} onClick={openNewForm}>
              + ساخت اولین منبع API
            </button>
          )}
        </div>
      ) : (
        <ul className={styles.sourceList}>
          {filteredItems.map((ds) => {
            const isBusy = busyId === ds.id;
            const isWs = ds.kind === "websocket_json";
            const queries =
              (ds.kind === "http_json" || isWs) && Array.isArray(ds.config?.queries)
                ? (ds.config.queries as Array<QueryDraft & { refreshIntervalMs?: number }>)
                : [];
            return (
              <li key={ds.id} className={styles.sourceCard}>
                <div className={styles.sourceTop}>
                  <div className={styles.sourceInfo}>
                    <div className={styles.sourceTitleRow}>
                      <span className={styles.sourceName}>{ds.name}</span>
                      {isWs ? (
                        <span className={styles.methodWs}>WebSocket</span>
                      ) : ds.kind === "http_json" ? (
                        <span className={styles.methodGet}>HTTP API</span>
                      ) : null}
                      {ds.isTestData ? (
                        <span className={styles.badgeTest} title="منبع داده آزمایشی و شبیه‌سازی‌شده">
                          داده آزمایشی
                        </span>
                      ) : (
                        <span className={styles.badgeLive} title="متصل به سرویس زنده">
                          زنده (Live)
                        </span>
                      )}
                      <span className={styles.badgeNeutral}>
                        {queries.length} {isWs ? "کانال WS" : "مسیر API"}
                      </span>
                    </div>
                    {ds.kind === "http_json" && typeof ds.config?.baseUrl === "string" && (
                      <span className={styles.baseUrlPill} dir="ltr">
                        {ds.config.baseUrl}
                      </span>
                    )}
                    {isWs && typeof ds.config?.wsUrl === "string" && (
                      <span className={styles.baseUrlPill} dir="ltr">
                        {ds.config.wsUrl}
                      </span>
                    )}
                  </div>

                  <div className={styles.sourceActions}>
                    <button type="button" className={ui.button} disabled={isBusy} onClick={() => void test(ds)}>
                      تست اتصال
                    </button>
                    <button
                      type="button"
                      className={`${ui.button} ${ui.primary}`}
                      disabled={isBusy}
                      onClick={() => void executeFirst(ds)}
                    >
                      {isBusy ? "در حال اجرا..." : "اجرا و خواندن داده"}
                    </button>
                    <button type="button" className={ui.button} disabled={isBusy} onClick={() => void loadSignals(ds)}>
                      مشاهده خروجی
                    </button>
                    <button type="button" className={ui.button} onClick={() => startEdit(ds)}>
                      ویرایش
                    </button>
                    {confirmId === ds.id ? (
                      <span className={ui.row} role="group" aria-label="تأیید حذف">
                        <button
                          type="button"
                          className={`${ui.button} ${ui.danger}`}
                          disabled={isBusy}
                          onClick={() => void remove(ds)}
                        >
                          تأیید حذف
                        </button>
                        <button type="button" className={ui.button} onClick={() => setConfirmId(null)}>
                          انصراف
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className={`${ui.button} ${ui.iconButton} ${ui.dangerIcon}`}
                        title="حذف منبع داده"
                        aria-label={`حذف ${ds.name}`}
                        onClick={() => setConfirmId(ds.id)}
                      >
                        <TrashIcon />
                      </button>
                    )}
                  </div>
                </div>

                {queries.length > 0 && (
                  <div className={styles.endpointList}>
                    {queries.map((q) => {
                      const mode = parseResultMode(q.resultMode);
                      const refresh = refreshFromMs(q.refreshIntervalMs);
                      return (
                        <div key={q.key} className={styles.endpointRow}>
                          <div className={styles.endpointMain}>
                            {isWs ? (
                              <span className={styles.methodWs}>WS</span>
                            ) : (
                              <span className={q.method === "POST" ? styles.methodPost : styles.methodGet}>
                                {q.method || "GET"}
                              </span>
                            )}
                            <span className={styles.endpointName}>{q.name || q.key}</span>
                            {isWs ? (
                              q.matchField && (
                                <span className={styles.endpointPath} dir="ltr">
                                  {q.matchField}={q.matchValue || "*"}
                                </span>
                              )
                            ) : (
                              <span className={styles.endpointPath} dir="ltr">
                                {q.urlPath}
                              </span>
                            )}
                          </div>
                          <div className={styles.endpointMeta}>
                            <span className={styles.badgeNeutral}>{RESULT_MODE_META[mode].short}</span>
                            <span className={styles.badgeNeutral}>
                              {isWs
                                ? "استریم لحظه‌ای"
                                : (q as { autoRefresh?: boolean }).autoRefresh === false
                                  ? "فقط هنگام بارگذاری"
                                  : formatRefreshLabel(refresh.refreshValue, refresh.refreshUnit)}
                            </span>
                            {q.unit && <span className={styles.badgeNeutral}>{q.unit}</span>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {preview[ds.id] && (
                  <div className={styles.previewBox}>
                    <div className={styles.previewHeader}>
                      <span>خروجی دریافتی از API</span>
                      <button
                        type="button"
                        className={styles.bannerClose}
                        onClick={() =>
                          setPreview((prev) => {
                            const next = { ...prev };
                            delete next[ds.id];
                            return next;
                          })
                        }
                      >
                        بستن ✕
                      </button>
                    </div>
                    {(preview[ds.id] ?? []).length === 0 && (
                      <span className={ui.muted}>هنوز داده‌ای برنگشته است؛ ابتدا دکمه «اجرا و خواندن داده» را بزنید.</span>
                    )}
                    {(preview[ds.id] ?? []).map((s) => {
                      const isOptions = s.resultMode === "options";
                      const isJson = s.resultMode === "json" || (!isOptions && typeof s.lastValue === "object");
                      const optionList =
                        isOptions && Array.isArray(s.lastValue)
                          ? (s.lastValue as Array<{ value?: string; label?: string }>)
                          : null;
                      return (
                        <div key={s.path} className={styles.previewItem}>
                          <div className={ui.row} style={{ justifyContent: "space-between" }}>
                            <strong style={{ fontSize: "0.82rem" }}>{s.name ?? s.path}</strong>
                            <span className={styles.badgeNeutral}>
                              {RESULT_MODE_META[parseResultMode(s.resultMode)].short}
                              {s.unit ? ` · ${s.unit}` : ""}
                            </span>
                          </div>
                          {optionList ? (
                            <div className={styles.previewChips}>
                              {optionList.length === 0 && <span className={ui.muted}>گزینه‌ای استخراج نشد.</span>}
                              {optionList.map((o) => (
                                <span key={String(o.value)} className={styles.previewChip} dir="ltr">
                                  {o.label ?? o.value}
                                </span>
                              ))}
                            </div>
                          ) : isJson ? (
                            <pre className={styles.previewPre} dir="ltr">
                              {formatPreviewValue(s.lastValue)}
                            </pre>
                          ) : (
                            <code dir="ltr" style={{ fontSize: "0.86rem", fontWeight: 600 }}>
                              {formatPreviewValue(s.lastValue)} {s.unit}
                            </code>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
