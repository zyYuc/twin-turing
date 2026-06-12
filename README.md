<div align="center">
  <img src="assets/twin-turing-social-preview.png" alt="Twin Turing social preview" width="920" />

  <h1>Twin Turing</h1>

  <p>
    <strong>A local Claude CLI coding stack for dual RTX 2080 Ti 22GB cards, patched vLLM 0.22.x, Qwen3.6/Qwopus AWQ, Headroom, and prefix-cache-heavy workflows.</strong>
  </p>

  <p>
    <a href="README.zh-CN.md">简体中文</a>
    ·
    <strong>English</strong>
  </p>

  <p>
    <code>2 x RTX 2080 Ti 22GB</code>
    &nbsp;·&nbsp;
    <code>no NVLink</code>
    &nbsp;·&nbsp;
    <code>patched vLLM 0.22.x</code>
    &nbsp;·&nbsp;
    <code>Claude CLI -> Headroom -> local vLLM</code>
  </p>
</div>

Twin Turing is a local productivity chain that connects Claude CLI to a local Qwen3.6/Qwopus model. It focuses on four practical problems: Qwen reasoning mode can over-think for too long; Claude-style `tool_use` / `tool_result` messages can break Qwen chat-template rendering and stall tool workflows; dual RTX 2080 Ti 22GB cards without NVLink need careful vLLM tuning; and long Claude CLI sessions become slow when repeated context keeps growing.

The goal is not to claim universal throughput numbers. The goal is to publish the real source, patches, service files, runtime parameters, environment versions, and benchmark evidence for a reproducible local coding-agent stack.

![Twin Turing architecture](assets/diagrams/twin-turing-architecture.png)

## What It Solves

| Problem | Fix | Files |
|---|---|---|
| Qwen3.6 reasoning mode can stay inside `<think>` for too long, making local Claude CLI feel stuck. | The vLLM patch adds `default_thinking_token_budget=4096`, bounding hidden reasoning by default so normal coding turns do not spend the whole response budget thinking. | [systemd service](systemd/qwen-vllm-qwopus-0221.service.example), [vLLM args](runtime/vllm-command.args), [patch notes](docs/patch-notes.md) |
| Claude CLI `tool_use` / `tool_result` history does not naturally match Qwen chat-template rendering, which can break tool calls or stall the workflow. | The enhanced Qwen3.6 Jinja template renders Claude-style tool history into a Qwen-compatible prompt, with vLLM forced to `--chat-template-content-format string`. | [template](templates/qwen3.6-enhanced.jinja), [verify script](scripts/verify_messages_tool_result.sh), [configuration](docs/configuration.md) |
| On dual RTX 2080 Ti 22GB cards without NVLink, default vLLM settings are not fast or stable enough for this workflow. | The live configuration uses AWQ Marlin, TP2, FlashInfer `0.6.8.post1`, FlashQLA legacy GDN prefill, MTP K=3, O3/interactivity, and `max-num-batched-tokens=8192`. | [runtime lock](runtime/reference-runtime-2026-06-13.json), [service](systemd/qwen-vllm-qwopus-0221.service.example), [patch](patches/vllm-0.22.1-sm75-qwopus.patch) |
| During long Claude CLI sessions, context keeps growing; direct local vLLM prefill becomes slow. | Headroom reduces repeated prompt load and stabilizes prefixes; vLLM prefix caching then reuses KV blocks, making repeated coding turns benefit from cache hits. | [Headroom evidence](docs/headroom-claude-cli.md), [benchmarks](benchmarks), [cache-loop diagram](assets/diagrams/headroom-prefix-cache-loop.png) |

## At A Glance

Twin Turing targets a practical setup for one local coding operator:

| Area | Value |
|---|---|
| GPU | 2 x RTX 2080 Ti 22GB |
| Interconnect | No NVLink / PHB |
| Model | Qwopus3.6-27B-v2-AWQ-4bit |
| Runtime | patched vLLM 0.22.x |
| Workflow | Claude CLI through Headroom to local vLLM |
| Primary API | OpenAI-compatible and Anthropic-compatible routes |
| Chat template | enhanced Qwen3.6 Jinja template |
| Observability | optional local dashboard on `127.0.0.1:8088` |

The stack focuses on local coding work: long sessions, repeated project context, tool-use histories, and enough latency control to feel usable.

## Proof Points

| Signal | Observed Result | Evidence |
|---|---:|---|
| Live Headroom token savings | 2,475,443 tokens / 27.97% | [headroom evidence](docs/headroom-claude-cli.md) |
| vLLM prefix-cache hit-token rate | 81.5% | [live metrics snapshot](benchmarks/2026-06-13-headroom-claude-cli-live/summary.json) |
| Real `claude -p --resume` turns | 58K -> 82K input tokens | [resume workflow](benchmarks/2026-06-13-real-claude-cli-resume-workflow/summary.json) |
| Prefix-hit TTFT improvement | about 3x-10x | [benchmark notes](docs/benchmark.md) |
| Long-context capacity smoke | 71,657 prompt tokens | [release evidence](benchmarks/2026-06-13-qwopus36-awq-release-evidence/summary.json) |
| Workflow recording | 36.88s screen recording | [video asset](assets/evidence/claude-cli-headroom-vllm-demo-2026-06-13.mov) |

