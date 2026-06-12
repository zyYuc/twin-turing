#!/usr/bin/env python3
"""Run a sanitized Claude-CLI-shaped workflow through Headroom.

This script intentionally stores only aggregate metrics. It does not persist the
full request payloads or model responses.
"""

from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

HEADROOM_URL = "http://127.0.0.1:8787"
VLLM_METRICS_URL = os.environ.get("VLLM_METRICS_URL", "http://127.0.0.1:8000/metrics")
MODEL = "qwen-local"
ROUNDS = 12
OUT_DIR = Path("benchmarks/2026-06-13-headroom-continuous-workflow")

BASE_CONTEXT = "\n".join(
    [
        "Synthetic repository context for Twin Turing workflow benchmark.",
        "No private code, paths, hostnames, or credentials are included.",
        "The project contains README.md, docs/architecture.md, docs/configuration.md, docs/runbook.md, and benchmark artifacts.",
        "The service uses patched vLLM 0.22.x, Qwopus3.6 AWQ, Headroom, prefix caching, and a default thinking budget.",
        "Developer goal: improve documentation and validate a local Claude CLI style coding workflow.",
    ]
)

SYNTHETIC_FILE = "\n".join(
    f"def synthetic_function_{i}(value):\n    return value + {i}\n" for i in range(260)
)


def http_json(url: str, timeout: int = 10) -> Any:
    with urllib.request.urlopen(url, timeout=timeout) as resp:
        return json.loads(resp.read())


def post_headroom(payload: dict[str, Any], timeout: int = 240) -> tuple[int, dict[str, Any], float]:
    data = json.dumps(payload).encode()
    req = urllib.request.Request(
        HEADROOM_URL + "/v1/messages",
        data=data,
        headers={
            "Content-Type": "application/json",
            "x-api-key": "local-vllm",
            "anthropic-version": "2023-06-01",
        },
        method="POST",
    )
    start = time.perf_counter()
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        body = resp.read()
        elapsed = time.perf_counter() - start
        return resp.status, json.loads(body), elapsed


def vllm_metrics() -> dict[str, float | None]:
    try:
        text = urllib.request.urlopen(VLLM_METRICS_URL, timeout=5).read().decode()
    except Exception:
        text = ""

    def val(name: str) -> float | None:
        m = re.search(r"^" + re.escape(name) + r"\{[^\n]*\} ([0-9.eE+-]+)", text, re.M)
        return float(m.group(1)) if m else None

    return {
        "prefix_cache_queries_total": val("vllm:prefix_cache_queries_total"),
        "prefix_cache_hits_total": val("vllm:prefix_cache_hits_total"),
        "spec_draft_tokens_total": val("vllm:spec_decode_num_draft_tokens_total"),
        "spec_accepted_tokens_total": val("vllm:spec_decode_num_accepted_tokens_total"),
        "kv_cache_usage_perc": val("vllm:kv_cache_usage_perc"),
        "num_requests_running": val("vllm:num_requests_running"),
        "num_requests_waiting": val("vllm:num_requests_waiting"),
    }


def headroom_stats() -> dict[str, Any]:
    stats = http_json(HEADROOM_URL + "/stats")
    return {
        "api_requests": stats["summary"]["api_requests"],
        "requests_compressed": stats["summary"]["compression"]["requests_compressed"],
        "input_tokens_after_compression": stats["tokens"]["input"],
        "total_tokens_before_compression": stats["tokens"]["proxy_total_before_compression"],
        "tokens_saved": stats["tokens"]["saved"],
        "active_savings_percent": stats["tokens"]["active_savings_percent"],
        "failed_requests": stats["requests"]["failed"],
        "rate_limited_requests": stats["requests"]["rate_limited"],
        "cache_bust_count": stats["prefix_cache"]["compression_vs_cache"]["cache_bust_count"],
        "average_overhead_ms": stats["overhead"]["average_ms"],
        "max_overhead_ms": stats["overhead"]["max_ms"],
    }


