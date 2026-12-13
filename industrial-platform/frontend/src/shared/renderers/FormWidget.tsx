import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import type { RendererProps } from "../element-registry";
import { localize } from "../i18n";
import { resolvePartStyle } from "../style-engine/parts";
import styles from "./FormWidget.module.css";

export interface FormFieldDef {
  name: string;
  label: string;
  type?: "text" | "number" | "email" | "date" | "select" | "textarea" | "checkbox";
  placeholder?: string;
  required?: boolean;
  options?: string[];
}

const DEFAULT_FIELDS: FormFieldDef[] = [
  { name: "operatorName", label: "نام اپراتور", type: "text", placeholder: "مثلاً علی رضایی", required: true },
  { name: "unit", label: "واحد عملیاتی", type: "select", options: ["واحد ۱", "واحد ۲", "تاسیسات"], required: true },
  { name: "setpoint", label: "مقدار هدف (Setpoint)", type: "number", placeholder: "0..100" },
  { name: "notes", label: "توضیحات", type: "textarea", placeholder: "یادداشت شیفت..." },
  { name: "confirmed", label: "تایید اجرای فرمان", type: "checkbox" },
];

function parseFields(raw: unknown): FormFieldDef[] {
  if (Array.isArray(raw)) {
    return raw.filter((f): f is FormFieldDef => typeof f === "object" && f !== null && typeof (f as FormFieldDef).name === "string");
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parseFields(parsed);
    } catch {
      /* ignore invalid JSON */
    }
  }
  return DEFAULT_FIELDS;
}

export function FormWidget({ node, locale, appearanceMode = "night", pagePartBag }: RendererProps) {
  const props = (node.props ?? {}) as Record<string, unknown>;
  const title = localize(props.title as never, locale) || "فرم ثبت اطلاعات";
  const description = localize(props.description as never, locale);
  const submitLabel = localize(props.submitLabel as never, locale) || "ارسال فرم";
  const submitUrl = typeof props.submitUrl === "string" ? props.submitUrl.trim() : "";
  const submitMethod = typeof props.submitMethod === "string" ? props.submitMethod.toUpperCase() : "POST";
  const successMessage = localize(props.successMessage as never, locale) || "اطلاعات با موفقیت ثبت شد.";

  const fields = useMemo(() => parseFields(props.fieldsJson), [props.fieldsJson]);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const setVal = (name: string, val: string | boolean) => {
    setValues((prev) => ({ ...prev, [name]: val }));
    setErrors((prev) => {
      if (!(name in prev)) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const nextErrors: Record<string, string> = {};
    const payload: Record<string, unknown> = {};

    for (const f of fields) {
      const raw = values[f.name];
      if (f.type === "checkbox") {
        const checked = Boolean(raw);
        if (f.required && !checked) nextErrors[f.name] = "تایید این گزینه الزامی است.";
        payload[f.name] = checked;
      } else {
        const str = typeof raw === "string" ? raw.trim() : "";
        if (f.required && !str) {
          nextErrors[f.name] = "تکمیل این فیلد الزامی است.";
        } else if (f.type === "email" && str && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) {
          nextErrors[f.name] = "فرمت ایمیل معتبر نیست.";
        }
        payload[f.name] = f.type === "number" && str !== "" ? Number(str) : str;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (!submitUrl) {
      setFeedback({ ok: true, text: `${successMessage} (حالت پیش‌نمایش بدون آدرس API)` });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(submitUrl, {
        method: submitMethod,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(`خطای سرور (${res.status})`);
      }
      setFeedback({ ok: true, text: successMessage });
      setValues({});
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : "ارسال فرم ناموفق بود." });
    } finally {
      setSubmitting(false);
    }
  };

  const frameStyle = resolvePartStyle(node, "frame", appearanceMode, pagePartBag ?? {}) as CSSProperties;
  const titleStyle = resolvePartStyle(node, "title", appearanceMode, pagePartBag ?? {}) as CSSProperties;

  return (
    <form className={styles.frame} style={frameStyle} onSubmit={(e) => void handleSubmit(e)} noValidate>
      <div>
        <h3 className={styles.title} style={titleStyle}>{title}</h3>
        {description && <p className={styles.desc}>{description}</p>}
      </div>

      <div className={styles.formGrid}>
        {fields.map((f) => {
          const val = values[f.name];
          const err = errors[f.name];
          const isFull = f.type === "textarea" || f.type === "checkbox";
          return (
            <div key={f.name} className={`${styles.field} ${isFull ? styles.fieldFull : ""}`}>
              {f.type === "checkbox" ? (
                <label className={styles.checkboxRow}>
                  <input
                    type="checkbox"
                    checked={Boolean(val)}
                    onChange={(e) => setVal(f.name, e.target.checked)}
                  />
                  <span>
                    {f.label}
                    {f.required && <span className={styles.req}>*</span>}
                  </span>
                </label>
              ) : (
                <>
                  <label className={styles.label} htmlFor={`form-${node.id}-${f.name}`}>
                    {f.label}
                    {f.required && <span className={styles.req}>*</span>}
                  </label>
                  {f.type === "select" ? (
                    <select
                      id={`form-${node.id}-${f.name}`}
                      className={styles.select}
                      value={typeof val === "string" ? val : ""}
                      onChange={(e) => setVal(f.name, e.target.value)}
                    >
                      <option value="">-- انتخاب کنید --</option>
                      {(f.options ?? []).map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea
                      id={`form-${node.id}-${f.name}`}
                      className={styles.textarea}
                      placeholder={f.placeholder}
                      value={typeof val === "string" ? val : ""}
                      onChange={(e) => setVal(f.name, e.target.value)}
                    />
                  ) : (
                    <input
                      id={`form-${node.id}-${f.name}`}
                      type={f.type ?? "text"}
                      className={styles.input}
                      placeholder={f.placeholder}
                      value={typeof val === "string" ? val : ""}
                      onChange={(e) => setVal(f.name, e.target.value)}
                    />
                  )}
                </>
              )}
              {err && <span className={styles.fieldError}>{err}</span>}
            </div>
          );
        })}
      </div>

      {feedback && (
        <div className={feedback.ok ? styles.statusOk : styles.statusErr} role="status">
          {feedback.text}
        </div>
      )}

      <div className={styles.actions}>
        <button type="submit" className={styles.submitBtn} disabled={submitting}>
          {submitting ? "در حال ارسال..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
