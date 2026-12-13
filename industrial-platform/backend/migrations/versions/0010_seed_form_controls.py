"""Seed standalone form controls: input, password, select, textarea, switch, submit.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-08
"""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0010"
down_revision: Union[str, None] = "0009"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

BUILTIN = Path(__file__).resolve().parents[2] / "app" / "modules" / "components" / "builtin"

SEEDS = [
    ("input@1.0.0.json", "01929f3a-1000-7000-8000-000000000008", "01929f3a-1001-7000-8000-000000000021"),
    ("password@1.0.0.json", "01929f3a-1000-7000-8000-000000000009", "01929f3a-1001-7000-8000-000000000022"),
    ("select@1.0.0.json", "01929f3a-1000-7000-8000-000000000010", "01929f3a-1001-7000-8000-000000000023"),
    ("textarea@1.0.0.json", "01929f3a-1000-7000-8000-000000000011", "01929f3a-1001-7000-8000-000000000024"),
    ("switch@1.0.0.json", "01929f3a-1000-7000-8000-000000000012", "01929f3a-1001-7000-8000-000000000025"),
    ("submit@1.0.0.json", "01929f3a-1000-7000-8000-000000000013", "01929f3a-1001-7000-8000-000000000026"),
]


def upgrade() -> None:
    bind = op.get_bind()
    now = datetime.now(UTC)
    definitions = sa.table(
        "component_definitions",
        sa.column("id", sa.Uuid),
        sa.column("project_id", sa.Uuid),
        sa.column("key", sa.Text),
        sa.column("category", sa.Text),
        sa.column("name", postgresql.JSONB),
        sa.column("status", sa.Text),
    )
    versions = sa.table(
        "component_versions",
        sa.column("id", sa.Uuid),
        sa.column("definition_id", sa.Uuid),
        sa.column("version", sa.Text),
        sa.column("major", sa.Integer),
        sa.column("minor", sa.Integer),
        sa.column("patch", sa.Integer),
        sa.column("status", sa.Text),
        sa.column("schema_version", sa.Integer),
        sa.column("renderer_id", sa.Text),
        sa.column("spec", postgresql.JSONB),
        sa.column("spec_hash", sa.LargeBinary),
        sa.column("lock_version", sa.Integer),
        sa.column("published_at", sa.DateTime(timezone=True)),
    )

    for filename, def_id_str, ver_id_str in SEEDS:
        def_id = uuid.UUID(def_id_str)
        ver_id = uuid.UUID(ver_id_str)
        exists = bind.execute(sa.text("SELECT 1 FROM component_definitions WHERE id = :id"), {"id": def_id}).first()
        if exists:
            continue
        spec = json.loads((BUILTIN / filename).read_text(encoding="utf-8"))
        major, minor, patch = (int(x) for x in spec["version"].split("."))
        canonical = json.dumps(spec, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()
        op.bulk_insert(definitions, [{
            "id": def_id,
            "project_id": None,
            "key": spec["key"],
            "category": spec["category"],
            "name": spec["name"],
            "status": "active",
        }])
        op.bulk_insert(versions, [{
            "id": ver_id,
            "definition_id": def_id,
            "version": spec["version"],
            "major": major,
            "minor": minor,
            "patch": patch,
            "status": "published",
            "schema_version": spec["schemaVersion"],
            "renderer_id": spec["rendererId"],
            "spec": spec,
            "spec_hash": hashlib.sha256(canonical).digest(),
            "lock_version": 1,
            "published_at": now,
        }])


def downgrade() -> None:
    for _, def_id_str, ver_id_str in reversed(SEEDS):
        op.execute(sa.text("DELETE FROM component_versions WHERE id = :id").bindparams(id=uuid.UUID(ver_id_str)))
        op.execute(sa.text("DELETE FROM component_definitions WHERE id = :id").bindparams(id=uuid.UUID(def_id_str)))
