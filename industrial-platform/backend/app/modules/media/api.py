import uuid

from fastapi import APIRouter, Depends, Response
from pydantic import BaseModel, Field

from app.core.auth import Ctx, current, optional
from app.modules.audit.service import record
from app.modules.iam.service import authorize
from app.modules.media import service
from app.modules.projects import service as projects_service
from app.modules.runtime import service as runtime_service

router = APIRouter(tags=["media"])


class MediaUploadBody(BaseModel):
    model_config = {"extra": "forbid"}
    filename: str = Field(min_length=1, max_length=240)
    contentType: str | None = Field(default=None, max_length=120)
    dataBase64: str = Field(min_length=1)


@router.get("/projects/{project_id}/media")
def list_media(
    project_id: uuid.UUID,
    kind: str | None = None,
    q: str | None = None,
    limit: int = 100,
    ctx: Ctx = Depends(current),
) -> dict:
    authorize(ctx.db, ctx.user, project_id, "project.view", "project")
    projects_service.get(ctx.db, project_id)
    items = service.list_for_project(ctx.db, project_id, kind=kind, q=q, limit=limit)
    return {"items": [service.to_dict(a) for a in items]}


@router.post("/projects/{project_id}/media", status_code=201)
def upload_media(
    project_id: uuid.UUID,
    body: MediaUploadBody,
    response: Response,
    ctx: Ctx = Depends(current),
) -> dict:
    assert ctx.user
    authorize(ctx.db, ctx.user, project_id, "page.edit", "project")
    projects_service.get(ctx.db, project_id)
    asset, created = service.create_from_base64(
        ctx.db,
        project_id,
        ctx.user.id,
        filename=body.filename,
        data_base64=body.dataBase64,
        content_type=body.contentType,
    )
    if created:
        record(
            ctx.db,
            action="media.uploaded",
            entity_type="media_asset",
            entity_id=asset.id,
            actor=ctx.user.id,
            project_id=project_id,
            request_id=ctx.request_id,
            ip=ctx.ip,
        )
    ctx.db.commit()
    if not created:
        response.status_code = 200
    response.headers["Location"] = f"/api/v1/media/{asset.id}/content"
    out = service.to_dict(asset)
    out["deduplicated"] = not created
    return out


@router.get("/media/{asset_id}/content")
def get_media_content(asset_id: uuid.UUID, ctx: Ctx = Depends(optional)) -> Response:
    asset = service.get(ctx.db, asset_id)
    project = projects_service.get(ctx.db, asset.project_id)
    runtime_service.check_access(ctx.db, ctx.user, project)
    etag_val = f'"{asset.sha256.hex()}"'
    return Response(
        content=asset.content,
        media_type=asset.content_type,
        headers={
            "ETag": etag_val,
            "Cache-Control": "private, max-age=86400",
            "Content-Disposition": f'inline; filename="{asset.filename or "asset"}"',
        },
    )


@router.delete("/media/{asset_id}", status_code=204)
def delete_media(asset_id: uuid.UUID, ctx: Ctx = Depends(current)) -> Response:
    assert ctx.user
    asset = service.get(ctx.db, asset_id)
    authorize(ctx.db, ctx.user, asset.project_id, "page.edit", "project")
    project_id = asset.project_id
    service.delete(ctx.db, asset)
    record(
        ctx.db,
        action="media.deleted",
        entity_type="media_asset",
        entity_id=asset_id,
        actor=ctx.user.id,
        project_id=project_id,
        request_id=ctx.request_id,
        ip=ctx.ip,
    )
    ctx.db.commit()
    return Response(status_code=204)
