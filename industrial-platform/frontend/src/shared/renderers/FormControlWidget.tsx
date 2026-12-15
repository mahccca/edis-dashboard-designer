import { useEffect, useState, type CSSProperties } from "react";
import type { RendererProps } from "../element-registry";
import { localize, type Locale } from "../i18n";
import { resolvePartStyle } from "../style-engine/parts";
import styles from "./FormControlWidget.module.css";

function strProp(value: unknown, locale: Locale): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object") return localize(value as never, locale);
  return "";
}

function parseSelectOptions(raw: unknown, locale: Locale): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (typeof item === "string" || typeof item === "number") return String(item).trim();
        if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          const picked = obj.label ?? obj.name ?? obj.title ?? obj.value ?? obj.id;
          return picked !== undefined && picked !== null ? String(picked).trim() : "";
        }
        return "";
      })
      .filter(Boolean);
  }
  const text = strProp(raw, locale).trim();
  if (!text) return [];
  return text
    .split(/[,،\n;|]/)
    .map((o) => o.trim())
    .filter(Boolean);
}

// Shared lightweight form-state registry so individual Input/Password/Select/Switch/Submit
// widgets placed anywhere on a page work together via `formKey` (default: "default").
const formValuesRegistry = new Map<string, Record<string, unknown>>();

function writeFormField(formKey: string, fieldName: string, value: unknown): void {
  const key = formKey || "default";
  const bag = formValuesRegistry.get(key) ?? {};
  bag[fieldName] = value;
  formValuesRegistry.set(key, bag);
}

function readFormPayload(formKey: string): Record<string, unknown> {
  return { ...(formValuesRegistry.get(formKey || "default") ?? {}) };
}

export function InputControlWidget({ node, locale, appearanceMode = "night", pagePartBag }: RendererProps) {
  const props = (node.props ?? {}) as Record<string, unknown>;
  const label = localize(props.label as never, locale) || "فیلد ورودی";
  const placeholder = localize(props.placeholder as never, locale) || "";
  const inputType = typeof props.inputType === "string" ? props.inputType : "text";
  const fieldName = strProp(props.fieldName, locale).trim() || node.id;
  const formKey = strProp(props.formKey, locale).trim() || "default";
  const required = Boolean(props.required);
  const [value, setValue] = useState(strProp(props.defaultValue, locale));

  useEffect(() => {
    writeFormField(formKey, fieldName, inputType === "number" && value !== "" ? Number(value) : value);
  }, [formKey, fieldName, value, inputType]);

  const frameStyle = resolvePartStyle(node, "frame", appearanceMode, pagePartBag ?? {}) as CSSProperties;

  return (
    <div className={styles.wrap} style={frameStyle}>
      <label className={styles.label} htmlFor={`ctrl-${node.id}`}>
        <span>{label}</span>
        {required && <span className={styles.req}>*</span>}
      </label>
      <input
        id={`ctrl-${node.id}`}
        type={inputType}
        className={styles.input}
        placeholder={placeholder}
        required={required}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    </div>
  );
}

export function PasswordControlWidget({ node, locale, appearanceMode = "night", pagePartBag }: RendererProps) {
  const props = (node.props ?? {}) as Record<string, unknown>;
  const label = localize(props.label as never, locale) || "رمز عبور";
  const placeholder = localize(props.placeholder as never, locale) || "••••••••";
  const fieldName = strProp(props.fieldName, locale).trim() || node.id;
  const formKey = strProp(props.formKey, locale).trim() || "default";
  const required = Boolean(props.required);
  const [value, setValue] = useState("");
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    writeFormField(formKey, fieldName, value);
  }, [formKey, fieldName, value]);

  const frameStyle = resolvePartStyle(node, "frame", appearanceMode, pagePartBag ?? {}) as CSSProperties;

  return (
    <div className={styles.wrap} style={frameStyle}>
      <label className={styles.label} htmlFor={`ctrl-${node.id}`}>
        <span>{label}</span>
        {required && <span className={styles.req}>*</span>}
      </label>
      <div className={styles.inputWrap}>
        <input
          id={`ctrl-${node.id}`}
          type={revealed ? "text" : "password"}
          className={`${styles.input} ${styles.inputWithToggle}`}
          placeholder={placeholder}
          required={required}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button
          type="button"
          className={styles.eyeBtn}
          onClick={() => setRevealed((r) => !r)}
          aria-label={revealed ? "مخفی کردن رمز عبور" : "نمایش رمز عبور"}
        >
          {revealed ? "مخفی" : "نمایش"}
        </button>
      </div>
    </div>
  );
}

export function SelectControlWidget({ node, inputs, locale, appearanceMode = "night", pagePartBag }: RendererProps) {
  const props = (node.props ?? {}) as Record<string, unknown>;
  const label = localize(props.label as never, locale) || "انتخاب گزینه";
  const placeholder = localize(props.placeholder as never, locale) || "-- انتخاب کنید --";
  const fieldName = strProp(props.fieldName, locale).trim() || node.id;
  const formKey = strProp(props.formKey, locale).trim() || "default";
  const required = Boolean(props.required);
  const liveOptions = inputs?.options?.value;
  const parsedLive = liveOptions !== undefined && liveOptions !== null ? parseSelectOptions(liveOptions, locale) : [];
  const parsedStatic = parseSelectOptions(props.options, locale);
  const options = parsedLive.length > 0 ? parsedLive : parsedStatic.length > 0 ? parsedStatic : ["گزینه ۱", "گزینه ۲", "گزینه ۳"];
  const [value, setValue] = useState(strProp(props.defaultValue, locale));

  useEffect(() => {
    writeFormField(formKey, fieldName, value);
  }, [formKey, fieldName, value]);

  const frameStyle = resolvePartStyle(node, "frame", appearanceMode, pagePartBag ?? {}) as CSSProperties;

  return (
    <div className={styles.wrap} style={frameStyle}>
      <label className={styles.label} htmlFor={`ctrl-${node.id}`}>
        <span>{label}</span>
        {required && <span className={styles.req}>*</span>}
      </label>
      <select
        id={`ctrl-${node.id}`}
        className={styles.select}
        required={required}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>{opt}</option>
        ))}
      </select>
    </div>
  );
}

