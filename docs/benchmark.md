# Technical Evidence and Benchmark Acceptance

This page is the release-facing evidence register for the Twin Turing stack. It separates results that are already measured from work that is still pending, and calls out measurements that are specific to the current lab environment.

All numbers below come from a dual RTX 2080 Ti 22GB host with no NVLink, patched vLLM 0.22.x, and Qwopus3.6 AWQ unless a row says otherwise.

## Evidence Status

| Status | Meaning | Release Use |
|---|---|---|
| Measured | Backed by local benchmark output or service logs from the stated environment. | Can be used in release notes when the environment is shown with the result. |
| Pending | Required before the claim is complete, but not yet backed by a clean artifact. | Do not publish as a validated result. |
| Environment-specific | True for the stated host/configuration, but not a portable model or framework claim. | Publish only with the exact hardware and serving configuration. |

## Environment

| Field | Value |
|---|---|
| Date | 2026-06-12 |
| GPU | 2 x RTX 2080 Ti 22GB |
| Interconnect | no NVLink / PHB |
| vLLM runtime version | 0.22.2.dev1+g976d8eafe |
| vLLM source HEAD | a82b4d697 |
| FlashInfer | 0.6.8.post1 |
| Model | Qwopus3.6-27B-v2-AWQ-4bit |

## Serving Configuration

| Field | Value |
|---|---|
| Quantization | AWQ Marlin |
| Tensor parallel | 2 |
| MTP | K=3 greedy |
| GDN prefill | FlashQLA legacy |
| Prefix caching | enabled |
| Chunked prefill | enabled |
| Optimization | O3 |
| max-num-batched-tokens | 8192 |
| max-num-seqs | 2 |
| chat-template-content-format | string |
| default_thinking_token_budget | 4096 |

## Measured Results

These rows are measured on the stated environment and should be presented as environment-bound acceptance evidence, not as generic vLLM performance claims.

| Scenario | Prompt Tokens | Output Tokens | TTFT | Prefill | Decode | Evidence Status | Notes |
|---|---:|---:|---:|---:|---:|---|---|
| Smoke | 128 | 32 | 0.16-0.17s | about 800 tok/s | about 70-78 tok/s | Measured, environment-specific | Warm local run. |
| Short chat | about 922 | 128 | about 0.8-0.9s | about 1060-1150 tok/s | about 66 tok/s | Measured, environment-specific | Common chat request shape. |
| Standard coding context | about 3627 | 128 | about 1.7-1.8s | about 2600 tok/s | about 67-68 tok/s | Measured, environment-specific | Typical coding-context request shape. |
| Mid context | about 14064 | 256 | about 6.7s | about 6400 tok/s | about 58-63 tok/s | Measured, environment-specific | Longer prompt shape. |

## Version Comparison

| Claim | Result | Evidence Status | Notes |
|---|---|---|---|
| Patched vLLM 0.22.x decode throughput is broadly in line with 0.21.x on this stack. | Decode is effectively flat within the observed 60-78 tok/s band. | Measured, environment-specific | Publish as a local regression check, not as a universal benchmark. |

### vLLM 0.21.0 vs patched 0.22.x

The A/B run used time-sliced exclusive access to the two GPUs and streaming TTFT measurement. Each scenario was run more than once and summarized from the local benchmark notes.

| Scenario | Prompt | Output | Version | TTFT (s) | Prefill (tok/s) | Decode (tok/s) | TPOT (ms) | E2E (s) |
|---|---:|---:|---|---:|---:|---:|---:|---:|
| smoke | 128 | 32 | 0.21.0 | 0.377 | 554.2 | 76.6 | 13.1 | 0.79 |
| smoke | 128 | 32 | 0.22.x patched | 0.161 | 807.4 | 74.3 | 13.5 | 0.59 |
| short | 922 | 128 | 0.21.0 | 0.883 | 1051.7 | 68.0 | 14.7 | 2.77 |
| short | 922 | 128 | 0.22.x patched | 0.877 | 1060.2 | 66.0 | 15.2 | 2.82 |
| standard | 3627 | 128 | 0.21.0 | 1.794 | 2609.5 | 67.4 | 14.9 | 3.70 |
| standard | 3627 | 128 | 0.22.x patched | 1.775 | 2636.2 | 68.0 | 14.7 | 3.66 |
| mid_ctx | 14064 | 256 | 0.21.0 | 6.779 | 6384.2 | 62.5 | 16.0 | 10.88 |
| mid_ctx | 14064 | 256 | 0.22.x patched | 6.719 | 6417.6 | 62.8 | 15.9 | 10.80 |

Relative change for patched 0.22.x vs 0.21.0:

