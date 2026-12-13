import type { ResponsiveViewport } from "../rendering/DocumentRenderer";
import styles from "./ViewportSwitcher.module.css";

interface Props {
  value: ResponsiveViewport;
  onChange: (vp: ResponsiveViewport) => void;
}

const OPTIONS: Array<{ id: ResponsiveViewport; label: string; widthHint: string }> = [
  { id: "desktop", label: "دسکتاپ", widthHint: "100%" },
  { id: "tablet", label: "تبلت", widthHint: "768px" },
  { id: "mobile", label: "موبایل", widthHint: "390px" },
];

function DeviceIcon({ id }: { id: ResponsiveViewport }) {
  if (id === "desktop") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
      </svg>
    );
  }
  if (id === "tablet") {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="2" width="16" height="20" rx="2" />
        <line x1="12" y1="18" x2="12.01" y2="18" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" rx="2" />
      <line x1="12" y1="18" x2="12.01" y2="18" />
    </svg>
  );
}

export function ViewportSwitcher({ value, onChange }: Props) {
  return (
    <div className={styles.group} role="group" aria-label="اندازه صفحه پیش‌نمایش">
      {OPTIONS.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            className={`${styles.btn} ${active ? styles.btnActive : ""}`}
            onClick={() => onChange(opt.id)}
            title={`پیش‌نمایش ${opt.label} (${opt.widthHint})`}
            aria-label={`پیش‌نمایش ${opt.label}`}
            aria-pressed={active}
          >
            <DeviceIcon id={opt.id} />
            <span className={styles.label}>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
