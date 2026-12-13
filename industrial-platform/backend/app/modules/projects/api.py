import uuid
from typing import Any

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, Field

from app.core.auth import Ctx, current
from app.core.http import etag, page_params
from app.modules.audit.service import record
from app.modules.iam.service import authorize
from app.modules.projects import service

router = APIRouter(tags=["projects"])


class ProjectCreate(BaseModel):
    model_config = {"extra": "forbid"}
    slug: str = Field(min_length=1, max_length=120)
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)


class SiteLayoutSave(BaseModel):
    model_config = {"extra": "forbid"}
    config: dict[str, Any]
    note: str | None = Field(default=None, max_length=500)


@router.get("/projects")
def list_projects(q: str | None = None, limit: int | None = None, ctx: Ctx = Depends(current)) -> dict:
    assert ctx.user
    items = service.list_for(ctx.db, ctx.user, q, page_params(limit))
    return {"items": [service.to_dict(p) for p in items], "nextCursor": None}


@router.post("/projects", status_code=201)
def create_project(body: ProjectCreate, response: Response, ctx: Ctx = Depends(current)) -> dict:
    assert ctx.user
    project = service.create(ctx.db, ctx.user, body.slug, body.name, body.description)
    record(ctx.db, action="project.created", entity_type="project", entity_id=project.id, actor=ctx.user.id,
           project_id=project.id, request_id=ctx.request_id, ip=ctx.ip)
    ctx.db.commit()
    response.headers["Location"] = f"/api/v1/projects/{project.id}"
    response.headers["ETag"] = etag("v", project.lock_version)
    return service.to_dict(project)


@router.get("/projects/{project_id}")
def get_project(project_id: uuid.UUID, response: Response, ctx: Ctx = Depends(current)) -> dict:
    authorize(ctx.db, ctx.user, project_id, "project.view", "project")
    project = service.get(ctx.db, project_id)
    response.headers["ETag"] = etag("v", project.lock_version)
    return service.to_dict(project)


@router.get("/projects/{project_id}/site-layout")
def get_site_layout(project_id: uuid.UUID, ctx: Ctx = Depends(current)) -> dict:
    authorize(ctx.db, ctx.user, project_id, "project.view", "project")
    service.get(ctx.db, project_id)
    row = service.get_site_layout(ctx.db, project_id)
    return service.site_layout_to_dict(project_id, row)


@router.put("/projects/{project_id}/site-layout")
def save_site_layout(project_id: uuid.UUID, body: SiteLayoutSave, ctx: Ctx = Depends(current)) -> dict:
    assert ctx.user
    authorize(ctx.db, ctx.user, project_id, "template.edit", "project")
    service.get(ctx.db, project_id)
    row, hist = service.save_site_layout(ctx.db, project_id, ctx.user.id, body.config, body.note)
    record(
        ctx.db,
        action="site_layout.updated",
        entity_type="project",
        entity_id=project_id,
        actor=ctx.user.id,
        project_id=project_id,
        request_id=ctx.request_id,
        ip=ctx.ip,
    )
    ctx.db.commit()
    out = service.site_layout_to_dict(project_id, row)
    out["historyEntry"] = service.site_layout_history_to_dict(hist)
    return out


@router.get("/projects/{project_id}/site-layout/history")
def list_site_layout_history(project_id: uuid.UUID, limit: int = 40, ctx: Ctx = Depends(current)) -> dict:
    authorize(ctx.db, ctx.user, project_id, "project.view", "project")
    service.get(ctx.db, project_id)
    rows = service.list_site_layout_history(ctx.db, project_id, limit)
    return {"items": [service.site_layout_history_to_dict(r) for r in rows]}
