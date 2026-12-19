import type { BindingRef, BindingValue, ComponentSpec, DataBinding, DocNode } from "../../shared/api/types";
import { localize } from "../../shared/i18n";
import type {
  ButtonActionConfig,
  ButtonVariantType,
  SwapActionPayload,
} from "../../shared/rendering/slotStore";
import ui from "../../shared/ui/controls.module.css";
import { BindingPicker } from "./BindingPicker";
import type { EditorCatalog } from "./useEditorData";

const MAX_DEPTH = 4;

interface Props {
  action: ButtonActionConfig;
  onChange: (next: ButtonActionConfig | undefined) => void;
  components: ComponentSpec[];
  allNodes: DocNode[];
  projectId: string;
  catalog: EditorCatalog;
  values: Record<string, BindingValue>;
  onBindingCreated: (b: DataBinding) => Promise<void>;
  onStartPickTarget?: (onPick: (nodeId: string) => void) => void;
  isPickingTarget?: boolean;
  depth?: number;
  allowNavigate?: boolean;
}

const NODE_TYPE_FA: Record<string, string> = {
  section: "بخش",
  row: "ردیف",
  column: "ستون",
  container: "کانتینر",
  stack: "چیدمان",
  grid: "شبکه",
  heading: "تیتر",
  text: "متن",
  component: "کامپوننت",
  image: "تصویر",
  repeater: "تکرارکننده",
};

function friendlyNodeLabel(n: DocNode): string {
  const typeLabel = n.props?.asButton ? "دکمه" : NODE_TYPE_FA[n.type] ?? n.type;
  const textRaw = n.props?.text ?? n.props?.title ?? n.props?.label;
  const preview =
    typeof textRaw === "string"
      ? textRaw
      : textRaw && typeof textRaw === "object"
        ? localize(textRaw as never, "fa")
        : n.component?.definitionKey ?? "";
  const trimmed = preview.trim().slice(0, 24);
  return trimmed ? `${typeLabel}: «${trimmed}» (${n.id})` : `${typeLabel} (${n.id})`;
}

function ComponentBindingsEditor({
  spec,
  bindings,
  onChange,
  projectId,
  catalog,
  values,
  onBindingCreated,
}: {
  spec: ComponentSpec;
  bindings: Record<string, BindingRef>;
  onChange: (next: Record<string, BindingRef>) => void;
  projectId: string;
  catalog: EditorCatalog;
  values: Record<string, BindingValue>;
  onBindingCreated: (b: DataBinding) => Promise<void>;
}) {
  if (!spec.inputs || spec.inputs.length === 0) return null;

  const setKey = (inputKey: string, ref: BindingRef | undefined) => {
    const next = { ...bindings };
    if (ref) next[inputKey] = ref;
    else delete next[inputKey];
    onChange(next);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 6, borderTop: "1px dashed var(--ui-edge, #26282c)" }}>
      <span className={ui.label} style={{ fontSize: "0.74rem", opacity: 0.95 }}>
        🔗 اتصال داده زنده / API برای «{localize(spec.name, "fa")}»
      </span>
      {spec.inputs.map((input) => (
        <BindingPicker
          key={input.key}
          projectId={projectId}
          inputKey={input.key}
          current={bindings[input.key]}
          catalog={catalog}
          values={values}
          onChange={(ref) => setKey(input.key, ref)}
          onCreated={onBindingCreated}
        />
      ))}
    </div>
  );
}

