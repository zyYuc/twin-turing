# Architecture

Twin Turing is a local coding-agent architecture for running Claude CLI style
workflows against a Qwen3.6/Qwopus AWQ model served by a patched vLLM runtime on
two RTX 2080 Ti 22GB GPUs.

The design goal is not to turn old Turing hardware into a general-purpose
multi-tenant serving platform. The goal is a responsive, reproducible local
coding stack with long-context tolerance, stable tool-use rendering, bounded
reasoning, and a clear rollback path.

## System Shape

The README uses a rendered architecture image generated from
[assets/diagrams/twin-turing-architecture.html](../assets/diagrams/twin-turing-architecture.html):

![Twin Turing architecture](../assets/diagrams/twin-turing-architecture.png)

```mermaid
flowchart LR
    user["Developer"]
    cli["Claude CLI"]
    headroom["Headroom\ncontext compressor and stabilizer"]
    api["Local API surface\nOpenAI-compatible and Anthropic-compatible routes"]
    vllm["patched vLLM 0.22.x\nscheduler, prefix cache, chunked prefill"]
    template["enhanced Qwen3.6 Jinja template\nClaude/tool_use compatibility"]
    model["Qwen3.6 / Qwopus AWQ\nreasoning model"]
    gpu0["RTX 2080 Ti 22GB\nSM75 GPU 0"]
    gpu1["RTX 2080 Ti 22GB\nSM75 GPU 1"]
    monitor["Twin Turing Monitor\noptional local dashboard"]
    browser["Browser\n127.0.0.1:8088"]

    user --> cli
    cli --> headroom
    headroom --> api
    api --> vllm
    vllm --> template
    template --> model
    model --> gpu0
    model --> gpu1
    gpu0 <-->|"tensor parallel 2\nno NVLink assumed"| gpu1
    browser -.-> monitor
    monitor -. reads metrics and host state .-> vllm
    monitor -. reads nvidia-smi and sensors .-> gpu0
    monitor -. reads nvidia-smi and sensors .-> gpu1
```

The stack is intentionally layered. Each layer solves a specific mismatch
between interactive coding agents, Qwen-style model prompting, and SM75-class
GPU serving.

| Layer | Why It Exists | Operational Guidance |
|---|---|---|
| Claude CLI | Provides the developer-facing coding-agent loop: project context, edits, tool calls, and iterative follow-up. | Treat it as the client. Do not make server patches depend on a single client version unless the behavior is documented. |
| Headroom | Compresses and regularizes request context before it reaches the model server. | Keep compression deterministic where possible. Stable prompt prefixes improve vLLM prefix-cache reuse and reduce time to first token. |
| API surface | Presents local OpenAI-compatible and Anthropic-compatible routes to clients. | Keep public examples generic. Do not publish private hosts, credentials, or local deployment paths. |
| patched vLLM | Owns scheduling, batching, KV cache management, prefix caching, chunked prefill, quantized execution, and speculative decode. | Document every non-upstream behavior as a local patch or configuration choice. Do not imply patched behavior is upstream vLLM behavior. |
| enhanced Jinja template | Bridges Claude-style message histories, `tool_use` / `tool_result` records, and Qwen3.6 prompt expectations. | Use string content formatting for this workflow. Review source attribution and license before publishing template bodies or derived diffs. |
| Qwen3.6 / Qwopus AWQ | Provides the local reasoning and code-generation capability. | Model weights are external inputs and are not redistributed by this repository. |
| dual RTX 2080 Ti | Supplies affordable local compute through tensor parallelism across two SM75 GPUs. | Tune for SM75 constraints. Avoid assuming Ampere/Ada/Hopper kernels or NVLink behavior. |
| Twin Turing Monitor | Optional local dashboard for vLLM metrics, service state, GPU telemetry, and startup/log summaries. | Keep it bound to localhost by default. Treat it as an observability sidecar, not part of the inference request path. |

## Request Processing Flow

```mermaid
sequenceDiagram
    autonumber
    participant C as Claude CLI
    participant H as Headroom
    participant A as Local API Route
    participant V as vLLM Engine
    participant P as Prefix Cache
    participant J as Enhanced Jinja Template
    participant R as Reasoning Budget Guard
    participant M as Qwen3.6 / Qwopus AWQ
    participant G as dual RTX 2080 Ti

    C->>H: Send conversation, tools, project context
    H->>H: Compress low-value context
    H->>H: Preserve stable high-value prefix
    H->>A: Forward normalized request
    A->>V: Submit completion/messages request
    V->>P: Lookup reusable prefix blocks
    P-->>V: Cache hit or miss metadata
    V->>J: Render messages with string content format
    J-->>V: Qwen-compatible prompt with tool history
    V->>R: Apply default thinking token budget if absent
    R-->>V: Bounded reasoning configuration
    V->>G: Chunked prefill for uncached prompt suffix
    G-->>V: KV cache blocks
    V->>M: Decode next tokens
    M->>G: MTP draft and verify loop
    G-->>M: Accepted tokens
    M-->>V: Streamed output tokens
    V-->>A: SSE or JSON response
    A-->>C: Assistant text, tool calls, or final answer
```

