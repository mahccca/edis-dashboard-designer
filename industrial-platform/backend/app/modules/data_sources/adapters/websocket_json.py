"""Generic WebSocket JSON data-source adapter with persistent background listener.

Config shape:
    {
      "wsUrl": "ws://10.8.0.2:4000/ws",
      "timeoutMs": 5000,
      "headers": {"Authorization": "Bearer ..."},         # optional
      "authMessage": {"type": "auth", "token": "..."},    # optional JSON sent right after connect
      "subscribeMessage": {                               # optional JSON sent on connect to start stream
        "type": "subscribe",
        "subscriptionId": "sub-1",
        "signals": ["site/power"],
        "immediate": true
      },
      "queries": [
        {
          "key": "telemetry/live",
          "name": "داده زنده تله‌متری",
          "resultMode": "json",          # "json" | "scalar" | "options"
          "jsonPath": "$",               # "$" for whole message, or dotted path like "data.power"
          "matchField": "",              # optional: only capture messages where msg[matchField] == matchValue
          "matchValue": "",
          "unit": ""
        }
      ]
    }
"""

from __future__ import annotations

import hashlib
import json
import re
import threading
import time
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

from websockets.sync.client import connect as ws_connect

from app.modules.data_sources.adapters.base import JsonValue, Reading
from app.modules.data_sources.adapters.http_json import (
    RESULT_MODES,
    SIGNAL,
    UNITS,
    _extract,
    _is_whole_path,
    extract_options_from_value,
)

MAX_QUERIES = 32
MAX_BODY_BYTES = 1_000_000
IDLE_DISCONNECT_SEC = 180.0
ALLOWED_SCHEMES = {"ws", "wss"}
WS_KEY_RE = re.compile(r"^[a-zA-Z0-9._:/-]{1,120}$")


def _config_fingerprint(config: dict[str, Any]) -> str:
    payload = {
        "wsUrl": config.get("wsUrl", ""),
        "headers": config.get("headers") or {},
        "authMessage": config.get("authMessage"),
        "subscribeMessage": config.get("subscribeMessage"),
    }
    raw = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def _matches_query(msg: Any, query: dict[str, Any]) -> bool:
    match_field = str(query.get("matchField") or "").strip()
    if not match_field:
        return True
    match_value = str(query.get("matchValue") or "").strip()
    try:
        actual = _extract(msg, match_field)
    except KeyError:
        return False
    if not match_value:
        return actual is not None
    return str(actual) == match_value


def _parse_json_frame(raw: str | bytes) -> Any:
    if isinstance(raw, bytes):
        text = raw.decode("utf-8", errors="replace")
    else:
        text = raw
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return {"raw": text}


def _send_initial_messages(ws: Any, config: dict[str, Any]) -> None:
    for field in ("authMessage", "subscribeMessage"):
        payload = config.get(field)
        if payload is None or payload == "":
            continue
        if isinstance(payload, str):
            ws.send(payload)
        else:
            ws.send(json.dumps(payload, ensure_ascii=False))