| Metric | smoke | short | standard | mid_ctx | Reading |
|---|---:|---:|---:|---:|---|
| TTFT | -57.3% | -0.7% | -1.1% | -0.9% | flat or better |
| Prefill tok/s | +45.7% | +0.8% | +1.0% | +0.5% | flat or better |
| Decode tok/s | -3.0% | -2.9% | +0.9% | +0.5% | flat |
| TPOT | +3.1% | +3.4% | -1.3% | -0.6% | flat |
| E2E latency | -25.3% | +1.8% | -1.1% | -0.7% | flat or better |

GPU memory increased by about 820 MiB per card in the patched 0.22.x run:

| Version | GPU0 (MiB) | GPU1 (MiB) | Difference |
|---|---:|---:|---|
| 0.21.0 | 18844 | 18810 | baseline |
| 0.22.x patched | 19664 | 19632 | +820 MiB/card |

## Prefix Cache Evidence

Prefix cache measurements show the largest TTFT gain when the prompt prefix is reused. The improvement should be reported with cold and prefix-hit TTFT side by side.

| Scenario | Cold TTFT | Prefix-Hit TTFT | Improvement | Evidence Status |
|---|---:|---:|---:|---|
| Standard coding context | about 3.19s | about 1.08s | about 3.0x | Measured, environment-specific |
| Mid context | about 12.28s | about 1.20s | about 10.2x | Measured, environment-specific |

Per-run notes from the local benchmark:

| Scenario | Run | Prompt | Output | TTFT | Prefill | Decode | Cache State |
|---|---:|---:|---:|---:|---:|---:|---|
| standard | R1 | 3627 | 128 | 3.181s | 1140.2 tok/s | 69.7 tok/s | cold |
| standard | R2 | 3627 | 128 | 1.071s | 3386.0 tok/s | 68.0 tok/s | prefix-hit |
| standard | R3 | 3627 | 128 | 1.072s | 3382.5 tok/s | 66.4 tok/s | prefix-hit |
| mid_ctx | R1 | 14064 | 256 | 12.235s | 1149.5 tok/s | 63.2 tok/s | cold |
| mid_ctx | R2 | 14064 | 256 | 1.204s | 11685.8 tok/s | 62.4 tok/s | prefix-hit |

## Pending Acceptance Evidence

The following items are not yet release-grade evidence. They need clean raw artifacts before the release should describe them as validated.

| Item | Acceptance Target | Required Artifact |
|---|---|---|
| Rollback drill | Demonstrate a clean rollback path from the release service/configuration to the previous known-good posture. | Timestamped drill notes, commands, service status before/after, and redacted logs. |

## Additional Smoke Evidence

The release-prep run on 2026-06-13 added sanitized smoke artifacts under `benchmarks/2026-06-13-qwopus36-awq-missing-evidence/`.

| Scenario | Result | Tokens / Shape | Latency | Evidence Status | Notes |
|---|---|---:|---:|---|---|
| concurrency_2_smoke | passed | 2 concurrent requests, 27 prompt tokens each, 96 completion tokens each | about 1.89s wall time | Measured smoke, environment-specific | Confirms `max-num-seqs=2` can serve two small concurrent requests. |
| long_context_synthetic_50k_tokens | passed | 50,645 prompt tokens, 80 completion tokens | about 50.6s | Measured smoke, environment-specific | Synthetic long-context stability smoke, not a full 60K/64K benchmark. |

Boundary: both requests used short `max_tokens` and ended with `finish_reason=length` while still in reasoning. Treat these as service stability checks, not answer-quality checks.

## Release Evidence: Concurrency And 64K-Target Context

The stronger release evidence run is stored under `benchmarks/2026-06-13-qwopus36-awq-release-evidence/`.

| Scenario | Result | Tokens / Shape | Latency | Evidence Status | Notes |
|---|---|---:|---:|---|---|
| concurrency_2_standard_synthetic | passed | 2 concurrent requests, 3,949 prompt tokens each, 128 completion tokens each | about 6.6s wall time | Measured, environment-specific | Confirms the release `max-num-seqs=2` setting can handle two standard-context requests. |
| long_context_synthetic_64k_target | passed | 71,657 prompt tokens, 64 completion tokens | about 74.2s | Measured, environment-specific | Synthetic long-context capacity test; returned HTTP 200 without OOM or service failure. |

Boundary: the 64K-target prompt tokenized above 64K because tokenizer behavior depends on repeated text. The run validates capacity and stability under a 71K-token synthetic prompt. It does not measure answer quality because the short completion limit stopped generation during reasoning.

## Live Claude CLI + Headroom Evidence

Twin Turing's most important production evidence is the continuous Claude CLI
workflow through Headroom into local vLLM. See
`benchmarks/2026-06-13-headroom-claude-cli-live/summary.json` and
[docs/headroom-claude-cli.md](headroom-claude-cli.md).

