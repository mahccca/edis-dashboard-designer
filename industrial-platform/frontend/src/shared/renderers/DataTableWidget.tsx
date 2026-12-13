import { useMemo, useState, type CSSProperties } from "react";
import type { RendererProps } from "../element-registry";
import { localize } from "../i18n";
import { resolvePartStyle } from "../style-engine/parts";
import { TestDataBadge } from "../ui/TestDataBadge";
import styles from "./DataTableWidget.module.css";

type RowRecord = Record<string, unknown>;

const SAMPLE_ROWS: RowRecord[] = [
  { id: "PMP-01", name: "پمپ اصلی خط ۱", pressure: 4.8, status: "فعال" },
  { id: "PMP-02", name: "پمپ رزرو خط ۱", pressure: 0.2, status: "آماده‌باش" },
  { id: "TNK-03", name: "مخزن ذخیره A", pressure: 2.1, status: "فعال" },
  { id: "VLV-12", name: "شیر کنترل ورودی", pressure: 3.4, status: "هشدار" },
];

function extractRows(raw: unknown): RowRecord[] {
  if (Array.isArray(raw)) {
    return raw.filter((r): r is RowRecord => typeof r === "object" && r !== null && !Array.isArray(r));
  }
  if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.items)) return extractRows(obj.items);
    if (Array.isArray(obj.rows)) return extractRows(obj.rows);
    if (Array.isArray(obj.data)) return extractRows(obj.data);
  }
  return [];
}

function formatCell(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "بله" : "خیر";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

export function DataTableWidget({ node, inputs, testData, locale, appearanceMode = "night", pagePartBag }: RendererProps) {
  const props = (node.props ?? {}) as Record<string, unknown>;
  const title = localize(props.title as never, locale) || "جدول داده";
  const searchable = props.searchable !== false;
  const sortable = props.sortable !== false;
  const striped = props.striped !== false;
  const compact = Boolean(props.compact);
  const pageSize = Math.max(1, Math.min(100, Number(props.pageSize ?? 5) || 5));
  const configuredCols = typeof props.columns === "string"
    ? props.columns.split(",").map((c) => c.trim()).filter(Boolean)
    : [];

  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  const bound = inputs.dataset;
  const hasBoundData = Boolean(bound && bound.value !== null && bound.value !== undefined);
  const sourceRows = useMemo(() => {
    const extracted = hasBoundData ? extractRows(bound?.value) : [];
    return extracted.length > 0 ? extracted : hasBoundData ? [] : SAMPLE_ROWS;
  }, [bound?.value, hasBoundData]);

  const columns = useMemo(() => {
    if (configuredCols.length > 0) return configuredCols;
    const keys = new Set<string>();
    for (const row of sourceRows.slice(0, 20)) {
      for (const k of Object.keys(row)) keys.add(k);
    }
    return [...keys];
  }, [configuredCols, sourceRows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = !q
      ? sourceRows
      : sourceRows.filter((row) =>
          columns.some((col) => formatCell(row[col]).toLowerCase().includes(q)),
        );

    if (sortable && sortKey) {
      list = [...list].sort((a, b) => {
        const va = a[sortKey];
        const vb = b[sortKey];
        const na = Number(va);
        const nb = Number(vb);
        let cmp = 0;
        if (Number.isFinite(na) && Number.isFinite(nb) && va !== "" && vb !== "") {
          cmp = na - nb;
        } else {
          cmp = formatCell(va).localeCompare(formatCell(vb), locale);
        }
        return sortDir === "asc" ? cmp : -cmp;
      });
    }
    return list;
  }, [sourceRows, columns, query, sortable, sortKey, sortDir, locale]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (col: string) => {
    if (!sortable) return;
    if (sortKey === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(col);
      setSortDir("asc");
    }
  };

  const frameStyle = resolvePartStyle(node, "frame", appearanceMode, pagePartBag ?? {}) as CSSProperties;
  const titleStyle = resolvePartStyle(node, "title", appearanceMode, pagePartBag ?? {}) as CSSProperties;

  return (
    <div className={styles.frame} style={frameStyle}>
      <div className={styles.header}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <h3 className={styles.title} style={titleStyle}>{title}</h3>
          {testData.dataset && <TestDataBadge />}
        </div>
        {searchable && (
          <input
            type="search"
            className={styles.searchInput}
            placeholder="جستجو در جدول..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            aria-label="جستجو در جدول"
          />
        )}
      </div>

      <div className={styles.tableWrap}>
        <table className={`${styles.table} ${striped ? styles.striped : ""} ${compact ? styles.compact : ""}`}>
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col}
                  className={sortable ? styles.thSortable : undefined}
                  onClick={() => toggleSort(col)}
                >
                  <span>{col}</span>
                  {sortable && sortKey === col && (
                    <span className={styles.sortMark}>{sortDir === "asc" ? "▲" : "▼"}</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={Math.max(1, columns.length)} className={styles.emptyRow}>
                  ردیفی برای نمایش یافت نشد.
                </td>
              </tr>
            ) : (
              visibleRows.map((row, idx) => (
                <tr key={idx}>
                  {columns.map((col) => (
                    <td key={col}>{formatCell(row[col])}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className={styles.footer}>
        <span>
          نمایش {visibleRows.length} از {filteredRows.length} ردیف
          {!hasBoundData ? " (داده نمونه)" : ""}
        </span>
        {totalPages > 1 && (
          <div className={styles.pager}>
            <button
              type="button"
              className={styles.pageBtn}
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              قبلی
            </button>
            <span>
              صفحه {safePage} از {totalPages}
            </span>
            <button
              type="button"
              className={styles.pageBtn}
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              بعدی
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