class _WsConnectionWorker:
    """Maintains a single persistent WebSocket connection and buffers latest JSON messages."""

    def __init__(self, key: str, config: dict[str, Any]) -> None:
        self.key = key
        self.config = config
        self._lock = threading.Lock()
        self._first_msg = threading.Event()
        self._stop = threading.Event()
        self._last_access = time.monotonic()
        self.latest_any: tuple[Any, datetime] | None = None
        self.recent_messages: list[tuple[Any, datetime]] = []
        self.last_error: str | None = None
        self._thread = threading.Thread(target=self._run, name=f"ws-ds-{key[:8]}", daemon=True)
        self._thread.start()

    def touch(self) -> None:
        with self._lock:
            self._last_access = time.monotonic()

    def is_alive(self) -> bool:
        return self._thread.is_alive() and not self._stop.is_set()

    def stop(self) -> None:
        self._stop.set()

    def wait_first(self, timeout_s: float) -> None:
        self._first_msg.wait(timeout=timeout_s)

    def record_message(self, data: Any, ts: datetime | None = None) -> None:
        now = ts or datetime.now(timezone.utc)
        with self._lock:
            self.latest_any = (data, now)
            self.recent_messages.append((data, now))
            if len(self.recent_messages) > 64:
                self.recent_messages = self.recent_messages[-64:]
            self.last_error = None
        self._first_msg.set()

    def latest_for_query(self, query: dict[str, Any]) -> tuple[Any, datetime] | None:
        self.touch()
        with self._lock:
            for msg, ts in reversed(self.recent_messages):
                if _matches_query(msg, query):
                    return msg, ts
            return None

    def _run(self) -> None:
        backoff = 1.0
        ws_url = str(self.config.get("wsUrl") or "").strip()
        headers = self.config.get("headers") if isinstance(self.config.get("headers"), dict) else {}
        timeout_s = max(1.0, min(15.0, float(self.config.get("timeoutMs", 5000)) / 1000.0))

        while not self._stop.is_set():
            with self._lock:
                idle = time.monotonic() - self._last_access
            if idle > IDLE_DISCONNECT_SEC:
                self._stop.set()
                break
            try:
                with ws_connect(
                    ws_url,
                    additional_headers=headers or None,
                    open_timeout=timeout_s,
                    close_timeout=2.0,
                    max_size=MAX_BODY_BYTES,
                ) as ws:
                    backoff = 1.0
                    _send_initial_messages(ws, self.config)
                    while not self._stop.is_set():
                        with self._lock:
                            if time.monotonic() - self._last_access > IDLE_DISCONNECT_SEC:
                                self._stop.set()
                                break
                        try:
                            frame = ws.recv(timeout=1.5)
                        except TimeoutError:
                            continue
                        self.record_message(_parse_json_frame(frame))
            except Exception as exc:
                with self._lock:
                    self.last_error = str(exc)
                if self._stop.wait(timeout=backoff):
                    break
                backoff = min(backoff * 2.0, 10.0)


class _WsHub:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._workers: dict[str, _WsConnectionWorker] = {}

    def ensure(self, config: dict[str, Any]) -> _WsConnectionWorker:
        fp = _config_fingerprint(config)
        with self._lock:
            worker = self._workers.get(fp)
            if worker is None or not worker.is_alive():
                worker = _WsConnectionWorker(fp, config)
                self._workers[fp] = worker
            else:
                worker.touch()
            return worker

    def record_sample(self, config: dict[str, Any], body: Any) -> None:
        fp = _config_fingerprint(config)
        with self._lock:
            worker = self._workers.get(fp)
        if worker is not None and worker.is_alive():
            worker.record_message(body)


_HUB = _WsHub()


def _extract_query_value(body: Any, query: dict[str, Any]) -> JsonValue:
    mode = query.get("resultMode", "json")
    jp = str(query.get("jsonPath") or ("$" if mode in ("json", "options") else "")).strip()
    if mode == "options":
        target = body if _is_whole_path(jp) else _extract(body, jp)
        return extract_options_from_value(target, str(query.get("itemsPath") or "") or None)
    if mode == "json":
        return body if _is_whole_path(jp) else _extract(body, jp)
    val = body if _is_whole_path(jp) else _extract(body, jp)
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, float)):
        return float(val)
    if isinstance(val, str):
        try:
            return float(val)
        except ValueError:
            return val
    return val