export function TextareaControlWidget({ node, locale, appearanceMode = "night", pagePartBag }: RendererProps) {
  const props = (node.props ?? {}) as Record<string, unknown>;
  const label = localize(props.label as never, locale) || "توضیحات";
  const placeholder = localize(props.placeholder as never, locale) || "متن خود را بنویسید...";
  const rows = Math.max(2, Math.min(12, Number(props.rows ?? 3) || 3));
  const fieldName = strProp(props.fieldName, locale).trim() || node.id;
  const formKey = strProp(props.formKey, locale).trim() || "default";
  const required = Boolean(props.required);
  const [value, setValue] = useState("");

  useEffect(() => {
    writeFormField(formKey, fieldName, value);
  }, [formKey, fieldName, value]);

  const frameStyle = resolvePartStyle(node, "frame", appearanceMode, pagePartBag ?? {}) as CSSProperties;

  return (
    <div className={styles.wrap} style={frameStyle}>
      <label className={styles.label} htmlFor={`ctrl-${node.id}`}>
        <span>{label}</span>
        {required && <span className={styles.req}>*</span>}
      </label>
      <textarea
        id={`ctrl-${node.id}`}
        rows={rows}
        className={styles.textarea}
        placeholder={placeholder}
        required={required}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
    </div>
  );
}

export function SwitchControlWidget({ node, locale, appearanceMode = "night", pagePartBag }: RendererProps) {
  const props = (node.props ?? {}) as Record<string, unknown>;
  const label = localize(props.label as never, locale) || "کلید وضعیت";
  const onLabel = localize(props.onLabel as never, locale) || "روشن";
  const offLabel = localize(props.offLabel as never, locale) || "خاموش";
  const fieldName = strProp(props.fieldName, locale).trim() || node.id;
  const formKey = strProp(props.formKey, locale).trim() || "default";
  const [checked, setChecked] = useState(Boolean(props.defaultChecked));

  useEffect(() => {
    writeFormField(formKey, fieldName, checked);
  }, [formKey, fieldName, checked]);

  const frameStyle = resolvePartStyle(node, "frame", appearanceMode, pagePartBag ?? {}) as CSSProperties;

  return (
    <div className={styles.switchRow} style={frameStyle} onClick={() => setChecked((c) => !c)}>
      <div className={styles.switchText}>
        <span className={styles.switchLabel}>{label}</span>
        <span className={styles.switchState}>{checked ? onLabel : offLabel}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`${styles.switchTrack} ${checked ? styles.switchTrackOn : ""}`}
        onClick={(e) => {
          e.stopPropagation();
          setChecked((c) => !c);
        }}
      >
        <span className={styles.switchThumb} />
      </button>
    </div>
  );
}

export function SubmitControlWidget({ node, locale, appearanceMode = "night", pagePartBag }: RendererProps) {
  const props = (node.props ?? {}) as Record<string, unknown>;
  const label = localize(props.label as never, locale) || "ثبت و ارسال";
  const formKey = strProp(props.formKey, locale).trim() || "default";
  const submitUrl = strProp(props.submitUrl, locale).trim();
  const submitMethod = typeof props.submitMethod === "string" ? props.submitMethod.toUpperCase() : "POST";
  const variant = typeof props.variant === "string" ? props.variant : "primary";
  const fullWidth = Boolean(props.fullWidth);
  const successMessage = localize(props.successMessage as never, locale) || "درخواست با موفقیت ارسال شد.";

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleClick = async () => {
    setFeedback(null);
    const payload = readFormPayload(formKey);
    if (!submitUrl) {
      setFeedback({ ok: true, text: `${successMessage} (${Object.keys(payload).length} فیلد جمع‌آوری شد)` });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(submitUrl, {
        method: submitMethod,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`خطای سرور (${res.status})`);
      setFeedback({ ok: true, text: successMessage });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "ارسال ناموفق بود." });
    } finally {
      setBusy(false);
    }
  };

  const frameStyle = resolvePartStyle(node, "frame", appearanceMode, pagePartBag ?? {}) as CSSProperties;
  const variantClass =
    variant === "secondary"
      ? styles.submitSecondary
      : variant === "danger"
        ? styles.submitDanger
        : styles.submitPrimary;

  return (
    <div className={styles.submitWrap} style={frameStyle}>
      <button
        type="button"
        className={`${styles.submitBtn} ${variantClass} ${fullWidth ? styles.submitFull : ""}`}
        disabled={busy}
        onClick={() => void handleClick()}
      >
        {busy ? "در حال ارسال..." : label}
      </button>
      {feedback && (
        <div className={feedback.ok ? styles.statusOk : styles.statusErr} role="status">
          {feedback.text}
        </div>
      )}
    </div>
  );
}

