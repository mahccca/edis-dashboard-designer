import base64
import hashlib
import os
import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.core.errors import ApiError, not_found
from app.modules.media.models import MediaAsset

MAX_MEDIA_BYTES = 15 * 1024 * 1024  # 15 MB

EXT_KIND_MAP: dict[str, tuple[str, str]] = {
    ".png": ("image", "image/png"),
    ".jpg": ("image", "image/jpeg"),
    ".jpeg": ("image", "image/jpeg"),
    ".webp": ("image", "image/webp"),
    ".gif": ("image", "image/gif"),
    ".svg": ("svg", "image/svg+xml"),
    ".ico": ("image", "image/x-icon"),
    ".dxf": ("cad", "application/dxf"),
    ".glb": ("model3d", "model/gltf-binary"),
    ".gltf": ("model3d", "model/gltf+json"),
    ".pdf": ("document", "application/pdf"),
}


def infer_kind_and_type(filename: str, content_type: str | None) -> tuple[str, str]:
    ext = os.path.splitext(filename.strip().lower())[1]
    if ext in EXT_KIND_MAP:
        kind, default_ct = EXT_KIND_MAP[ext]
        ct = (content_type or "").split(";")[0].strip().lower() or default_ct
        return kind, ct
    ct = (content_type or "").split(";")[0].strip().lower()
    if ct == "image/svg+xml":
        return "svg", ct
    if ct.startswith("image/"):
        return "image", ct
    if ct in ("model/gltf-binary", "model/gltf+json"):
        return "model3d", ct
    if ct == "application/pdf":
        return "document", ct
    raise ApiError(
        422,
        "unsupported_media_type",
        "فرمت فایل پشتیبانی نمی‌شود (مجاز: PNG, JPG, WEBP, GIF, SVG, DXF, GLB, GLTF, PDF)",
    )


def to_dict(asset: MediaAsset) -> dict[str, Any]:
    return {
        "id": str(asset.id),
        "projectId": str(asset.project_id),
        "kind": asset.kind,
        "contentType": asset.content_type,
        "filename": asset.filename or "file",
        "byteSize": asset.byte_size,
        "url": f"/api/v1/media/{asset.id}/content",
        "createdAt": asset.created_at.isoformat(),
        "updatedAt": asset.updated_at.isoformat() if asset.updated_at else asset.created_at.isoformat(),
    }


def list_for_project(
    db: Session,
    project_id: uuid.UUID,
    *,
    kind: str | None = None,
    q: str | None = None,
    limit: int = 100,
) -> list[MediaAsset]:
    stmt = (
        select(MediaAsset)
        .where(MediaAsset.project_id == project_id)
        .order_by(desc(MediaAsset.created_at))
    )
    if kind and kind != "all":
        stmt = stmt.where(MediaAsset.kind == kind)
    if q:
        safe_q = q.replace("%", "").replace("_", "").strip()
        if safe_q:
            stmt = stmt.where(MediaAsset.filename.ilike(f"%{safe_q}%"))
    return list(db.scalars(stmt.limit(min(max(limit, 1), 200))))


def get(db: Session, asset_id: uuid.UUID) -> MediaAsset:
    asset = db.get(MediaAsset, asset_id)
    if asset is None:
        raise not_found("media_asset")
    return asset


def create_from_base64(
    db: Session,
    project_id: uuid.UUID,
    user_id: uuid.UUID,
    *,
    filename: str,
    data_base64: str,
    content_type: str | None = None,
) -> tuple[MediaAsset, bool]:
    clean_name = os.path.basename(filename.strip()) or "upload.bin"
    raw_b64 = data_base64.strip()
    if "," in raw_b64 and raw_b64.startswith("data:"):
        header, raw_b64 = raw_b64.split(",", 1)
        if not content_type and ";" in header:
            content_type = header[5:].split(";", 1)[0]
    try:
        raw = base64.b64decode(raw_b64, validate=True)
    except Exception:
        raise ApiError(422, "invalid_base64", "داده فایل نامعتبر است") from None

    if len(raw) == 0:
        raise ApiError(422, "empty_file", "فایل انتخاب‌شده خالی است")
    if len(raw) > MAX_MEDIA_BYTES:
        raise ApiError(413, "file_too_large", "حداکثر حجم مجاز هر فایل ۱۵ مگابایت است")

    kind, resolved_ct = infer_kind_and_type(clean_name, content_type)
    digest = hashlib.sha256(raw).digest()

    existing = db.scalar(
        select(MediaAsset).where(MediaAsset.project_id == project_id, MediaAsset.sha256 == digest)
    )
    if existing is not None:
        return existing, False

    asset = MediaAsset(
        project_id=project_id,
        kind=kind,
        content_type=resolved_ct,
        filename=clean_name[:240],
        sha256=digest,
        byte_size=len(raw),
        content=raw,
        created_by=user_id,
        updated_at=datetime.now(UTC),
    )
    db.add(asset)
    db.flush()
    return asset, True


def delete(db: Session, asset: MediaAsset) -> None:
    db.delete(asset)
    db.flush()