class WebSocketJsonAdapter:
    kind = "websocket_json"
    is_test_data = False
    data_origin = "live"

    def validate_config(self, config: dict[str, Any]) -> list[dict[str, str]]:
        errors: list[dict[str, str]] = []
        ws_url = config.get("wsUrl")
        if not isinstance(ws_url, str) or not ws_url.strip():
            errors.append({"pointer": "/config/wsUrl", "code": "required", "message": "ws:// or wss:// URL required"})
        else:
            parsed = urlparse(ws_url.strip())
            if parsed.scheme.lower() not in ALLOWED_SCHEMES or not parsed.netloc:
                errors.append({"pointer": "/config/wsUrl", "code": "format", "message": "must start with ws:// or wss://"})

        timeout = config.get("timeoutMs", 5000)
        if not isinstance(timeout, int) or isinstance(timeout, bool) or not 500 <= timeout <= 30_000:
            errors.append({"pointer": "/config/timeoutMs", "code": "range", "message": "integer 500..30000"})

        headers = config.get("headers")
        if headers is not None:
            if not isinstance(headers, dict) or not all(isinstance(k, str) and isinstance(v, str) for k, v in headers.items()):
                errors.append({"pointer": "/config/headers", "code": "type", "message": "string-to-string object expected"})

        for msg_field in ("authMessage", "subscribeMessage"):
            val = config.get(msg_field)
            if val is not None and not isinstance(val, (dict, list, str)):
                errors.append({"pointer": f"/config/{msg_field}", "code": "type", "message": "JSON object, array, or string expected"})

        queries = config.get("queries")
        if not isinstance(queries, list) or not 1 <= len(queries) <= MAX_QUERIES:
            errors.append({"pointer": "/config/queries", "code": "range", "message": f"1..{MAX_QUERIES} queries required"})
            return errors

        seen: set[str] = set()
        allowed = {"key", "name", "resultMode", "jsonPath", "itemsPath", "matchField", "matchValue", "unit"}
        for i, q in enumerate(queries):
            p = f"/config/queries/{i}"
            if not isinstance(q, dict) or set(q) - allowed:
                errors.append({"pointer": p, "code": "shape", "message": "invalid WebSocket query fields"})
                continue
            key = q.get("key")
            if not isinstance(key, str) or not (SIGNAL.match(key) or WS_KEY_RE.match(key)) or key in seen:
                errors.append({"pointer": f"{p}/key", "code": "pattern", "message": "invalid or duplicate query key"})
            seen.add(key if isinstance(key, str) else "")
            if not isinstance(q.get("name"), str) or not 1 <= len(q["name"]) <= 120:
                errors.append({"pointer": f"{p}/name", "code": "required", "message": "1..120 characters"})
            mode = q.get("resultMode", "json")
            if mode not in RESULT_MODES:
                errors.append({"pointer": f"{p}/resultMode", "code": "enum", "message": "scalar, json, or options"})
            jp = q.get("jsonPath", "$" if mode in ("json", "options") else None)
            if mode == "scalar" and (not isinstance(jp, str) or not jp.strip() or _is_whole_path(jp)):
                errors.append({"pointer": f"{p}/jsonPath", "code": "required", "message": "dotted path required for scalar mode"})
            if q.get("unit", "") not in UNITS:
                errors.append({"pointer": f"{p}/unit", "code": "unknown_unit", "message": f"unknown unit {q.get('unit')!r}"})
            for mf in ("matchField", "matchValue", "itemsPath"):
                if q.get(mf) is not None and not isinstance(q.get(mf), str):
                    errors.append({"pointer": f"{p}/{mf}", "code": "type", "message": "string expected"})

        return errors

    def test(self, config: dict[str, Any]) -> dict[str, Any]:
        ws_url = str(config.get("wsUrl") or "").strip()
        headers = config.get("headers") if isinstance(config.get("headers"), dict) else {}
        timeout_s = max(1.0, min(15.0, float(config.get("timeoutMs", 5000)) / 1000.0))
        started = time.perf_counter()
        try:
            with ws_connect(
                ws_url,
                additional_headers=headers or None,
                open_timeout=timeout_s,
                close_timeout=2.0,
                max_size=MAX_BODY_BYTES,
            ) as ws:
                _send_initial_messages(ws, config)
                latency_ms = int((time.perf_counter() - started) * 1000)
                return {
                    "ok": True,
                    "message": "WebSocket handshake succeeded",
                    "latencyMs": latency_ms,
                }
        except Exception as exc:
            latency_ms = int((time.perf_counter() - started) * 1000)
            return {
                "ok": False,
                "message": f"WebSocket connection failed: {exc}",
                "latencyMs": latency_ms,
            }

    def execute_query(self, config: dict[str, Any], query_key: str, *, use_cache: bool = False) -> dict[str, Any]:
        queries = {q["key"]: q for q in config.get("queries", []) if isinstance(q, dict) and "key" in q}
        query = queries.get(query_key)
        if query is None:
            return {
                "ok": False,
                "statusCode": None,
                "headers": {},
                "body": None,
                "latencyMs": 0,
                "byteSize": 0,
                "message": f"Unknown query {query_key!r}",
                "queryKey": query_key,
            }

        if use_cache:
            worker = _HUB.ensure(config)
            cached = worker.latest_for_query(query)
            if cached is not None:
                body = cached[0]
                raw_bytes = len(json.dumps(body, ensure_ascii=False).encode("utf-8"))
                return {
                    "ok": True,
                    "statusCode": 101,
                    "headers": {},
                    "body": body,
                    "latencyMs": 0,
                    "byteSize": raw_bytes,
                    "message": "Received from active WebSocket stream",
                    "queryKey": query_key,
                }

        ws_url = str(config.get("wsUrl") or "").strip()
        headers = config.get("headers") if isinstance(config.get("headers"), dict) else {}
        timeout_s = max(1.0, min(15.0, float(config.get("timeoutMs", 5000)) / 1000.0))
        started = time.perf_counter()
        try:
            with ws_connect(
                ws_url,
                additional_headers=headers or None,
                open_timeout=timeout_s,
                close_timeout=2.0,
                max_size=MAX_BODY_BYTES,
            ) as ws:
                _send_initial_messages(ws, config)
                deadline = time.perf_counter() + timeout_s
                matched_body: Any = None
                last_body: Any = None
                while time.perf_counter() < deadline:
                    remaining = max(0.1, deadline - time.perf_counter())
                    try:
                        frame = ws.recv(timeout=remaining)
                    except TimeoutError:
                        break
                    parsed = _parse_json_frame(frame)
                    last_body = parsed
                    if _matches_query(parsed, query):
                        matched_body = parsed
                        break
                latency_ms = int((time.perf_counter() - started) * 1000)
                chosen = matched_body if matched_body is not None else last_body
                if chosen is None:
                    return {
                        "ok": False,
                        "statusCode": 101,
                        "headers": {},
                        "body": None,
                        "latencyMs": latency_ms,
                        "byteSize": 0,
                        "message": "Connected to WebSocket, but no message arrived before timeout",
                        "queryKey": query_key,
                    }
                _HUB.record_sample(config, chosen)
                byte_size = len(json.dumps(chosen, ensure_ascii=False).encode("utf-8"))
                return {
                    "ok": True,
                    "statusCode": 101,
                    "headers": {},
                    "body": chosen,
                    "latencyMs": latency_ms,
                    "byteSize": byte_size,
                    "message": "WebSocket message received",
                    "queryKey": query_key,
                }
        except Exception as exc:
            latency_ms = int((time.perf_counter() - started) * 1000)
            return {
                "ok": False,
                "statusCode": None,
                "headers": {},
                "body": None,
                "latencyMs": latency_ms,
                "byteSize": 0,
                "message": f"WebSocket error: {exc}",
                "queryKey": query_key,
            }

    def search_signals(self, config: dict[str, Any], q: str | None, limit: int) -> list[dict[str, Any]]:
        worker = _HUB.ensure(config)
        worker.wait_first(timeout_s=min(2.0, float(config.get("timeoutMs", 5000)) / 1000.0))
        needle = (q or "").lower()
        out: list[dict[str, Any]] = []
        for query in config.get("queries", []):
            key = query["key"]
            name = query.get("name", key)
            if needle and needle not in key.lower() and needle not in name.lower():
                continue
            item = worker.latest_for_query(query)
            last_val: Any = None
            if item is not None:
                try:
                    last_val = _extract_query_value(item[0], query)
                except KeyError:
                    last_val = None
            out.append({
                "path": key,
                "name": name,
                "unit": query.get("unit", ""),
                "resultMode": query.get("resultMode", "json"),
                "itemsPath": query.get("itemsPath", ""),
                "lastValue": last_val,
            })
            if len(out) >= limit:
                break
        return out

    def read_latest(
        self,
        config: dict[str, Any],
        signals: list[str],
        now: datetime | None = None,
    ) -> dict[str, Reading | None]:
        worker = _HUB.ensure(config)
        if worker.latest_any is None:
            worker.wait_first(timeout_s=min(2.5, float(config.get("timeoutMs", 5000)) / 1000.0))

        queries = {q["key"]: q for q in config.get("queries", []) if isinstance(q, dict) and "key" in q}
        out: dict[str, Reading | None] = {}
        for sig in signals:
            query = queries.get(sig)
            if query is None:
                out[sig] = None
                continue
            item = worker.latest_for_query(query)
            if item is None:
                out[sig] = None
                continue
            try:
                val = _extract_query_value(item[0], query)
            except KeyError:
                out[sig] = None
                continue
            out[sig] = Reading(value=val, unit=query.get("unit", ""), ts=item[1])
        return out
