import re
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ApiError, conflict, not_found
from app.modules.iam import service as iam
from app.modules.iam.models import ProjectMember, User
from app.modules.projects.models import Project, ProjectSiteLayout, ProjectSiteLayoutHistory

SLUG = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")


def to_dict(p: Project, my_role: str | None = None) -> dict:
    out = {
        "id": str(p.id), "slug": p.slug, "name": p.name, "description": p.description, "status": p.status,
        "activeThemeId": None, "runtimeVisibility": p.runtime_visibility, "lockVersion": p.lock_version,
        "createdAt": p.created_at.isoformat(), "updatedAt": p.updated_at.isoformat(),
    }
    if my_role is not None:
        out["myRole"] = my_role
    return out


def create(db: Session, user: User, slug: str, name: str, description: str | None) -> Project:
    if not user.is_platform_admin:
        raise ApiError(403, "forbidden", "Permission denied", "requires platform.create_project")
    if not SLUG.match(slug) or len(slug) > 120:
        raise ApiError(422, "validation_failed", "Validation failed",
                       errors=[{"pointer": "/slug", "code": "pattern", "message": "lower-case letters, digits and '-'"}])
    project = Project(slug=slug, name=name, description=description, created_by=user.id)
    db.add(project)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise conflict("slug_taken", "Project slug already exists") from exc
    iam.add_member(db, project.id, user.id, "owner")
    return project


def list_for_with_roles(db: Session, user: User, q: str | None, limit: int) -> list[tuple[Project, str]]:
    stmt = (select(Project, ProjectMember.role_key).join(ProjectMember, ProjectMember.project_id == Project.id)
            .where(ProjectMember.user_id == user.id, Project.status == "active").order_by(Project.created_at))
    if q:
        stmt = stmt.where(Project.name.ilike(f"%{q.replace('%', '').replace('_', '')}%"))
    return [(row[0], row[1]) for row in db.execute(stmt.limit(limit)).all()]


def list_for(db: Session, user: User, q: str | None, limit: int) -> list[Project]:
    return [p for p, _ in list_for_with_roles(db, user, q, limit)]


def get(db: Session, project_id: uuid.UUID) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise not_found("project")
    return project


def by_slug(db: Session, slug: str) -> Project | None:
    return db.scalar(select(Project).where(Project.slug == slug, Project.status == "active"))


def site_layout_to_dict(project_id: uuid.UUID, row: ProjectSiteLayout | None) -> dict[str, Any]:
    if row is None:
        return {
            "projectId": str(project_id),
            "versionNo": 0,
            "config": None,
            "updatedAt": None,
        }
    return {
        "projectId": str(row.project_id),
        "versionNo": row.version_no,
        "config": row.config,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
    }


def site_layout_history_to_dict(row: ProjectSiteLayoutHistory) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "versionNo": row.version_no,
        "savedAt": row.created_at.isoformat(),
        "note": row.note or "",
        "config": row.config,
    }


def get_site_layout(db: Session, project_id: uuid.UUID) -> ProjectSiteLayout | None:
    return db.get(ProjectSiteLayout, project_id)


def save_site_layout(
    db: Session,
    project_id: uuid.UUID,
    user_id: uuid.UUID,
    config: dict[str, Any],
    note: str | None = None,
) -> tuple[ProjectSiteLayout, ProjectSiteLayoutHistory]:
    now = datetime.now(UTC)
    existing = db.get(ProjectSiteLayout, project_id)
    if existing is None:
        next_ver = 1
        existing = ProjectSiteLayout(
            project_id=project_id,
            config=config,
            version_no=next_ver,
            updated_by=user_id,
            updated_at=now,
        )
        db.add(existing)
    else:
        next_ver = existing.version_no + 1
        existing.config = config
        existing.version_no = next_ver
        existing.updated_by = user_id
        existing.updated_at = now

    hist = ProjectSiteLayoutHistory(
        project_id=project_id,
        version_no=next_ver,
        note=(note or "").strip() or None,
        config=config,
        created_by=user_id,
    )
    db.add(hist)
    db.flush()
    return existing, hist


