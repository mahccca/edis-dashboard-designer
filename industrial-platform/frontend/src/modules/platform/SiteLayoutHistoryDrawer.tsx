import type { SiteLayoutConfig } from "../../shared/site-layout";
import { CheckIcon, ClockIcon, PackageIcon, RotateCcwIcon } from "./SiteLayoutIcons";
import styles from "./SiteLayoutStudio.module.css";

export interface SiteLayoutHistoryEntry {
  id: string;
  versionNo: number;
  savedAt: string;
  summary: string;
  config: SiteLayoutConfig;
}

const HISTORY_STORAGE_PREFIX = "ip.siteLayoutHistory.";
const MAX_HISTORY_ENTRIES = 30;

export function loadSiteLayoutHistory(projectId: string): SiteLayoutHistoryEntry[] {
  try {
    const raw = localStorage.getItem(`${HISTORY_STORAGE_PREFIX}${projectId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SiteLayoutHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendSiteLayoutHistory(
  projectId: string,
  config: SiteLayoutConfig,
  summary: string,
): SiteLayoutHistoryEntry[] {
  const existing = loadSiteLayoutHistory(projectId);
  const nextVersion = existing.length > 0 ? Math.max(...existing.map((e) => e.versionNo)) + 1 : 1;
  const entry: SiteLayoutHistoryEntry = {
    id: `slh-${Date.now()}`,
    versionNo: nextVersion,
    savedAt: new Date().toISOString(),
    summary,
    config: JSON.parse(JSON.stringify(config)) as SiteLayoutConfig,
  };
  const next = [entry, ...existing].slice(0, MAX_HISTORY_ENTRIES);
  try {
    localStorage.setItem(`${HISTORY_STORAGE_PREFIX}${projectId}`, JSON.stringify(next));
  } catch {
    /* ignore storage quota errors */
  }
  return next;
}

function formatDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat("fa-IR", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(d);
  } catch {
    return iso;
  }
}

interface Props {
  entries: SiteLayoutHistoryEntry[];
  activeHash: string;
  canRestore: boolean;
  onRestore: (entry: SiteLayoutHistoryEntry) => void;
  onClose: () => void;
}

export function SiteLayoutHistoryDrawer({
  entries,
  activeHash,
  canRestore,
  onRestore,
  onClose,
}: Props) {
  return (
    <div
      className={styles.historyDrawerOverlay}
      onClick={onClose}
    >
      <aside
        className={styles.historyDrawer}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="تاریخچه نسخه‌های قالب و تم سایت"
      >
        <div className={styles.historyHeader}>
          <div className={styles.historyTitleGroup}>
            <div className={styles.historyTitle}>
              <ClockIcon size={15} />
              <span>تاریخچه نسخه‌های قالب و تم</span>
            </div>
            <div className={styles.historySubtitle}>
              مشاهده و بازگردانی نسخه‌های ذخیره‌شده قالب، هدر، منو و تم
            </div>
          </div>
          <button
            type="button"
            className={styles.historyCloseBtn}
            onClick={onClose}
            title="بستن تاریخچه (Esc)"
            aria-label="بستن تاریخچه"
          >
            ✕
          </button>
        </div>

        <div className={styles.historyBody}>
          {!canRestore && (
            <div className={styles.historyWarningAlert}>
              تغییرات ذخیره‌نشده دارید؛ بازگردانی نسخه جدید جایگزین وضعیت فعلی می‌شود (با Undo قابل بازگشت است).
            </div>
          )}

          {entries.length === 0 ? (
            <div className={styles.historyEmptyState}>
              <div className={styles.historyEmptyIcon}>
                <PackageIcon size={36} />
              </div>
              <div><strong>هنوز نسخه‌ای در تاریخچه قالب ثبت نشده است.</strong></div>
              <div>
                پس از هر بار کلیک روی دکمه «ذخیره» یا «همگام‌سازی»، یک نقطه بازیابی در این تایم‌لاین ذخیره می‌شود.
              </div>
            </div>
          ) : (
            <div className={styles.historyTimeline}>
              {(() => {
                // Only the newest matching entry may be marked active — never multiple versions at once.
                const activeEntryId =
                  entries.find((e) => JSON.stringify(e.config) === activeHash)?.id ?? null;
                return entries.map((entry, idx) => {
                const isCurrent = activeEntryId !== null && entry.id === activeEntryId;
                const isLatest = idx === 0;
                return (
                  <div
                    key={entry.id}
                    className={`${styles.historyCard} ${isCurrent ? styles.historyCardLive : ""}`}
                  >
                    <div className={styles.historyCardHeader}>
                      <div className={styles.historyCardTitle}>
                        <span
                          className={styles.historyColorSwatch}
                          style={{ background: entry.config.theme.brandColor }}
                          title={`رنگ برند: ${entry.config.theme.brandColor}`}
                        />
                        <span>نسخهٔ {entry.versionNo}</span>
                      </div>
                      <span
                        className={`${styles.historyCardBadge} ${
                          isCurrent ? styles.historyCardBadgeLive : ""
                        }`}
                      >
                        {isCurrent ? "فعال فعلی" : isLatest ? "آخرین ذخیره" : "آرشیو"}
                      </span>
                    </div>

                    <div className={styles.historyCardMeta}>
                      <div>{entry.summary}</div>
                      <div className={styles.historyCardMetaRow}>
                        <span>زمان ثبت: {formatDate(entry.savedAt)}</span>
                        <span>·</span>
                        <span>{entry.config.header.menu.items.length} آیتم منو</span>
                        <span>·</span>
                        <span>{entry.config.header.kpiWidgets?.length ?? 0} شاخص KPI</span>
                      </div>
                    </div>

                    <div className={styles.historyCardActions}>
                      {isCurrent ? (
                        <span className={styles.historyLiveBadge}>
                          <CheckIcon size={14} />
                          <span>نسخهٔ فعال جاری در استودیو</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={styles.historyActionBtn}
                          onClick={() => onRestore(entry)}
                          title="بازگردانی قالب و تم به این نسخه"
                        >
                          <RotateCcwIcon size={13} />
                          <span>بازگردانی این نسخه</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              });
              })()}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