def delta(after: dict[str, Any], before: dict[str, Any], key: str) -> float | None:
    a = after.get(key)
    b = before.get(key)
    if a is None or b is None:
        return None
    return a - b


def make_messages(round_index: int) -> list[dict[str, Any]]:
    messages: list[dict[str, Any]] = [
        {
            "role": "user",
            "content": (
                BASE_CONTEXT
                + "\n\nSynthetic file snapshot:\n```python\n"
                + SYNTHETIC_FILE
                + "\n```\n\nTask: prepare release documentation for the Twin Turing repo."
            ),
        }
    ]
    # Build a growing Claude CLI style tool history.
    for i in range(round_index):
        messages.append(
            {
                "role": "assistant",
                "content": [
                    {"type": "text", "text": f"I will inspect synthetic file section {i}."},
                    {
                        "type": "tool_use",
                        "id": f"toolu_synth_{i}",
                        "name": "read_file",
                        "input": {"path": f"docs/synthetic-{i}.md"},
                    },
                ],
            }
        )
        messages.append(
            {
                "role": "user",
                "content": [
                    {
                        "type": "tool_result",
                        "tool_use_id": f"toolu_synth_{i}",
                        "content": f"Synthetic result {i}: no private data; section has {80+i} lines.",
                    }
                ],
            }
        )
    messages.append(
        {
            "role": "user",
            "content": f"Round {round_index}: give exactly three concise release-improvement bullets. Keep it short.",
        }
    )
    return messages


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    before_h = headroom_stats()
    before_v = vllm_metrics()
    requests = []
    for i in range(ROUNDS):
        payload = {"model": MODEL, "max_tokens": 96, "messages": make_messages(i)}
        try:
            status, body, elapsed = post_headroom(payload)
            content = body.get("content", []) if isinstance(body, dict) else []
            requests.append(
                {
                    "round": i,
                    "status": status,
                    "elapsed_s": elapsed,
                    "response_type": body.get("type") if isinstance(body, dict) else None,
                    "stop_reason": body.get("stop_reason") if isinstance(body, dict) else None,
                    "content_block_types": [b.get("type") for b in content if isinstance(b, dict)],
                    "error": None,
                }
            )
        except Exception as exc:
            requests.append({"round": i, "error": repr(exc)})
        time.sleep(0.2)
    after_h = headroom_stats()
    after_v = vllm_metrics()

    h_delta = {k: delta(after_h, before_h, k) for k in before_h}
    v_delta = {k: delta(after_v, before_v, k) for k in before_v}
    q = v_delta.get("prefix_cache_queries_total")
    hits = v_delta.get("prefix_cache_hits_total")
    if q:
        v_delta["prefix_cache_hit_rate_percent_delta_window"] = round((hits or 0) / q * 100, 2)
    draft = v_delta.get("spec_draft_tokens_total")
    accepted = v_delta.get("spec_accepted_tokens_total")
    if draft:
        v_delta["spec_acceptance_rate_percent_delta_window"] = round((accepted or 0) / draft * 100, 2)

    result = {
        "schema_version": "twin-turing-headroom-continuous-workflow-v1",
        "captured_at_utc": datetime.now(timezone.utc).isoformat(),
        "rounds": ROUNDS,
        "model": MODEL,
        "source": "sanitized synthetic Claude-CLI-shaped requests through Headroom /v1/messages",
        "headroom_before": before_h,
        "headroom_after": after_h,
        "headroom_delta": h_delta,
        "vllm_before": before_v,
        "vllm_after": after_v,
        "vllm_delta": v_delta,
        "requests": requests,
        "notes": [
            "No full prompts or model responses are stored.",
            "Payloads were synthetic but included Claude-style tool_use/tool_result history.",
            "This tests the Headroom + vLLM path used by Claude CLI-like workflows.",
        ],
    }
    (OUT_DIR / "summary.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