function ComponentPropsEditor({
  spec,
  values,
  onChange,
}: {
  spec: ComponentSpec;
  values: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  if (!spec.properties || spec.properties.length === 0) return null;

  const setKey = (key: string, val: unknown) => {
    const next = { ...values };
    if (val === undefined || val === "") delete next[key];
    else next[key] = val;
    onChange(next);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 6, borderTop: "1px dashed var(--ui-edge, #26282c)" }}>
      <span className={ui.label} style={{ fontSize: "0.74rem", opacity: 0.9 }}>
        تنظیمات کامپوننت «{localize(spec.name, "fa")}»
      </span>
      {spec.properties.map((p) => {
        const cur = values[p.key] ?? spec.defaults?.[p.key];
        const label = localize(p.label, "fa");
        if (p.type === "boolean") {
          return (
            <label key={p.key} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.76rem", cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={Boolean(cur)}
                onChange={(e) => setKey(p.key, e.target.checked)}
              />
              <span>{label}</span>
            </label>
          );
        }
        if (p.type === "enum" && p.enum) {
          return (
            <label key={p.key} className={ui.field}>
              <span className={ui.label} style={{ fontSize: "0.74rem" }}>{label}</span>
              <select
                className={ui.select}
                value={String(cur ?? "")}
                onChange={(e) => setKey(p.key, e.target.value)}
              >
                {p.enum.map((opt) => (
                  <option key={String(opt)} value={String(opt)}>{String(opt)}</option>
                ))}
              </select>
            </label>
          );
        }
        if (p.type === "number" || p.type === "integer") {
          return (
            <label key={p.key} className={ui.field}>
              <span className={ui.label} style={{ fontSize: "0.74rem" }}>{label}</span>
              <input
                type="number"
                className={ui.input}
                value={cur === undefined || cur === null ? "" : String(cur)}
                onChange={(e) => setKey(p.key, e.target.value === "" ? undefined : Number(e.target.value))}
              />
            </label>
          );
        }
        const textVal = typeof cur === "object" && cur !== null ? localize(cur as never, "fa") : String(cur ?? "");
        return (
          <label key={p.key} className={ui.field}>
            <span className={ui.label} style={{ fontSize: "0.74rem" }}>{label}</span>
            <input
              type="text"
              className={ui.input}
              value={textVal}
              onChange={(e) => setKey(p.key, e.target.value)}
            />
          </label>
        );
      })}
    </div>
  );
}