<p align="center">
  <a href="assets/evidence/claude-cli-headroom-vllm-demo-2026-06-13.mov">
    <img src="assets/evidence/claude-cli-headroom-vllm-demo-2026-06-13.mov.png" alt="Claude CLI running through Twin Turing" width="760" />
  </a>
</p>

## Why This Exists

Dual 2080 Ti cards are still capable, but SM75 has sharp edges:

- FlashAttention 2 is not available on SM75.
- There is no NVLink in this setup.
- Long-context prefill is expensive.
- Some newer vLLM and FlashInfer paths are tuned around newer GPUs.
- Qwen3.x-style reasoning can spend too many tokens inside `<think>...</think>`.

Twin Turing combines patched vLLM, stable SM75-compatible kernels, prefix caching, Headroom compression, the enhanced Jinja template, and a server-side thinking budget so the local Claude CLI + Qwen workflow can keep working smoothly.

## Claude CLI Compatibility

Claude-style tool-use histories and Qwen-style chat templates do not naturally line up. Twin Turing uses an enhanced Jinja chat template to bridge that gap, so Claude CLI style messages, tool calls, tool results, and Qwen3.6 reasoning tags can be rendered consistently for the model.

This is one of the important pieces of the stack: without the template work, the local model can be fast but still awkward or fragile in real Claude CLI sessions.

The enhanced template is credited to `allanchan339/vLLM-Qwen3-3.5-3.6-chat-template-fix`, whose README states MIT license, and its header references a Hugging Face template by `raydelossantos`; see [docs/references.md](docs/references.md).

## Core Stack

| Component | Setting | Notes |
|---|---|---|
| Quantization | AWQ Marlin | Main fast path for the AWQ model |
| Parallelism | Tensor parallel 2 | Uses both GPUs |
| Spec decode | MTP K=3 greedy | Best measured tradeoff on this setup |
| GDN prefill | FlashQLA legacy | SM70/SM75-compatible path |
| Attention backend | FlashInfer | Locked to a known-good version |
| FlashInfer | 0.6.8.post1 | Newer versions may fail on SM75 prefill |
| Prefix cache | Enabled | Important for Claude CLI style repeated context |
| Chunked prefill | Enabled | Keeps long prompts manageable |
| Compile mode | vLLM O3 | Works with the tuned batch-token setting |
| `max-num-batched-tokens` | 8192 | Critical performance point in this setup |
| `max-num-seqs` | 2 | Low-concurrency local workflow |
| Chat template content | `string` | Avoids tool-use rendering failures |
| Thinking budget | 4096 default | Prevents runaway reasoning by default |

## Architecture

Headroom reduces and stabilizes the request context before it reaches vLLM. That helps local inference twice: fewer prompt tokens are sent, and repeated prefixes become easier for vLLM prefix caching to reuse.

![Headroom and vLLM prefix cache loop](assets/diagrams/headroom-prefix-cache-loop.png)

For diagrams and request-flow details, see [docs/architecture.md](docs/architecture.md).

## Current Results

These numbers are environment-specific and should be treated as reference data, not a promise.

| Metric | Observed Result | Notes |
|---|---:|---|
| Decode throughput | about 60-78 tok/s | Depends on prompt length, cache state, and output length |
| vLLM 0.22.x vs 0.21.x | roughly matched | No meaningful decode regression in the tested path |
| Prefix-cache TTFT improvement | about 3x-10x | Depends on repeated prefix length |
| Headroom live token savings | 2,475,443 tokens / 27.97% | 311 live Claude CLI requests, sanitized aggregate |
| vLLM prefix-cache hit rate | 81.5% token hit rate | Live vLLM metrics during Headroom + Claude CLI workflow |
| Real `claude -p --resume` workflow | 58K -> 82K input-token turns succeeded | 3 resumed CLI turns, Headroom saved 13,941 tokens in-window |
| Claude CLI workflow recording | 36.88s screen recording | Qualitative evidence that the local stack can sustain an interactive coding loop |
| 2-request standard synthetic concurrency | passed | `max-num-seqs=2`, about 3,949 prompt tokens per request |
| 64K-target synthetic long context | passed | tokenized to 71,657 prompt tokens, HTTP 200, no OOM |
| MTP acceptance | about 70-75% | K=3 greedy |

See [docs/benchmark.md](docs/benchmark.md) for the benchmark layout and raw-result format.
See [docs/headroom-claude-cli.md](docs/headroom-claude-cli.md) for the live Claude CLI + Headroom evidence.
See [assets/evidence/](assets/evidence) for the screen-recording evidence asset.

## Quick Start

Start with the actual source, patch, service, and runtime files:

| File | Purpose |
|---|---|
| [runtime/reference-runtime-2026-06-13.json](runtime/reference-runtime-2026-06-13.json) | Public-safe snapshot of the real machine/runtime versions used for the release evidence. |
| [runtime/vllm-command.args](runtime/vllm-command.args) | The live vLLM startup arguments, with only local paths replaced by placeholders. |
| [runtime/vllm-env.example](runtime/vllm-env.example) | The live vLLM environment variables, sanitized. |
| [runtime/python-packages.lock](runtime/python-packages.lock) | Key Python package versions from the real vLLM virtualenv. |
| [systemd/qwen-vllm-qwopus-0221.service.example](systemd/qwen-vllm-qwopus-0221.service.example) | Public-safe service example with the full release parameter set. |
| [patches/vllm-0.22.1-sm75-qwopus.patch](patches/vllm-0.22.1-sm75-qwopus.patch) | Exported vLLM patch series against `v0.22.1`. |
| [templates/qwen3.6-enhanced.jinja](templates/qwen3.6-enhanced.jinja) | Enhanced Qwen3.6 template used for Claude/tool-use compatibility. |
| [monitor/](monitor) | Source code for the local vLLM observability dashboard. |
| [scripts/collect_runtime_facts.sh](scripts/collect_runtime_facts.sh) | Helper to collect comparable runtime facts on another Linux host. |
| [docs/setup.md](docs/setup.md) | Reproducibility path for hardware, Python, CUDA, vLLM, FlashInfer, FlashQLA, systemd, Headroom, and Claude CLI. |
| [docs/configuration.md](docs/configuration.md) | Parameter-by-parameter explanation: value, why it matters, and what breaks if changed. |
| [docs/architecture.md](docs/architecture.md) | System diagrams, request flow, fallback flow, and layer responsibilities. |
| [docs/runbook.md](docs/runbook.md) | First boot, log verification, API smoke tests, Headroom/Claude checks, benchmark checklist, and rollback. |
| [docs/benchmark.md](docs/benchmark.md) | A/B benchmark, prefix-cache evidence, concurrency evidence, and 64K-target synthetic context evidence. |
| [docs/headroom-claude-cli.md](docs/headroom-claude-cli.md) | Live Claude CLI + Headroom + vLLM prefix-cache evidence and raw-vs-optimized comparison. |
| [docs/monitoring-dashboard.md](docs/monitoring-dashboard.md) | Optional 8088 dashboard, data sources, setup, endpoints, and security notes. |
| [docs/patch-notes.md](docs/patch-notes.md) | Patch groups and compatibility notes. |
| [configs/](configs) | Public-safe Claude CLI and Headroom environment examples. |
| [scripts/](scripts) | Health and tool-result verification scripts. |
| [docs/troubleshooting.md](docs/troubleshooting.md) | Known failure modes and diagnosis notes. |
| [docs/gemini-image-prompts.md](docs/gemini-image-prompts.md) | Prompts used to generate project visuals. |

Do not copy the examples blindly. Paths, model names, ports, and API keys are placeholders.

## What To Verify

Before trusting a reproduced setup, verify these fast paths in logs and API behavior:

| Check | Expected |
|---|---|
| vLLM runtime | patched vLLM 0.22.x from the SM75/Qwopus patch series |
| Quantization | `awq_marlin` |
| Tensor parallel | `2` visible GPUs |
| MTP | `num_speculative_tokens=3` |
| GDN prefill | `flashqla_legacy` |
| FlashInfer | `flashinfer-python==0.6.8.post1` |
| Prefix cache | enabled and measurable on repeated prompts |
| Chunked prefill | enabled |
| Chat content format | forced to `string` |
| Thinking budget | default `4096` unless deliberately changed |
| Tool history | `/v1/messages` with `tool_use` / `tool_result` returns HTTP 200 |

## Known Limits

- This is a patched vLLM 0.22.x setup, not a pure upstream release.
- The tuning is for SM75/Turing and this model family.
- The best settings here may be wrong for Ampere, Ada, Hopper, or different quantization formats.
- TurboQuant long-context support is not production-ready on this SM75 setup.
- The system is tuned for one local user and low concurrency, not public multi-tenant serving.
- The enhanced Jinja template is credited in [docs/references.md](docs/references.md); re-check upstream license notices before future releases.

## Credits

Twin Turing's 2080 Ti / vLLM tuning was heavily informed by [weicj/vLLM-2080Ti-Definitive](https://github.com/weicj/vLLM-2080Ti-Definitive), an Apache-2.0 project for dual RTX 2080 Ti / SM75-class vLLM runtime work.

Twin Turing is not an official release or support channel for vLLM, Anthropic, Claude CLI, Headroom, FlashInfer, or Qwen/Qwopus. The examples and patches are local experimental notes; actual results depend on GPU memory mods, drivers, CUDA, PyTorch, vLLM, model weights, cooling, power, and PCIe/NVLink topology.

See [docs/references.md](docs/references.md) for references and attribution notes.