The important property is that Headroom and vLLM prefix caching reinforce each
other. Headroom reduces prompt volume, but its bigger architectural value is
stability: when it keeps shared instructions, project summaries, and repeated
conversation scaffolding in a consistent order, the beginning of successive
requests becomes cacheable. Prefix-cache hits convert repeated prefill work into
KV reuse, which is especially valuable on long Claude CLI coding sessions.

## Layer Details

### Claude CLI

Claude CLI is the interactive user surface. It produces a request pattern that
is different from a simple chat demo:

- large and repeated project context
- tool-call and tool-result histories
- incremental edits over a long session
- prompts that may include both natural language and structured content
- frequent follow-up requests with mostly unchanged prefix context

Twin Turing optimizes for that request shape. A configuration that is fast for
single-turn synthetic prompts can still fail in real use if it cannot render
tool histories, preserve cacheable prefixes, or bound reasoning output.

### Headroom

Headroom sits between the client and the local model server. Its job is to make
requests smaller, cleaner, and more repeatable before they enter vLLM.

Headroom exists for three reasons:

1. Reduce prompt tokens that would otherwise be spent on redundant context.
2. Preserve high-value stable prefix regions so vLLM can reuse prefix-cache
   blocks across repeated coding turns.
3. Keep the model-facing request closer to the useful working set of the task.

The second point is the most important architecture interaction. Prefix caching
is exact-prefix sensitive: small differences near the beginning of the prompt
can turn a potential hit into a miss. A compression layer that constantly
rewrites the top of the prompt may reduce tokens but still damage cache reuse.
A good Headroom policy should therefore keep stable system instructions,
tool-contract text, and durable project summaries in deterministic positions,
while compressing or dropping lower-value tail context.

### API Surface

The local API surface exposes model serving routes that clients can call without
knowing the implementation details of the runtime. Twin Turing supports both
OpenAI-compatible and Anthropic-compatible request shapes because different
coding tools expect different protocols.

This layer should remain boring. It should authenticate, route, stream, and
report errors consistently, but it should not hide core runtime assumptions.
When publishing examples, use placeholder hostnames, placeholder keys, and
placeholder paths only.

### Enhanced Jinja Chat Template

Claude-style tool use and Qwen-style chat templates do not naturally agree on
message structure. Claude CLI sessions can contain `tool_use`, `tool_result`,
assistant text, user text, and mixed content histories. Qwen3.6 templates expect
those histories to be rendered into a model-specific prompt format, including
reasoning tags and assistant boundaries.

The enhanced Jinja template exists to make that translation explicit and
repeatable. It is not cosmetic. Without this compatibility layer, the runtime
can be fast but fragile: tool-result histories may render incorrectly, content
format auto-detection may choose the wrong representation, or the model may see
a malformed conversation.

For this stack, the template should be paired with string content formatting.
That keeps the rendered prompt path predictable for Claude/tool-use histories
and avoids relying on an OpenAI-style structured content interpretation that the
Qwen template was not designed to consume.

### vLLM Runtime

vLLM owns the performance-critical serving path:

- request scheduling and batching
- prefix-cache lookup and KV block reuse
- chunked prefill for long prompts
- AWQ Marlin quantized execution
- tensor parallel execution across two GPUs
- reasoning-parser integration
- MTP draft and verify decoding
- streaming response delivery

Twin Turing uses a patched vLLM 0.22.x tree. The patches and service arguments
must be documented as part of the architecture because they affect both
correctness and performance. Release notes should clearly distinguish:

- upstream vLLM behavior
- local patches required for this stack
- optional experiments that are not in the production path
- environment-specific benchmark results

### Prefix Cache

Prefix caching is the main reason repeated coding-agent turns become tolerable.
Claude CLI often sends a large amount of repeated session context. When the
prefix is stable, vLLM can reuse KV cache blocks instead of recomputing the full
prefill for every request.

This is why Headroom, template rendering, and service configuration must be
co-designed. Cacheability is not just a vLLM switch. It depends on stable prompt
construction before vLLM ever sees the request.

Recommended cache-preserving practices:

- keep durable system and tool instructions in a consistent order
- avoid adding timestamps, random IDs, or volatile diagnostics near the prompt
  beginning
- let Headroom compress lower-value context after the stable prefix
- keep the chat template deterministic for equivalent message histories
- measure cold and prefix-hit time to first token separately

### Thinking Budget

Qwen3.x-style reasoning can spend many tokens inside a thinking segment before
producing useful output. For local interactive coding, unlimited reasoning can
become a latency and cost problem even when the model eventually answers well.

The server-side thinking budget exists as a guardrail. If the client does not
provide an explicit budget, the runtime applies a default. This prevents
runaway thinking from consuming the entire response budget or making the CLI
feel hung during ordinary coding turns.

The budget is not a quality knob in isolation. Lower values improve
responsiveness and reduce worst-case latency. Higher values can help difficult
planning or debugging prompts. The default should be chosen for daily
interactivity, with per-request overrides reserved for tasks that genuinely
need deeper reasoning.

