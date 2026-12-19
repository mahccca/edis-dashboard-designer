import { useMemo, useState } from "react";
import { ApiError, http } from "../../shared/api/http";
import type { BindingRef, BindingValue, DataBinding, DataSource } from "../../shared/api/types";
import { localize } from "../../shared/i18n";
import { TestDataBadge } from "../../shared/ui/TestDataBadge";
import ui from "../../shared/ui/controls.module.css";
import { BindingConfigPanel } from "./BindingConfigPanel";
import type { EditorCatalog } from "./useEditorData";

const INPUT_KEY_LABELS: Record<string, string> = {
  value: "مقدار اصلی (value)",
  series: "داده‌های نمودار (series)",
  rows: "ردیف‌های جدول (rows)",
  options: "گزینه‌های لیست (options)",
  points: "نقاط نقشه (points)",
  status: "وضعیت (status)",
};

const SAME_QUANTITY: Record<string, string[]> = {
  W: ["W", "kW", "MW"], kW: ["W", "kW", "MW"], MW: ["W", "kW", "MW"],
  Wh: ["Wh", "kWh", "MWh"], kWh: ["Wh", "kWh", "MWh"], MWh: ["Wh", "kWh", "MWh"],
};

type SourceBadge = {
  prefix: string;
  label: string;
  color: string;
  bg: string;
  border: string;
};

function getBindingSourceBadge(binding: DataBinding, dataSources: DataSource[]): SourceBadge {
  if (binding.source.kind === "data_source_signal") {
    const dsId = binding.source.dataSourceId;
    const ds = dataSources.find((d) => d.id === dsId);
    if (ds?.kind === "websocket_json") {
      return {
        prefix: "[WS]",
        label: "WebSocket (لحظه‌ای)",
        color: "#10b981",
        bg: "rgba(16, 185, 129, 0.14)",
        border: "rgba(16, 185, 129, 0.35)",
      };
    }
    if (ds?.kind === "http_json") {
      return {
        prefix: "[HTTP]",
        label: "HTTP REST API",
        color: "#38bdf8",
        bg: "rgba(14, 165, 233, 0.14)",
        border: "rgba(14, 165, 233, 0.35)",
      };
    }
    if (ds?.kind === "simulated") {
      return {
        prefix: "[Test]",
        label: "داده آزمایشی",
        color: "#f59e0b",
        bg: "rgba(245, 158, 11, 0.14)",
        border: "rgba(245, 158, 11, 0.35)",
      };
    }
  }
  if (binding.source.kind === "object_variable") {
    return {
      prefix: "[تجهیز]",
      label: "متغیر تجهیز",
      color: "#a78bfa",
      bg: "rgba(167, 139, 250, 0.14)",
      border: "rgba(167, 139, 250, 0.35)",
    };
  }
  return {
    prefix: "[ثابت]",
    label: "مقدار ثابت",
    color: "#94a3b8",
    bg: "rgba(148, 163, 184, 0.14)",
    border: "rgba(148, 163, 184, 0.3)",
  };
}

function formatBoundValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

interface Props {
  projectId: string;
  inputKey: string;
  current: BindingRef | undefined;
  catalog: EditorCatalog;
  values: Record<string, BindingValue>;
  onChange: (ref: BindingRef | undefined) => void;
  onCreated: (binding: DataBinding) => Promise<void> | void;
}