export function AjaxActionEditor({
  action,
  onChange,
  components,
  allNodes,
  projectId,
  catalog,
  values,
  onBindingCreated,
  onStartPickTarget,
  isPickingTarget = false,
  depth = 0,
  allowNavigate = true,
}: Props) {
  const actionType = action?.type ?? "navigate";
  const selectableTargets = allNodes.filter((n) => n.type !== "root");
  const defaultComp = components[0];

  const handleTypeChange = (nextType: ButtonActionConfig["type"]) => {
    if (nextType === "navigate") {
      onChange(undefined);
    } else if (nextType === "swapComponent") {
      onChange({
        type: "swapComponent",
        targetNodeId: "self",
        swapKind: "component",
        component: defaultComp
          ? { definitionId: defaultComp.id, definitionKey: defaultComp.key, version: defaultComp.version }
          : undefined,
        props: {},
        keepAlive: true,
        showBackButton: true,
      });
    } else if (nextType === "toggleVisibility") {
      onChange({
        type: "toggleVisibility",
        targetNodeId: selectableTargets[0]?.id ?? "",
      });
    } else if (nextType === "openModal") {
      onChange({
        type: "openModal",
        component: defaultComp
          ? { definitionId: defaultComp.id, definitionKey: defaultComp.key, version: defaultComp.version }
          : { definitionId: "", definitionKey: "", version: "" },
        props: {},
      });
    }
  };

  const boxStyle = {
    display: "flex",
    flexDirection: "column" as const,
    gap: 8,
    marginTop: 6,
    padding: 10,
    borderRadius: 8,
    border: "1px solid var(--ui-accent-border, rgba(56,189,248,0.35))",
    background: depth % 2 === 0 ? "var(--ui-accent-soft, rgba(56,189,248,0.06))" : "var(--ui-well, rgba(0,0,0,0.12))",
  };

  const pickedSwapSpec =
    action.type === "swapComponent" && action.component
      ? components.find((c) => c.id === action.component?.definitionId && c.version === action.component?.version)
      : undefined;

  const pickedModalSpec =
    action.type === "openModal" && action.component
      ? components.find((c) => c.id === action.component.definitionId && c.version === action.component.version)
      : undefined;

  const updateSwap = (patch: Partial<SwapActionPayload>) => {
    if (action.type !== "swapComponent") return;
    onChange({ ...action, ...patch });
  };

  return (
    <div className={ui.field} style={{ marginTop: depth === 0 ? 10 : 4 }}>
      <span className={ui.label}>
        {depth === 0 ? "نوع عملکرد کلیک (Action)" : `اکشن تو در تو — سطح ${depth + 1}`}
      </span>
      <select
        className={ui.select}
        value={actionType}
        onChange={(e) => handleTypeChange(e.target.value as ButtonActionConfig["type"])}
      >
        {allowNavigate && <option value="navigate">انتقال به صفحه / لینک (Navigate)</option>}
        {!allowNavigate && <option value="navigate">-- بدون اکشن تو در تو --</option>}
        <option value="swapComponent">⚡ جایگزینی درجا — AJAX (Swap)</option>
        <option value="toggleVisibility">👁 نمایش / مخفی کردن المان (Toggle)</option>
        <option value="openModal">🪟 باز کردن کامپوننت در پاپ‌آپ (Modal)</option>
      </select>

      {action.type === "swapComponent" && (
        <div style={boxStyle}>
          <div className={ui.field}>
            <span className={ui.label}>ناحیه / المان هدف (Target Slot)</span>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <select
                className={ui.select}
                style={{ flex: 1, minWidth: 0 }}
                value={action.targetNodeId || "self"}
                onChange={(e) => updateSwap({ targetNodeId: e.target.value })}
              >
                <option value="self">خود همین دکمه / ناحیه (Self)</option>
                {selectableTargets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {friendlyNodeLabel(t)}
                  </option>
                ))}
              </select>
              {onStartPickTarget && (
                <button
                  type="button"
                  className={`${ui.button} ${isPickingTarget ? ui.primary : ""}`}
                  style={{ whiteSpace: "nowrap", flexShrink: 0, fontSize: "0.74rem", padding: "5px 9px" }}
                  title="روی المان مورد نظر در صفحه کلیک کنید"
                  onClick={() => onStartPickTarget((pickedId) => updateSwap({ targetNodeId: pickedId }))}
                >
                  {isPickingTarget ? "کلیک روی صفحه…" : "🎯 انتخاب از صفحه"}
                </button>
              )}
            </div>
          </div>

          <label className={ui.field}>
            <span className={ui.label}>نوع المان جایگزین</span>
            <select
              className={ui.select}
              value={action.swapKind ?? "component"}
              onChange={(e) => {
                const nextKind = e.target.value as "component" | "button";
                if (nextKind === "button") {
                  updateSwap({
                    swapKind: "button",
                    buttonText: action.buttonText || "دکمه مرحله بعدی",
                    buttonVariant: action.buttonVariant || "primary",
                  });
                } else {
                  updateSwap({
                    swapKind: "component",
                    component:
                      action.component ??
                      (defaultComp
                        ? { definitionId: defaultComp.id, definitionKey: defaultComp.key, version: defaultComp.version }
                        : undefined),
                  });
                }
              }}
            >
              <option value="component">کامپوننت از کاتالوگ (جدول، فرم، KPI، نمودار...)</option>
              <option value="button">دکمه تعاملی جدید (با متن و اکشن مجزا)</option>
            </select>
          </label>

          {(action.swapKind ?? "component") === "button" ? (
            <>
              <label className={ui.field}>
                <span className={ui.label}>متن دکمه جایگزین</span>
                <input
                  className={ui.input}
                  placeholder="مثلاً مرحله بعدی"
                  value={action.buttonText ?? ""}
                  onChange={(e) => updateSwap({ buttonText: e.target.value })}
                />
              </label>
              <label className={ui.field}>
                <span className={ui.label}>طرح دکمه جایگزین</span>
                <select
                  className={ui.select}
                  value={action.buttonVariant ?? "primary"}
                  onChange={(e) => updateSwap({ buttonVariant: e.target.value as ButtonVariantType })}
                >
                  <option value="primary">اصلی (Primary)</option>
                  <option value="secondary">ثانویه (Secondary)</option>
                  <option value="outline">خطی (Outline)</option>
                  <option value="danger">هشدار (Danger)</option>
                </select>
              </label>

              {depth < MAX_DEPTH && (
                <AjaxActionEditor
                  action={action.nestedAction ?? { type: "navigate" }}
                  onChange={(next) => updateSwap({ nestedAction: next })}
                  components={components}
                  allNodes={allNodes}
                  projectId={projectId}
                  catalog={catalog}
                  values={values}
                  onBindingCreated={onBindingCreated}
                  onStartPickTarget={onStartPickTarget}
                  isPickingTarget={isPickingTarget}
                  depth={depth + 1}
                  allowNavigate={false}
                />
              )}
            </>
          ) : (
            <>
              <label className={ui.field}>
                <span className={ui.label}>کامپوننت جایگزین</span>
                <select
                  className={ui.select}
                  value={action.component ? `${action.component.definitionId}@${action.component.version}` : ""}
                  onChange={(e) => {
                    const picked = components.find((c) => `${c.id}@${c.version}` === e.target.value);
                    if (picked) {
                      updateSwap({
                        component: { definitionId: picked.id, definitionKey: picked.key, version: picked.version },
                        props: {},
                        bindings: {},
                      });
                    }
                  }}
                >
                  {components.map((c) => (
                    <option key={`${c.id}@${c.version}`} value={`${c.id}@${c.version}`}>
                      {localize(c.name, "fa")} ({c.key})
                    </option>
                  ))}
                </select>
              </label>

              <label className={ui.field}>
                <span className={ui.label}>عنوان نوار بالای نمای جدید</span>
                <input
                  className={ui.input}
                  placeholder="مثلاً جزئیات پمپ ۱"
                  value={action.title ?? ""}
                  onChange={(e) => updateSwap({ title: e.target.value || undefined })}
                />
              </label>

              {pickedSwapSpec && (
                <>
                  <ComponentPropsEditor
                    spec={pickedSwapSpec}
                    values={action.props ?? {}}
                    onChange={(nextProps) => updateSwap({ props: nextProps })}
                  />
                  <ComponentBindingsEditor
                    spec={pickedSwapSpec}
                    bindings={action.bindings ?? {}}
                    onChange={(nextBindings) => updateSwap({ bindings: nextBindings })}
                    projectId={projectId}
                    catalog={catalog}
                    values={values}
                    onBindingCreated={onBindingCreated}
                  />
                </>
              )}

              {depth < MAX_DEPTH && (
                <div style={{ paddingTop: 6, borderTop: "1px dashed var(--ui-edge, #26282c)", display: "flex", flexDirection: "column", gap: 6 }}>
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.76rem", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={Boolean(action.nestedAction)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          updateSwap({
                            nestedButtonLabel: action.nestedButtonLabel || "مرحله بعدی",
                            nestedButtonVariant: action.nestedButtonVariant || "primary",
                            nestedAction: {
                              type: "swapComponent",
                              targetNodeId: "self",
                              swapKind: "component",
                              component: defaultComp
                                ? { definitionId: defaultComp.id, definitionKey: defaultComp.key, version: defaultComp.version }
                                : undefined,
                              props: {},
                              keepAlive: true,
                              showBackButton: true,
                            },
                          });
                        } else {
                          updateSwap({ nestedAction: undefined });
                        }
                      }}
                    />
                    <span>افزودن دکمه AJAX تو در تو داخل این کامپوننت</span>
                  </label>

                  {action.nestedAction && (
                    <>
                      <label className={ui.field}>
                        <span className={ui.label} style={{ fontSize: "0.74rem" }}>متن دکمه تو در تو</span>
                        <input
                          className={ui.input}
                          value={action.nestedButtonLabel ?? "مرحله بعدی"}
                          onChange={(e) => updateSwap({ nestedButtonLabel: e.target.value })}
                        />
                      </label>
                      <AjaxActionEditor
                        action={action.nestedAction}
                        onChange={(next) => updateSwap({ nestedAction: next })}
                        components={components}
                        allNodes={allNodes}
                        projectId={projectId}
                        catalog={catalog}
                        values={values}
                        onBindingCreated={onBindingCreated}
                        depth={depth + 1}
                        allowNavigate={false}
                      />
                    </>
                  )}
                </div>
              )}
            </>
          )}

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.76rem", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={action.keepAlive !== false}
              onChange={(e) => updateSwap({ keepAlive: e.target.checked })}
            />
            <span>حفظ وضعیت (State) المان قبلی (Keep-Alive)</span>
          </label>

          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.76rem", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={action.showBackButton !== false}
              onChange={(e) => updateSwap({ showBackButton: e.target.checked })}
            />
            <span>نمایش دکمه «بازگشت» در بالای نمای جدید</span>
          </label>
        </div>
      )}

      {action.type === "toggleVisibility" && (
        <div style={boxStyle}>
          <div className={ui.field}>
            <span className={ui.label}>المان هدف برای نمایش / مخفی‌سازی</span>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <select
                className={ui.select}
                style={{ flex: 1, minWidth: 0 }}
                value={action.targetNodeId}
                onChange={(e) => onChange({ ...action, targetNodeId: e.target.value })}
              >
                <option value="">-- انتخاب المان --</option>
                {selectableTargets.map((t) => (
                  <option key={t.id} value={t.id}>
                    {friendlyNodeLabel(t)}
                  </option>
                ))}
              </select>
              {onStartPickTarget && (
                <button
                  type="button"
                  className={`${ui.button} ${isPickingTarget ? ui.primary : ""}`}
                  style={{ whiteSpace: "nowrap", flexShrink: 0, fontSize: "0.74rem", padding: "5px 9px" }}
                  title="روی المان مورد نظر در صفحه کلیک کنید"
                  onClick={() => onStartPickTarget((pickedId) => onChange({ ...action, targetNodeId: pickedId }))}
                >
                  {isPickingTarget ? "کلیک روی صفحه…" : "🎯 انتخاب از صفحه"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {action.type === "openModal" && (
        <div style={boxStyle}>
          <label className={ui.field}>
            <span className={ui.label}>کامپوننت داخل پاپ‌آپ</span>
            <select
              className={ui.select}
              value={`${action.component.definitionId}@${action.component.version}`}
              onChange={(e) => {
                const picked = components.find((c) => `${c.id}@${c.version}` === e.target.value);
                if (picked) {
                  onChange({
                    ...action,
                    component: { definitionId: picked.id, definitionKey: picked.key, version: picked.version },
                    props: {},
                    bindings: {},
                  });
                }
              }}
            >
              {components.map((c) => (
                <option key={`${c.id}@${c.version}`} value={`${c.id}@${c.version}`}>
                  {localize(c.name, "fa")} ({c.key})
                </option>
              ))}
            </select>
          </label>
          <label className={ui.field}>
            <span className={ui.label}>عنوان پنجره پاپ‌آپ</span>
            <input
              className={ui.input}
              placeholder="مثلاً جزئیات تله‌متری"
              value={action.title ?? ""}
              onChange={(e) => onChange({ ...action, title: e.target.value || undefined })}
            />
          </label>
          {pickedModalSpec && (
            <>
              <ComponentPropsEditor
                spec={pickedModalSpec}
                values={action.props ?? {}}
                onChange={(nextProps) => onChange({ ...action, props: nextProps })}
              />
              <ComponentBindingsEditor
                spec={pickedModalSpec}
                bindings={action.bindings ?? {}}
                onChange={(nextBindings) => onChange({ ...action, bindings: nextBindings })}
                projectId={projectId}
                catalog={catalog}
                values={values}
                onBindingCreated={onBindingCreated}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
