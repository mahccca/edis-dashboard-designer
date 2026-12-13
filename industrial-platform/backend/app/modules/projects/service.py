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


def to_dict(p: Project) -> dict:
    return {
        "id": str(p.id), "slug": p.slug, "name": p.name, "description": p.description, "status": p.status,
        "activeThemeId": None, "runtimeVisibility": p.runtime_visibility, "lockVersion": p.lock_version,
        "createdAt": p.created_at.isoformat(), "updatedAt": p.updated_at.isoformat(),
    }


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


def list_for(db: Session, user: User, q: str | None, limit: int) -> list[Project]:
    stmt = (select(Project).join(ProjectMember, ProjectMember.project_id == Project.id)
            .where(ProjectMember.user_id == user.id, Project.status == "active").order_by(Project.created_at))
    if q:
        stmt = stmt.where(Project.name.ilike(f"%{q.replace('%', '').replace('_', '')}%"))
    return list(db.scalars(stmt.limit(limit)))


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
