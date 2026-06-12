#!/usr/bin/env python3
"""Run a sanitized real Claude CLI workflow through Headroom.

Uses claude -p with read-only tools. Stores only aggregate metrics and per-turn
status/latency/output length, not model output or full prompts.
"""
from __future__ import annotations

import json, os, re, subprocess, time, urllib.request, uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

OUT_DIR=Path('benchmarks/2026-06-13-real-claude-cli-headroom')
HEADROOM_URL='http://127.0.0.1:8787'
VLLM_METRICS_URL=os.environ.get('VLLM_METRICS_URL','http://127.0.0.1:8000/metrics')
SESSION=str(uuid.uuid4())
PROMPTS=[
    'Read README.md and docs/architecture.md. Return five concise bullets about the Twin Turing architecture. Do not edit files.',
    'Read docs/configuration.md. Return the five parameters most likely to break performance if changed. Do not edit files.',
    'Read docs/benchmark.md and docs/headroom-claude-cli.md. Return a compact table of the strongest evidence. Do not edit files.',
    'Read docs/runbook.md. Return the first-boot checks that matter most. Do not edit files.',
    'Read docs/troubleshooting.md and docs/patch-notes.md. Return the top failure modes and matching fixes. Do not edit files.',
]

def http_json(url: str) -> Any:
    with urllib.request.urlopen(url, timeout=8) as r:
        return json.loads(r.read())

def headroom_stats() -> dict[str, Any]:
    s=http_json(HEADROOM_URL+'/stats')
    return {
        'api_requests':s['summary']['api_requests'],
        'requests_compressed':s['summary']['compression']['requests_compressed'],
        'input_tokens_after_compression':s['tokens']['input'],
        'total_tokens_before_compression':s['tokens']['proxy_total_before_compression'],
        'tokens_saved':s['tokens']['saved'],
        'active_savings_percent':s['tokens']['active_savings_percent'],
        'failed_requests':s['requests']['failed'],
        'rate_limited_requests':s['requests']['rate_limited'],
        'cache_bust_count':s['prefix_cache']['compression_vs_cache']['cache_bust_count'],
        'average_overhead_ms':s['overhead']['average_ms'],
        'max_overhead_ms':s['overhead']['max_ms'],
    }

def vllm_metrics() -> dict[str, float|None]:
    try:
        text=urllib.request.urlopen(VLLM_METRICS_URL, timeout=5).read().decode()
    except Exception:
        text=''
    def val(name):
        m=re.search(r'^'+re.escape(name)+r'\{[^\n]*\} ([0-9.eE+-]+)', text, re.M)
        return float(m.group(1)) if m else None
    return {
        'prefix_cache_queries_total':val('vllm:prefix_cache_queries_total'),
        'prefix_cache_hits_total':val('vllm:prefix_cache_hits_total'),
        'spec_draft_tokens_total':val('vllm:spec_decode_num_draft_tokens_total'),
        'spec_accepted_tokens_total':val('vllm:spec_decode_num_accepted_tokens_total'),
        'kv_cache_usage_perc':val('vllm:kv_cache_usage_perc'),
        'num_requests_running':val('vllm:num_requests_running'),
        'num_requests_waiting':val('vllm:num_requests_waiting'),
    }

def delta(after,before,k):
    return None if after.get(k) is None or before.get(k) is None else after[k]-before[k]

def run_turn(prompt: str, i: int) -> dict[str, Any]:
    env=os.environ.copy()
    env.update({
        'ANTHROPIC_BASE_URL':HEADROOM_URL,
        'ANTHROPIC_MODEL':'qwen-local',
        'ANTHROPIC_API_KEY':'local-vllm',
    })
    cmd=[
        'claude','-p',prompt,
        '--session-id',SESSION,
        '--model','qwen-local',
        '--output-format','json',
        '--allowedTools','Read,Grep,Glob,LS',
        '--permission-mode','dontAsk',
    ]
    t=time.perf_counter()
    p=subprocess.run(cmd, cwd='.', env=env, text=True, capture_output=True, timeout=300)
    elapsed=time.perf_counter()-t
    parsed=None
    if p.stdout.strip():
        try: parsed=json.loads(p.stdout)
        except Exception: parsed=None
    return {
        'turn':i,
        'returncode':p.returncode,
        'elapsed_s':elapsed,
        'stdout_chars':len(p.stdout),
        'stderr_chars':len(p.stderr),
        'json_keys':sorted(parsed.keys()) if isinstance(parsed, dict) else None,
        'result_chars':len(parsed.get('result','')) if isinstance(parsed, dict) and isinstance(parsed.get('result'), str) else None,
        'error':None if p.returncode==0 else (p.stderr[-500:] or p.stdout[-500:]),
    }

def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    before_h=headroom_stats(); before_v=vllm_metrics()
    turns=[]
    for i,prompt in enumerate(PROMPTS):
        turns.append(run_turn(prompt, i))
        time.sleep(0.5)
    after_h=headroom_stats(); after_v=vllm_metrics()
    hd={k:delta(after_h,before_h,k) for k in before_h}
    vd={k:delta(after_v,before_v,k) for k in before_v}
    if vd.get('prefix_cache_queries_total'):
        vd['prefix_cache_hit_rate_percent_delta_window']=round((vd.get('prefix_cache_hits_total') or 0)/vd['prefix_cache_queries_total']*100,2)
    if vd.get('spec_draft_tokens_total'):
        vd['spec_acceptance_rate_percent_delta_window']=round((vd.get('spec_accepted_tokens_total') or 0)/vd['spec_draft_tokens_total']*100,2)
    result={
        'schema_version':'twin-turing-real-claude-cli-headroom-v1',
        'captured_at_utc':datetime.now(timezone.utc).isoformat(),
        'session_id_redacted':'generated-uuid-not-published',
        'turns':len(PROMPTS),
        'source':'real claude -p CLI through Headroom with read-only tools; prompts and outputs are not stored',
        'headroom_before':before_h,'headroom_after':after_h,'headroom_delta':hd,
        'vllm_before':before_v,'vllm_after':after_v,'vllm_delta':vd,
        'turn_results':turns,
        'notes':['Read-only tools only: Read/Grep/Glob/LS.', 'No prompt bodies or model outputs are stored.', 'This is closer to real Claude CLI than direct curl to Headroom.']
    }
    (OUT_DIR/'summary.json').write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n')
    (OUT_DIR/'README.md').write_text('# Real Claude CLI + Headroom Workflow Evidence\n\nThis sanitized run used `claude -p` with read-only tools through Headroom to local vLLM. Full prompts and model outputs are not stored. See `summary.json`.\n')
    print(json.dumps(result, ensure_ascii=False, indent=2))
if __name__=='__main__': main()
