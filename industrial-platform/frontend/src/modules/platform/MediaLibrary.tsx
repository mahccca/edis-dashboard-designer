import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { ApiError, http } from "../../shared/api/http";
import type { Project } from "../../shared/api/types";
import ui from "../../shared/ui/controls.module.css";
import { TrashIcon } from "../../shared/ui/TrashIcon";
import styles from "./MediaLibrary.module.css";

export interface MediaAssetItem {
  id: string;
  projectId: string;
  kind: "image" | "svg" | "cad" | "model3d" | "document" | string;
  contentType: string;
  filename: string;
  byteSize: number;
  url: string;
  createdAt: string;
  updatedAt: string;
}

const KIND_FILTERS = [
  { id: "all", label: "همه" },
  { id: "image", label: "تصاویر" },
  { id: "svg", label: "SVG" },
  { id: "cad", label: "CAD / DXF" },
  { id: "model3d", label: "مدل سه‌بعدی" },
  { id: "document", label: "اسناد" },
] as const;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("خطا در خواندن فایل"));
    reader.readAsDataURL(file);
  });
}

interface MediaLibraryProps {
  project: Project;
  onSelectAsset?: (asset: MediaAssetItem) => void;
  defaultKind?: string;
  compact?: boolean;
}

export function MediaLibrary({ project, onSelectAsset, defaultKind = "all", compact = false }: MediaLibraryProps) {
  const [items, setItems] = useState<MediaAssetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [kind, setKind] = useState<string>(defaultKind);
  const [query, setQuery] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await http.get<{ items: MediaAssetItem[] }>(`/projects/${project.id}/media`, {
        query: {
          kind: kind !== "all" ? kind : undefined,
          q: query.trim() || undefined,
        },
      });
      setItems(res.data.items);
    } catch (e) {
      setMessage({ text: e instanceof ApiError ? e.message : "خطا در دریافت لیست رسانه‌ها", error: true });
    } finally {
      setLoading(false);
    }
  }, [project.id, kind, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setMessage(null);
    let uploadedCount = 0;
    let lastError: string | null = null;

    for (const file of Array.from(fileList)) {
      if (file.size > 15 * 1024 * 1024) {
        lastError = `فایل «${file.name}» بیشتر از ۱۵ مگابایت است.`;
        continue;
      }
      try {
        const dataBase64 = await fileToBase64(file);
        await http.post<MediaAssetItem>(`/projects/${project.id}/media`, {
          body: {
            filename: file.name,
            contentType: file.type || null,
            dataBase64,
          },
        });
        uploadedCount++;
      } catch (e) {
        lastError = e instanceof ApiError ? e.message : `خطا در آپلود ${file.name}`;
      }
    }

    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (uploadedCount > 0) {
      setMessage({
        text: lastError
          ? `${uploadedCount} فایل آپلود شد (برخی خطا داشتند: ${lastError})`
          : `${uploadedCount} فایل با موفقیت آپلود و در سرور ذخیره شد.`,
        error: Boolean(lastError),
      });
      await load();
    } else if (lastError) {
      setMessage({ text: lastError, error: true });
    }
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleDelete = async (asset: MediaAssetItem) => {
    try {
      await http.delete(`/media/${asset.id}`);
      setItems((prev) => prev.filter((x) => x.id !== asset.id));
      setMessage({ text: `فایل «${asset.filename}» حذف شد.` });
    } catch (e) {
      setMessage({ text: e instanceof ApiError ? e.message : "خطا در حذف فایل", error: true });
    }
  };

  const handleCopyUrl = async (asset: MediaAssetItem) => {
    try {
      await navigator.clipboard.writeText(asset.url);
      setCopiedId(asset.id);
      setTimeout(() => setCopiedId((prev) => (prev === asset.id ? null : prev)), 1800);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div className={compact ? undefined : styles.container} style={compact ? { display: "flex", flexDirection: "column", gap: 14 } : undefined}>
      {!compact && (
        <div className={styles.topBar}>
          <div className={styles.titleGroup}>
            <h2>مدیریت رسانه و فایل‌ها — {project.name}</h2>
            <p>آپلود و مدیریت تصاویر، لوگو، فایل‌های SVG/DXF و مدل‌های سه‌بعدی با ذخیره‌سازی سمت سرور</p>
          </div>
          <button
            type="button"
            className={`${ui.button} ${ui.primary}`}
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? "در حال آپلود..." : "+ آپلود فایل جدید"}
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".png,.jpg,.jpeg,.webp,.gif,.svg,.ico,.dxf,.glb,.gltf,.pdf"
        style={{ display: "none" }}
        onChange={(e) => void handleFiles(e.target.files)}
      />

      {/* Drag & Drop Upload Zone */}
      <div
        className={`${styles.dropZone} ${dragActive ? styles.dropZoneActive : ""}`}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") fileInputRef.current?.click();
        }}
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
        <div className={styles.dropZoneTitle}>
          {uploading ? "در حال ارسال فایل‌ها به سرور..." : "فایل‌ها را اینجا بکشید و رها کنید یا برای انتخاب کلیک کنید"}
        </div>
        <div className={styles.dropZoneSub}>
          فرمت‌های مجاز: PNG, JPG, WEBP, GIF, SVG, DXF, GLB, GLTF, PDF (حداکثر ۱۵ مگابایت)
        </div>
      </div>

      {message && (
        <div className={message.error ? ui.alert : ui.info}>{message.text}</div>
      )}

      {/* Filter Tabs + Search */}
      <div className={styles.toolbar}>
        <div className={styles.filterTabs} role="tablist">
          {KIND_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={kind === f.id}
              className={`${styles.filterTab} ${kind === f.id ? styles.filterTabActive : ""}`}
              onClick={() => setKind(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className={styles.searchWrap}>
          <input
            type="search"
            className={ui.input}
            placeholder="جستجو در نام فایل..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="جستجو در نام فایل"
          />
        </div>
      </div>

      {/* Asset Grid */}
      {loading ? (
        <div className={styles.empty}>در حال بارگذاری رسانه‌ها...</div>
      ) : items.length === 0 ? (
        <div className={styles.empty}>
          هنوز فایلی در این بخش آپلود نشده است. از کادر بالا فایل خود را آپلود کنید.
        </div>
      ) : (
        <div className={styles.grid}>
          {items.map((asset) => {
            const isPreviewable = asset.kind === "image" || asset.kind === "svg";
            return (
              <div key={asset.id} className={styles.card}>
                <div className={styles.thumb}>
                  <span className={styles.kindBadge}>{asset.kind}</span>
                  {isPreviewable ? (
                    <img src={asset.url} alt={asset.filename} loading="lazy" />
                  ) : (
                    <div className={styles.fileFallback}>
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                      </svg>
                      <span>{asset.kind.toUpperCase()}</span>
                    </div>
                  )}
                </div>
                <div className={styles.meta}>
                  <div className={styles.filename} title={asset.filename}>
                    {asset.filename}
                  </div>
                  <div className={styles.subMeta}>
                    <span dir="ltr">{formatBytes(asset.byteSize)}</span>
                    <span>{new Date(asset.createdAt).toLocaleDateString("fa-IR")}</span>
                  </div>
                </div>
                <div className={styles.actions}>
                  {onSelectAsset ? (
                    <button
                      type="button"
                      className={`${ui.button} ${ui.primary}`}
                      onClick={() => onSelectAsset(asset)}
                    >
                      انتخاب
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={ui.button}
                      onClick={() => void handleCopyUrl(asset)}
                    >
                      {copiedId === asset.id ? "کپی شد ✓" : "کپی آدرس"}
                    </button>
                  )}
                  <button
                    type="button"
                    className={`${ui.button} ${ui.dangerIcon}`}
                    style={{ flex: "0 0 auto" }}
                    onClick={() => void handleDelete(asset)}
                    title="حذف فایل"
                    aria-label={`حذف ${asset.filename}`}
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function MediaPickerModal({
  open,
  project,
  defaultKind = "image",
  onSelect,
  onClose,
}: {
  open: boolean;
  project: Project;
  defaultKind?: string;
  onSelect: (asset: MediaAssetItem) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className={styles.modalOverlay} onClick={onClose} role="dialog" aria-modal="true" aria-label="انتخاب یا آپلود رسانه">
      <div className={styles.modalDialog} onClick={(e) => e.stopPropagation()}>
        <div className={styles.modalHeader}>
          <h3>انتخاب یا آپلود رسانه</h3>
          <button type="button" className={ui.button} onClick={onClose}>
            بستن
          </button>
        </div>
        <div className={styles.modalBody}>
          <MediaLibrary
            project={project}
            defaultKind={defaultKind}
            compact
            onSelectAsset={(asset) => {
              onSelect(asset);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
