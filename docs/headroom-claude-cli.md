# Claude CLI + Headroom Evidence

This page documents the real workflow that makes Twin Turing more than a raw
vLLM benchmark: Claude CLI sends long coding-agent sessions through Headroom,
then vLLM serves the optimized requests with prefix caching enabled.

The important result is the combination:

1. Headroom reduces the number of prompt tokens that reach vLLM.
2. Headroom keeps the prompt prefix stable enough that vLLM prefix caching keeps
   hitting.
3. vLLM avoids recomputing most repeated long-context prefill.

The README cache-loop diagram is generated from
[assets/diagrams/headroom-prefix-cache-loop.html](../assets/diagrams/headroom-prefix-cache-loop.html):

![Headroom and vLLM cache loop](../assets/diagrams/headroom-prefix-cache-loop.png)

## Live Session Snapshot

Sanitized live evidence is stored in
`benchmarks/2026-06-13-headroom-claude-cli-live/summary.json`.

Qualitative workflow evidence is included as a short screen recording:

[assets/evidence/claude-cli-headroom-vllm-demo-2026-06-13.mov](../assets/evidence/claude-cli-headroom-vllm-demo-2026-06-13.mov)

![Claude CLI running through Twin Turing](../assets/evidence/claude-cli-headroom-vllm-demo-2026-06-13.mov.png)

The video shows Claude CLI continuing a real local coding workflow through the
configured stack. It is evidence of usability and responsiveness, while the
tables below remain the source of measured token, latency, compression,
prefix-cache, and MTP claims.

| Metric | Value | Meaning |
|---|---:|---|
| Headroom version | 0.24.1 | Proxy used between Claude CLI and local vLLM. |
| API requests | 311 | Live coding-agent session traffic. |
| Compressed requests | 208 | Requests where Headroom found compressible context. |
| Input tokens before compression | 8,851,261 | Counterfactual prompt load before Headroom compression. |
| Input tokens after compression | 6,375,818 | Prompt tokens sent after Headroom optimization. |
| Tokens saved | 2,475,443 | Tokens not sent to the local model server. |
| Active savings | 27.97% | Roughly 28% less prompt load. |
| Best compression | 97.9% | Best single compression case: 8,573 -> 176 tokens. |
| Failed requests | 0 | No failed Headroom requests in this snapshot. |
| Rate-limited requests | 0 | No rate-limited requests in this snapshot. |
| Cache bust count | 0 | Headroom did not break provider/cache alignment in this run. |
| Average Headroom overhead | 217.89 ms | Small compared with long-context local prefill savings. |
| Max Headroom overhead | 8,526.65 ms | Worst compression path observed. |
| vLLM prefix-cache query tokens | 2,768,962 | Tokens queried against vLLM prefix cache. |
| vLLM prefix-cache hit tokens | 2,256,800 | Tokens served from prefix-cache hits. |
| vLLM prefix-cache hit rate | 81.5% | Most repeated prefix tokens avoided recomputation. |

## Why This Is Faster Than Raw Long Context

The local model is not only generating faster. It is doing less repeated work.

| Path | Prompt Tokens Sent To vLLM | Prefix Stability | vLLM Prefix Cache | Expected Effect |
|---|---:|---|---|---|
| Raw direct client -> vLLM, cold prompt | full request | depends on client | miss | Highest prefill cost. |
| Raw direct client -> vLLM, repeated identical prompt | full request | high only if prompt is identical | hit | Faster TTFT on exact repeats, but no token reduction. |
| Claude CLI -> Headroom -> vLLM | about 28% fewer prompt tokens in the live snapshot | intentionally stabilized | 81.5% hit-token rate in the live snapshot | Less prompt to process, then most repeated prefix tokens hit cache. |

Headroom is valuable because Claude CLI sessions are not just one prompt. They
are long, repeated, tool-heavy conversations. The stack wins when it turns a
large changing conversation into a smaller request with a stable reusable
prefix.

## Cold vs Prefix-Hit vLLM Evidence