export function BindingPicker({ projectId, inputKey, current, catalog, values, onChange, onCreated }: Props) {
  const [objectId, setObjectId] = useState("");
  const [variable, setVariable] = useState("");
  const [toUnit, setToUnit] = useState("");
  const [decimals, setDecimals] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const bound = catalog.bindings.find((b) => b.id === current?.bindingId);
  const value = current ? values[current.bindingId] : undefined;
  const object = catalog.objects.find((o) => o.id === objectId);
  const type = object && catalog.objectTypes.find((t) => t.id === object.typeId && t.version === object.typeVersion);
  const variables = useMemo(
    () => (type?.variables ?? []).filter((v) => v.dataType === "number" || v.dataType === "integer"),
    [type],
  );
  const unitOptions = SAME_QUANTITY[variables.find((v) => v.key === variable)?.unit ?? ""] ?? [];

  const create = async () => {
    setError(null);
    const name = `${object?.key ?? "object"}.${variable}`;
    try {
      const { data } = await http.post<DataBinding>(`/projects/${projectId}/data-bindings`, {
        body: {
          name,
          source: { kind: "object_variable", objectId, variable },
          transform: { ...(toUnit ? { toUnit } : {}), decimals },
          delivery: { mode: "live", staleAfterMs: 60000 },
        },
      });
      await onCreated(data);
      onChange({ bindingId: data.id });
      setObjectId("");
      setVariable("");
    } catch (e) {
      setError(e instanceof ApiError ? (e.problem.errors?.map((x) => x.message).join("; ") || e.message) : "ساخت اتصال ناموفق بود");
    }
  };

  const missingRequired = inputKey === "value" && !current?.bindingId;
  const friendlyLabel = INPUT_KEY_LABELS[inputKey] ?? inputKey;

  return (
    <div
      className={ui.form}
      data-binding-input={inputKey}
      style={{
        padding: 10,
        borderRadius: 10,
        border: "1px solid var(--ui-edge, #26282c)",
        background: "var(--ui-well, rgba(0,0,0,0.14))",
        gap: 8,
      }}
    >
      <div className={ui.row} style={{ justifyContent: "space-between", alignItems: "center" }}>
        <strong style={{ fontSize: "0.82rem" }}>{friendlyLabel}{missingRequired ? " *" : ""}</strong>
        {value?.isTestData && <TestDataBadge />}
      </div>
      {missingRequired && (
        <div className={ui.hint}>برای انتشار صفحه باید یک منبع داده انتخاب شود (ذخیره پیش‌نویس بدون آن مجاز است).</div>
      )}

      <label className={ui.field}>
        <span className={ui.label} style={{ fontSize: "0.74rem" }}>اتصال از لیست موجود</span>
        <select className={ui.select} value={current?.bindingId ?? ""} aria-label={`اتصال داده برای ${inputKey}`}
                onChange={(e) => onChange(e.target.value ? { bindingId: e.target.value } : undefined)}>
          <option value="">— انتخاب نشده —</option>
          {catalog.bindings.map((b) => {
            const badge = getBindingSourceBadge(b, catalog.dataSources);
            return (
              <option key={b.id} value={b.id}>
                {badge.prefix} {b.name}
              </option>
            );
          })}
        </select>
      </label>

      {bound && (() => {
        const badge = getBindingSourceBadge(bound, catalog.dataSources);
        return (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              padding: "7px 10px",
              borderRadius: 8,
              background: "var(--ui-accent-soft, rgba(56,189,248,0.08))",
              border: "1px solid var(--ui-accent-border, rgba(56,189,248,0.28))",
              fontSize: "0.76rem",
              wordBreak: "break-word",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
              <span
                style={{
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  padding: "2px 7px",
                  borderRadius: 999,
                  color: badge.color,
                  background: badge.bg,
                  border: `1px solid ${badge.border}`,
                }}
              >
                {badge.label}
              </span>
              <span className={ui.muted} style={{ fontSize: "0.7rem" }}>
                {bound.delivery.mode === "on_load" ? "یک‌بار هنگام بارگذاری" : "به‌روزرسانی زنده"}
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span className={ui.muted}>مقدار زنده:</span>
              <strong dir="ltr">
                {value
                  ? `${formatBoundValue(value.value)}${value.unit ? ` ${value.unit}` : ""}`
                  : "در حال دریافت…"}
              </strong>
            </div>
          </div>
        );
      })()}

      <details open={!bound}>
        <summary className={ui.muted} style={{ cursor: "pointer", fontSize: "0.78rem", userSelect: "none" }}>
          {bound ? "تغییر یا ساخت اتصال جدید از API" : "ساخت اتصال مستقیم از API"}
        </summary>
        <div style={{ marginTop: 8 }}>
          <BindingConfigPanel
            projectId={projectId}
            dataSources={catalog.dataSources}
            onCreated={async (b) => {
              await onCreated(b);
              onChange({ bindingId: b.id });
            }}
          />
        </div>
      </details>

      <details>
        <summary className={ui.muted} style={{ cursor: "pointer", fontSize: "0.78rem", userSelect: "none" }}>
          اتصال از متغیر تجهیزات (Object Variable)
        </summary>
        <div className={ui.form} style={{ marginTop: 8 }}>
          <select className={ui.select} value={objectId} onChange={(e) => { setObjectId(e.target.value); setVariable(""); setToUnit(""); }}>
            <option value="">انتخاب شیء…</option>
            {catalog.objects.map((o) => <option key={o.id} value={o.id}>{o.key} — {localize(o.name, "fa")}</option>)}
          </select>
          <select className={ui.select} value={variable} disabled={!type} onChange={(e) => { setVariable(e.target.value); setToUnit(""); }}>
            <option value="">انتخاب متغیر…</option>
            {variables.map((v) => <option key={v.key} value={v.key}>{v.key} ({v.unit ?? ""}) — {localize(v.name, "fa")}</option>)}
          </select>
          <div className={ui.row}>
            <select className={ui.select} value={toUnit} disabled={!unitOptions.length} onChange={(e) => setToUnit(e.target.value)} aria-label="واحد نمایش">
              <option value="">واحد پیش‌فرض</option>
              {unitOptions.map((u) => <option key={u} value={u}>{u}</option>)}
            </select>
            <input className={ui.input} type="number" min={0} max={6} value={decimals} aria-label="تعداد رقم اعشار"
                   onChange={(e) => setDecimals(Math.max(0, Math.min(6, Number(e.target.value))))} style={{ width: 80 }} />
          </div>
          {error && <div className={ui.alert}>{error}</div>}
          <button type="button" className={ui.button} disabled={!objectId || !variable} onClick={() => void create()}>ساخت و اتصال</button>
        </div>
      </details>
    </div>
  );
}
