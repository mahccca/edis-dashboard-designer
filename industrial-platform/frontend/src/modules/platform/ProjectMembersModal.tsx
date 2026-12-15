import { useCallback, useEffect, useState } from "react";
import { ApiError, http } from "../../shared/api/http";
import type { Project } from "../../shared/api/types";
import ui from "../../shared/ui/controls.module.css";
import { TrashIcon } from "../../shared/ui/TrashIcon";
import styles from "./ProjectMembersModal.module.css";

interface MemberItem {
  userId: string;
  username: string;
  displayName: string;
  isPlatformAdmin: boolean;
  roleKey: string;
  createdAt: string | null;
}

interface AvailableUser {
  id: string;
  username: string;
  displayName: string;
  isPlatformAdmin: boolean;
}

const ROLE_OPTIONS = [
  { id: "owner", label: "مالک (Owner)" },
  { id: "admin", label: "ادمین (Admin)" },
  { id: "designer", label: "طراح (Designer)" },
  { id: "engineer", label: "مهندس (Engineer)" },
  { id: "operator", label: "اپراتور (Operator)" },
  { id: "viewer", label: "مشاهده‌گر (Viewer)" },
] as const;

export function ProjectMembersModal({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const [members, setMembers] = useState<MemberItem[]>([]);
  const [availableUsers, setAvailableUsers] = useState<AvailableUser[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [selectedUserId, setSelectedUserId] = useState("");
  const [selectedRole, setSelectedRole] = useState("admin");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await http.get<{ items: MemberItem[]; availableUsers: AvailableUser[]; currentUserId?: string }>(
        `/projects/${project.id}/members`,
      );
      setMembers(res.data.items);
      setAvailableUsers(res.data.availableUsers);
      setCurrentUserId(res.data.currentUserId ?? null);
    } catch (e) {
      setNotice({
        text: e instanceof ApiError ? e.message : "خطا در دریافت لیست اعضای پروژه (نیاز به دسترسی مدیریت اعضا)",
        error: true,
      });
    } finally {
      setLoading(false);
    }
  }, [project.id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleAdd = async () => {
    if (!selectedUserId) return;
    setBusy(true);
    setNotice(null);
    try {
      await http.post(`/projects/${project.id}/members`, {
        body: { userId: selectedUserId, roleKey: selectedRole },
      });
      setSelectedUserId("");
      setNotice({ text: "کاربر با موفقیت به پروژه اضافه شد." });
      await load();
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : "خطا در افزودن عضو", error: true });
    } finally {
      setBusy(false);
    }
  };

  const handleChangeRole = async (userId: string, roleKey: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await http.post<MemberItem>(`/projects/${project.id}/members`, {
        body: { userId, roleKey },
      });
      setMembers((prev) => prev.map((m) => (m.userId === userId ? res.data : m)));
      setNotice({ text: "نقش کاربر به‌روزرسانی شد." });
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : "خطا در تغییر نقش", error: true });
    } finally {
      setBusy(false);
    }
  };

  const handleAddAllAdmins = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await http.post<{ addedCount: number; items: MemberItem[]; availableUsers: AvailableUser[] }>(
        `/projects/${project.id}/members/add-admins`,
      );
      setMembers(res.data.items);
      setAvailableUsers(res.data.availableUsers);
      setNotice({
        text:
          res.data.addedCount > 0
            ? `${res.data.addedCount} ادمین جدید به این پروژه اضافه شد.`
            : "همه ادمین‌های فعال هم‌اکنون عضو این پروژه هستند.",
      });
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : "خطا در افزودن ادمین‌ها", error: true });
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (m: MemberItem) => {
    setBusy(true);
    setNotice(null);
    try {
      await http.delete(`/projects/${project.id}/members/${m.userId}`);
      setMembers((prev) => prev.filter((x) => x.userId !== m.userId));
      setNotice({ text: `دسترسی «${m.displayName}» از این پروژه حذف شد.` });
    } catch (e) {
      setNotice({ text: e instanceof ApiError ? e.message : "خطا در حذف عضو", error: true });
    } finally {
      setBusy(false);
    }
  };

  const memberIds = new Set(members.map((m) => m.userId));
  const nonMembers = availableUsers.filter((u) => !memberIds.has(u.id));

  return (
    <div className={styles.overlay} onClick={onClose} role="dialog" aria-modal="true" aria-label={`اعضا و دسترسی‌های پروژه ${project.name}`}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <div className={styles.header}>
          <div>
            <h3>اعضا و دسترسی‌های پروژه — {project.name}</h3>
            <div className={styles.headerSub}>مشخص کنید کدام کاربران یا ادمین‌ها و با چه نقشی به این پروژه دسترسی داشته باشند</div>
          </div>
          <button type="button" className={ui.button} onClick={onClose}>
            بستن
          </button>
        </div>

        <div className={styles.body}>
          <div className={styles.addBox}>
            <div className={styles.addRow}>
              <select
                className={ui.select}
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                disabled={busy || loading}
                aria-label="انتخاب کاربر"
              >
                <option value="">-- انتخاب کاربر برای افزودن --</option>
                {nonMembers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName} ({u.username}){u.isPlatformAdmin ? " ★ ادمین" : ""}
                  </option>
                ))}
              </select>

              <select
                className={ui.select}
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                disabled={busy}
                aria-label="انتخاب نقش"
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className={`${ui.button} ${ui.primary}`}
                disabled={busy || !selectedUserId}
                onClick={() => void handleAdd()}
              >
                + افزودن
              </button>
            </div>

            <div className={styles.quickRow}>
              <span className={ui.muted}>اشتراک‌گذاری سریع با همه مدیران سیستم:</span>
              <button
                type="button"
                className={ui.button}
                disabled={busy || loading}
                onClick={() => void handleAddAllAdmins()}
              >
                افزودن همه ادمین‌ها به این پروژه
              </button>
            </div>
          </div>

          {notice && (
            <div className={notice.error ? ui.alert : ui.info}>{notice.text}</div>
          )}

          {loading ? (
            <div className={ui.muted}>در حال بارگذاری اعضا...</div>
          ) : (
            <>
              <div>
                <div className={ui.label} style={{ marginBottom: 6 }}>
                  اعضای فعلی این پروژه ({members.length})
                </div>
                <ul className={styles.memberList}>
                  {members.map((m) => {
                    const isSelf = currentUserId !== null && m.userId === currentUserId;
                    return (
                    <li key={m.userId} className={styles.memberRow}>
                      <div className={styles.memberInfo}>
                        <span className={styles.memberName}>
                          <span>{m.displayName}</span>
                          {isSelf && <span className={styles.adminBadge}>شما</span>}
                          {m.isPlatformAdmin && <span className={styles.adminBadge}>ادمین پلتفرم</span>}
                        </span>
                        <span className={styles.memberUser}>@{m.username}</span>
                      </div>

                      <div className={styles.memberControls}>
                        <select
                          className={ui.select}
                          style={{ width: "auto", minWidth: 135 }}
                          value={m.roleKey}
                          disabled={busy || isSelf}
                          onChange={(e) => void handleChangeRole(m.userId, e.target.value)}
                          aria-label={`نقش ${m.displayName}`}
                          title={isSelf ? "نمی‌توانید نقش خودتان را تغییر دهید" : undefined}
                        >
                          {ROLE_OPTIONS.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className={`${ui.button} ${ui.dangerIcon}`}
                          disabled={busy || isSelf}
                          onClick={() => void handleRemove(m)}
                          title={isSelf ? "نمی‌توانید خودتان را از پروژه حذف کنید" : "حذف دسترسی از پروژه"}
                          aria-label={`حذف ${m.displayName}`}
                        >
                          <TrashIcon size={14} />
                        </button>
                      </div>
                    </li>
                    );
                  })}
                </ul>
              </div>

              {nonMembers.length > 0 && (
                <div>
                  <div className={ui.label} style={{ marginBottom: 6 }}>
                    سایر کاربران سیستم — کلیک برای تخصیص دسترسی ({nonMembers.length})
                  </div>
                  <ul className={styles.memberList}>
                    {nonMembers.map((u) => (
                      <li key={u.id} className={styles.memberRow}>
                        <div className={styles.memberInfo}>
                          <span className={styles.memberName}>
                            <span>{u.displayName}</span>
                            {u.isPlatformAdmin && <span className={styles.adminBadge}>ادمین پلتفرم</span>}
                          </span>
                          <span className={styles.memberUser}>@{u.username}</span>
                        </div>
                        <div className={styles.memberControls}>
                          <button
                            type="button"
                            className={`${ui.button} ${ui.primary}`}
                            style={{ fontSize: "0.76rem", padding: "5px 10px" }}
                            disabled={busy}
                            onClick={() => void handleChangeRole(u.id, selectedRole).then(() => load())}
                          >
                            + افزودن ({ROLE_OPTIONS.find((r) => r.id === selectedRole)?.label.split(" ")[0] ?? selectedRole})
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