These measurements show why prefix-cache hit rate matters. They are vLLM-side
measurements from the same SM75/Qwopus stack.

| Scenario | Prompt Tokens | Cold TTFT | Prefix-Hit TTFT | Improvement |
|---|---:|---:|---:|---:|
| standard coding context | 3,627 | 3.181s | 1.071s | about 3.0x |
| mid context | 14,064 | 12.235s | 1.204s | about 10.2x |

For Claude CLI sessions, the prompt prefix is often much larger than the user
turn. That is why an 80%+ vLLM prefix-cache hit-token rate is a major
production result.

## Real Recent Request Shape

Recent live requests in the Headroom snapshot showed large coding-agent prompts
being reduced before they reached vLLM. Raw request traces are not committed
because they can contain local paths, but aggregate request shapes were:

| Original Input Tokens | Optimized Input Tokens | Tokens Saved | Savings |
|---:|---:|---:|---:|
| 68,377 | 37,363 | 31,014 | 45.36% |
| 68,796 | 37,782 | 31,014 | 45.08% |
| 69,120 | 36,205 | 32,915 | 47.62% |
| 70,820 | 37,905 | 32,915 | 46.48% |
| 71,271 | 38,356 | 32,915 | 46.18% |

This is the most important practical comparison: a raw local model server would
need to receive and process the larger prompt. The Headroom path sends a much
smaller prompt and keeps enough stable prefix structure for vLLM to reuse KV
cache.

## Real Claude CLI Resume Workflow

To capture a closer-to-real workflow, Twin Turing ran `claude -p --resume`
through Headroom with read-only tools enabled. Full prompts and model outputs
are not stored; only aggregate counters and per-turn timing are kept under
`benchmarks/2026-06-13-real-claude-cli-resume-workflow/summary.json`.

| Turn | CLI Input Tokens | Output Tokens | TTFT | Duration | Result |
|---:|---:|---:|---:|---:|---|
| 0 | 58,438 | 357 | 13.31s | 33.50s | success |
| 1 | 69,814 | 308 | 11.61s | 27.70s | success |
| 2 | 81,780 | 359 | 11.88s | 31.54s | success |

Window-level deltas during this real CLI resume run:

| Metric | Delta |
|---|---:|
| Headroom API requests | 6 |
| Headroom compressed requests | 6 |
| Tokens before Headroom compression | 121,998 |
| Tokens after Headroom compression | 108,057 |
| Tokens saved | 13,941 |
| Headroom failed requests | 0 |
| Headroom cache bust count | 0 |
| vLLM prefix-cache queried tokens | 210,032 |
| vLLM prefix-cache hit tokens | 137,600 |
| vLLM prefix-cache hit-token rate | 65.51% |
| MTP draft tokens | 990 |
| MTP accepted tokens | 697 |
| MTP acceptance rate | 70.4% |

This is a useful real-world contrast with a raw local model server: the CLI
turns were large, but Headroom reduced the prompt load and vLLM still hit a
large fraction of repeated prefix tokens.

## Long Context Capacity Evidence

Twin Turing also ran synthetic long-context capacity tests directly against the
release vLLM service:

| Scenario | Prompt Tokens | Result | Latency | Notes |
|---|---:|---|---:|---|
| synthetic 50K smoke | 50,645 | HTTP 200 | about 50.6s | No OOM or service failure. |
| synthetic 64K-target run | 71,657 | HTTP 200 | about 74.2s | Tokenized above 64K; no OOM or service failure. |

These runs validate capacity and stability. They do not measure answer quality,
because the completion limit was intentionally short.

## Publication Boundary

- Do not publish raw Headroom request traces; they may contain local paths or
  project details.
- Publish aggregate counters, sanitized token counts, and benchmark schemas.
- Keep "Headroom makes vLLM faster" precise: it reduces prompt tokens and
  stabilizes prefixes, allowing vLLM prefix caching to avoid repeated prefill.
- Do not claim the same hit rate for unrelated clients, prompts, or models.