### MTP Decode

MTP decode accelerates generation by drafting multiple future tokens and then
verifying them against the target model. On this stack, the winning production
shape is a small greedy draft depth rather than an aggressive speculative setup.

MTP exists because decode, not only prefill, matters for coding-agent feel.
Prefill optimizations reduce time to first token. MTP improves the sustained
token stream after generation begins. The depth must be tuned for SM75 hardware:
too little drafting leaves speed on the table, while too much drafting adds
verification overhead and can reduce throughput.

### Dual RTX 2080 Ti Hardware

The hardware layer is intentionally modest and specific. Two RTX 2080 Ti 22GB
cards provide enough aggregate memory for the quantized model with tensor
parallelism, but SM75 lacks several newer fast paths and the reference topology
does not assume NVLink.

Design consequences:

- tensor parallelism is required for the target model shape
- kernel selection matters more than on newer GPUs
- long-context prefill is expensive without prefix-cache hits
- conservative concurrency is a feature, not a limitation, for local CLI use
- benchmark claims must remain tied to the tested hardware and software stack

## Fallback And Rollback Flow

```mermaid
flowchart TD
    start["Production path\nClaude CLI -> Headroom -> patched vLLM -> Qwen3.6"]
    detect{"Problem detected?"}
    classify{"Failure type"}
    client["Client or request issue\nbad tool history, malformed content, oversized context"]
    template["Template compatibility issue\nClaude/tool_use not rendered as Qwen prompt"]
    runtime["Runtime issue\nstartup failure, kernel error, OOM, throughput regression"]
    config["Configuration issue\nlost service argument, bad budget, cache disabled"]
    mitigate_client["Mitigate at client/Headroom layer\ncompress more, simplify history, retry"]
    mitigate_template["Switch to reviewed known-good template\nforce string content format"]
    mitigate_runtime["Rollback runtime or patch set\ndeploy previous known-good vLLM build"]
    mitigate_config["Restore known-good service configuration\nverify startup logs"]
    health{"Health checks pass?"}
    observe["Observe logs and benchmark smoke\nhealth, models, short response, tool-use response"]
    restore["Return to production path"]
    escalate["Keep fallback active\nopen incident notes and collect redacted artifacts"]

    start --> detect
    detect -- "No" --> restore
    detect -- "Yes" --> classify
    classify --> client
    classify --> template
    classify --> runtime
    classify --> config
    client --> mitigate_client
    template --> mitigate_template
    runtime --> mitigate_runtime
    config --> mitigate_config
    mitigate_client --> health
    mitigate_template --> health
    mitigate_runtime --> health
    mitigate_config --> health
    health -- "Yes" --> observe
    observe --> restore
    health -- "No" --> escalate
```

Rollback should be boring and rehearsed. The fallback target is the previous
known-good combination of runtime build, service arguments, template, and model
configuration. Rolling back only one layer may not be enough if the failure is
an interaction between template rendering, request format, and vLLM parsing.

Minimum rollback checklist:

- record the current runtime version, patch identity, and service arguments
- switch to the previous known-good service definition or runtime environment
- keep the same sanitized model identifier and public API contract
- restart the service through the normal supervisor
- verify health and model listing routes
- run one short chat request
- run one tool-use history request
- run one prefix-cache-sensitive repeated request if the incident involved
  latency or prefill
- keep redacted logs and timing notes for the release evidence register

## Failure Boundaries

| Symptom | Likely Layer | First Checks |
|---|---|---|
| Tool-use history returns a server error | Enhanced Jinja template or content-format setting | Confirm string content formatting and a reviewed template are active. |
| Time to first token regresses on repeated prompts | Headroom, template determinism, or prefix cache | Compare cold vs repeated runs and inspect whether the prompt prefix changed. |
| Responses spend too long in thinking | Reasoning configuration | Confirm the default thinking budget is applied when the client omits one. |
| Decode throughput drops sharply | MTP, batch-token setting, runtime patch, or GPU fast path | Confirm MTP startup logs, batch-token configuration, and known-good kernel versions. |
| Long prompt fails or stalls | Chunked prefill, memory pressure, or context policy | Reduce request size with Headroom, verify chunked prefill, then inspect memory headroom. |
| Service starts but behaves like upstream defaults | Service configuration | Check for missing arguments in the supervisor-rendered command, not only the source file. |

## Release Guidance

Publish the architecture as an integration design, not as a universal benchmark
claim. The release should make these boundaries clear:

- model weights are not included
- private hosts, credentials, and local paths are never published
- patched vLLM behavior is not upstream vLLM behavior
- benchmark numbers are tied to hardware, model, runtime version, and prompt
  shape
- the enhanced Jinja template requires source, author, license, and adaptation
  notes before publishing its body or detailed diff
- Claude CLI, Headroom, vLLM, Qwen/Qwopus, and GPU vendor names are
  compatibility references, not endorsement statements

The architecture is successful when a developer can understand why each layer
exists, reproduce the request path with sanitized examples, verify the critical
fast paths, and roll back to a known-good state without guessing which component
owns the failure.