| Metric | Value | Notes |
|---|---:|---|
| API requests | 311 | Live Claude CLI / Headroom session traffic. |
| Compressed requests | 208 | Requests where Headroom reduced prompt context. |
| Tokens before Headroom compression | 8,851,261 | Counterfactual prompt load before compression. |
| Tokens after Headroom compression | 6,375,818 | Tokens sent after optimization. |
| Tokens saved | 2,475,443 | Aggregate prompt tokens removed. |
| Active savings | 27.97% | Live snapshot. |
| Failed requests | 0 | Headroom snapshot. |
| Cache bust count | 0 | Headroom did not break cache alignment in this snapshot. |
| Average Headroom overhead | 217.89 ms | Small compared with long-context prefill cost. |
| vLLM prefix-cache hit-token rate | 81.5% | 2,256,800 hit tokens / 2,768,962 queried tokens. |

Recent live requests showed 45-48% per-request input-token reduction on roughly
68K-71K-token coding-agent prompts. This is the key raw-vs-optimized comparison:
without Headroom, the local vLLM server would receive the larger prompt; with
Headroom, it receives a smaller prompt and still gets high prefix-cache reuse.

### Real `claude -p --resume` Run

Sanitized artifact:
`benchmarks/2026-06-13-real-claude-cli-resume-workflow/summary.json`.

| Turn | Input Tokens | Output Tokens | TTFT | Duration | Result |
|---:|---:|---:|---:|---:|---|
| 0 | 58,438 | 357 | 13.31s | 33.50s | success |
| 1 | 69,814 | 308 | 11.61s | 27.70s | success |
| 2 | 81,780 | 359 | 11.88s | 31.54s | success |

Window-level evidence:

| Metric | Value |
|---|---:|
| Headroom API requests | 6 |
| Compressed requests | 6 |
| Tokens before compression | 121,998 |
| Tokens after compression | 108,057 |
| Tokens saved | 13,941 |
| Headroom failures | 0 |
| Cache bust count | 0 |
| vLLM prefix-cache hit-token rate | 65.51% |
| MTP acceptance rate | 70.4% |

## Raw Data Schema

Raw artifacts should be machine-readable first. Prefer JSON Lines for per-request records and a separate summary JSON for run-level metadata.

### Per-request JSONL

```json
{
  "schema_version": "twin-turing-benchmark-request-v1",
  "run_id": "2026-06-12-qwopus36-awq-smoke-001",
  "request_id": "req-0001",
  "timestamp_utc": "2026-06-12T00:00:00Z",
  "endpoint": "/v1/messages",
  "model": "qwen-local",
  "prompt_tokens": 128,
  "output_tokens": 32,
  "requested_max_tokens": 32,
  "cache_state": "cold",
  "concurrency": 1,
  "ttft_ms": 165.0,
  "prefill_tok_s": 800.0,
  "decode_tok_s": 74.0,
  "total_latency_ms": 590.0,
  "finish_reason": "stop",
  "error": null,
  "notes": "warm local run"
}
```

### Run summary JSON

```json
{
  "schema_version": "twin-turing-benchmark-run-v1",
  "run_id": "2026-06-12-qwopus36-awq-smoke-001",
  "date_utc": "2026-06-12",
  "operator": "redacted",
  "host": {
    "gpu": "2 x RTX 2080 Ti 22GB",
    "interconnect": "no NVLink / PHB",
    "driver": "redacted-or-versioned",
    "cuda": "redacted-or-versioned"
  },
  "software": {
    "vllm_runtime_version": "0.22.2.dev1+g976d8eafe",
    "vllm_source_head": "a82b4d697",
    "flashinfer": "0.6.8.post1"
  },
  "serving_config": {
    "model_root": "redacted-or-local-model-name",
    "quantization": "AWQ Marlin",
    "tensor_parallel": 2,
    "mtp": "K=3 greedy",
    "prefix_caching": true,
    "chunked_prefill": true,
    "max_num_batched_tokens": 8192,
    "max_num_seqs": 2
  },
  "workload": {
    "scenario": "smoke",
    "request_count": 1,
    "concurrency": 1,
    "prompt_tokens_target": 128,
    "output_tokens_target": 32,
    "cache_state": "cold"
  },
  "summary": {
    "ttft_ms_p50": 165.0,
    "ttft_ms_p95": 170.0,
    "decode_tok_s_mean": 74.0,
    "prefill_tok_s_mean": 800.0,
    "error_count": 0
  },
  "artifact_notes": "No private prompts, API keys, usernames, hostnames, or full service logs."
}
```

## Publication Rules

- Include the environment and serving configuration next to every number.
- Do not publish pending items as validated results.
- Do not claim hardware-general or upstream-vLLM-general performance from these measurements.
- Do not include private prompts, API keys, internal hostnames, usernames, full service logs, or absolute local model paths in release artifacts.
- Store sanitized raw artifacts under `benchmarks/` using the layout described in `benchmarks/README.md`.