def list_site_layout_history(db: Session, project_id: uuid.UUID, limit: int = 40) -> list[ProjectSiteLayoutHistory]:
    stmt = (
        select(ProjectSiteLayoutHistory)
        .where(ProjectSiteLayoutHistory.project_id == project_id)
        .order_by(desc(ProjectSiteLayoutHistory.version_no))
        .limit(min(max(limit, 1), 100))
    )
    return list(db.scalars(stmt))


VALID_ROLES = {"owner", "admin", "designer", "engineer", "operator", "viewer"}


def list_members(db: Session, project_id: uuid.UUID) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    rows = db.execute(
        select(ProjectMember, User)
        .join(User, User.id == ProjectMember.user_id)
        .where(ProjectMember.project_id == project_id)
        .order_by(User.username.asc())
    ).all()
    members = [
        {
            "userId": str(user.id),
            "username": user.username,
            "displayName": user.display_name,
            "isPlatformAdmin": user.is_platform_admin,
            "roleKey": member.role_key,
            "createdAt": member.created_at.isoformat() if member.created_at else None,
        }
        for member, user in rows
    ]
    all_users = list(db.scalars(select(User).where(User.status == "active").order_by(User.username.asc())))
    available = [
        {
            "id": str(u.id),
            "username": u.username,
            "displayName": u.display_name,
            "isPlatformAdmin": u.is_platform_admin,
        }
        for u in all_users
    ]
    return members, available


def upsert_member(db: Session, project_id: uuid.UUID, user_id: uuid.UUID, role_key: str) -> dict[str, Any]:
    if role_key not in VALID_ROLES:
        raise ApiError(422, "invalid_role", f"نقش نامعتبر است: {role_key}")
    target_user = db.get(User, user_id)
    if target_user is None or target_user.status != "active":
        raise not_found("user")
    existing = db.get(ProjectMember, (project_id, user_id))
    if existing and existing.role_key == "owner" and role_key != "owner":
        owners = list(
            db.scalars(
                select(ProjectMember).where(
                    ProjectMember.project_id == project_id,
                    ProjectMember.role_key == "owner",
                )
            )
        )
        if len(owners) <= 1:
            raise conflict("last_owner", "پروژه باید حداقل یک مالک (owner) داشته باشد.")
    iam.add_member(db, project_id, user_id, role_key)
    db.flush()
    member = db.get(ProjectMember, (project_id, user_id))
    assert member is not None
    return {
        "userId": str(target_user.id),
        "username": target_user.username,
        "displayName": target_user.display_name,
        "isPlatformAdmin": target_user.is_platform_admin,
        "roleKey": member.role_key,
        "createdAt": member.created_at.isoformat() if member.created_at else None,
    }


def add_all_platform_admins(db: Session, project_id: uuid.UUID) -> int:
    admins = list(
        db.scalars(
            select(User).where(User.is_platform_admin.is_(True), User.status == "active")
        )
    )
    added = 0
    for admin in admins:
        existing = db.get(ProjectMember, (project_id, admin.id))
        if existing is None:
            iam.add_member(db, project_id, admin.id, "admin")
            added += 1
    db.flush()
    return added


def remove_member(db: Session, project_id: uuid.UUID, user_id: uuid.UUID) -> None:
    member = db.get(ProjectMember, (project_id, user_id))
    if member is None:
        raise not_found("project_member")
    if member.role_key == "owner":
        owners = list(
            db.scalars(
                select(ProjectMember).where(
                    ProjectMember.project_id == project_id,
                    ProjectMember.role_key == "owner",
                )
            )
        )
        if len(owners) <= 1:
            raise conflict("last_owner", "نمی‌توانید آخرین مالک (owner) پروژه را حذف کنید.")
    db.delete(member)
    db.flush()
