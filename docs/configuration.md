# Configuration

This document explains the public-safe Twin Turing systemd service example in
`systemd/qwen-vllm-qwopus-0221.service.example`. It is written for release
readers who need to understand why each setting exists before changing it.

Twin Turing targets two NVIDIA Turing / SM75 GPUs, patched vLLM 0.22.x, Qwopus
AWQ weights, MTP speculative decoding, prefix caching, and a Qwen3-family chat
template. The example intentionally uses placeholders such as `YOUR_USER`,
`/path/to/Qwopus3.6-27B-v2-AWQ-4bit`, and `qwen-local`. Do not publish private
hostnames, private IP addresses, passwords, API keys, model-license tokens, or
real local paths in derived documentation.

## Critical Invariants

The following settings are not incidental tuning knobs. They define the tested
Twin Turing behavior:

| Setting | Required value | Why it matters | What breaks if changed |
|---|---:|---|---|
| Batched token budget | `--max-num-batched-tokens 8192` | This was the stable point that kept the compiled decode path hot while leaving enough room for long-context prefill on dual 22 GB Turing cards. | Lower values such as `4096` can cut decode throughput sharply. Higher values such as `10240` can push the scheduler into slower or less stable memory behavior on this setup. |
| FlashInfer package | `flashinfer-python==0.6.8.post1` | This is the tested FlashInfer release for the SM75 path. | Newer FlashInfer builds may select kernels that fail during SM75 prefill or change sampler behavior, making benchmark numbers non-comparable. |
| GDN prefill backend | `flashqla_legacy` | The patched FlashQLA legacy backend provides the SM75-compatible GDN prefill route used by this service. | Removing it can fall back to a slower or incompatible prefill path. On this hardware class, that can show up as long-prefill failures or large TTFT regressions. |
| Chat content format | `--chat-template-content-format string` | The enhanced Qwen3.6 template expects string content rendering, which is important for Anthropic-style tool-use histories. | vLLM can auto-detect the template as an OpenAI content-format template and fail when tool-result history is rendered. |
| Default thinking budget | `default_thinking_token_budget: 4096` | This caps server-side Qwen3-style reasoning when the request does not provide its own budget. | Removing it can allow runaway thinking. Setting it too low can truncate useful reasoning and degrade tool-use quality. |

## systemd Runtime Shape

The checked-in unit is a template, not a drop-in production secret store. Replace
only local placeholders when installing it:

| Field | Value | Why it matters | What breaks if changed |
|---|---|---|---|
| `User` | `YOUR_USER` | Runs the service as a non-root account that owns the virtual environment and model access. | A user without access to the virtualenv, CUDA libraries, or model files will fail at startup. Running as root can hide file-permission mistakes and is harder to audit. |
| `Group` | `YOUR_GROUP` | Keeps file access consistent with the service account. | A mismatched group can block model or template reads, especially on shared deployments. |
| `WorkingDirectory` | `/home/YOUR_USER` | Gives vLLM a predictable process directory without publishing a real path. | Relative paths in wrappers, logs, or helper scripts can resolve incorrectly. |
| `ExecStart` binary | `/home/YOUR_USER/vllm-env-0.22.1-sm75/bin/vllm` | Pins the service to the patched vLLM virtual environment rather than whichever `vllm` appears first on `PATH`. | Starting an upstream or different vLLM build can silently remove patched flags such as MTP BF16 draft support, FlashQLA legacy, or the default thinking budget extension. |
| `Restart` | `always` | Restarts the local model server after crashes or driver-level process exits. | The API can remain offline after a transient failure until manually restarted. |
| `RestartSec` | `10` | Avoids a tight restart loop while keeping recovery reasonably fast. | Too small can hammer the host after a persistent failure. Too large increases outage time. |
| `TimeoutStartSec` | `900` | Allows model loading, graph capture, and warmup to complete on slower storage or cold caches. | Too short can cause systemd to kill vLLM during a valid but slow startup. |

Keep the continued `ExecStart` command free of blank lines. In a systemd unit,
a blank or whitespace-only line inside a backslash-continued command can drop
all following vLLM arguments.

## CUDA And Environment Parameters

| Parameter | Value | Why it matters | What breaks if changed |
|---|---|---|---|
| `CUDA_VISIBLE_DEVICES` | `0,1` | Exposes exactly the two Turing GPUs used by tensor parallel size 2. | If only one GPU is visible, `--tensor-parallel-size 2` cannot initialize. If device order changes, benchmark comparisons and memory balance can become misleading. |
| `CUDA_HOME` | `/usr/local/cuda` | Points build and runtime helpers at the CUDA toolkit used by the patched vLLM environment. | A mismatched toolkit can cause extension import failures, missing libraries, or kernels compiled for the wrong environment. |
| `PATH` | `/usr/local/cuda/bin:/home/YOUR_USER/vllm-env-0.22.1-sm75/bin:...` | Ensures CUDA tools and the intended virtualenv executables are found first. | The service may run another Python or vLLM binary, producing startup flags and behavior that do not match the release. |
| `LD_LIBRARY_PATH` | `/usr/local/cuda/lib64:/usr/local/cuda/lib64/stubs` | Makes CUDA runtime libraries discoverable to PyTorch, vLLM, and compiled extensions. | Missing or incompatible CUDA libraries can fail imports, graph capture, FlashInfer loading, or CUDA initialization. |
| `VLLM_USE_DEEP_GEMM` | `0` | Keeps DeepGEMM disabled for the tested SM75 AWQ path. | Enabling it can route work into kernels that were not validated for this Turing configuration and may be slower or fail. |
| `OMP_NUM_THREADS` | `8` | Bounds CPU thread fanout for tokenization, scheduling support work, and library calls. | Too high can add CPU contention and jitter. Too low can hurt request preparation and sampling overhead under load. |
| `VLLM_USE_FLASHINFER_SAMPLER` | `1` | Enables the FlashInfer sampler path used for the measured service behavior. | Disabling it changes sampling performance and makes results non-comparable with the reference setup. |
| `VLLM_QWOPUS_MTP_BF16_DRAFT` | `1` | Uses the patched Qwopus MTP draft loading behavior that keeps draft weights in BF16 instead of target AWQ quantization. | If disabled, draft loading can follow the target quantization path, which can break MTP quality or startup compatibility for this model patch set. |
| `VLLM_SM75_SPEC_SYNC_MODE` | `nosync` | Selects the patched speculative-decoding synchronization mode tested on SM75. | Other modes can add synchronization overhead or expose unsupported timing assumptions on Turing. |

## Model And API Parameters

| Parameter | Value | Why it matters | What breaks if changed |
|---|---|---|---|
| Model path argument | `/path/to/Qwopus3.6-27B-v2-AWQ-4bit` | Selects the local AWQ model directory while keeping the published example path generic. | A wrong path fails startup. A different model may not support the same template, MTP draft layout, quantization, or reasoning parser. |
| `--host` | `0.0.0.0` | Binds the API to all interfaces for deployments that front the service with an explicit gateway or firewall. | Binding to localhost only can break remote clients. Binding publicly without network controls can expose the API. |
| `--port` | `8000` | Provides a stable OpenAI-compatible local port for clients and wrappers. | Clients using the documented endpoint will fail until reconfigured. |
| `--served-model-name` | `qwen-local` | Presents a stable model identifier to OpenAI-compatible clients independent of the filesystem model path. | Client configs, tests, and routing rules that request `qwen-local` will fail or select a different model. |
| `--tensor-parallel-size` | `2` | Splits the model across the two visible Turing GPUs. | `1` is usually not viable for this 27B AWQ setup on a single 22 GB card. Values above visible GPU count fail initialization. |
| `--trust-remote-code` | Enabled | Allows model-specific Python code required by this model family to load. | Startup or generation can fail if the model relies on custom architecture code. Only enable this for trusted model sources. |
| `--override-generation-config` | `{"temperature":0.5,"top_p":0.85,"top_k":20,"min_p":0.0,"presence_penalty":0.0,"repetition_penalty":1.06}` | Sets conservative defaults for interactive use while allowing request-level overrides where supported. | Changing these values changes response style and benchmark comparability. Very high temperature or loose penalties can increase rambling, while overly strict values can reduce usefulness. |

## Memory And Scheduler Parameters

| Parameter | Value | Why it matters | What breaks if changed |
|---|---:|---|---|
| `--max-model-len` | `128000` | Advertises and allocates for long-context operation. | Lowering it breaks long Claude-style context flows. Raising it can overcommit KV memory and reduce scheduler headroom. |
| `--max-num-batched-tokens` | `8192` | This is the most important scheduler value in the example. It balances prefill chunk size, decode batching, graph reuse, and memory pressure on dual Turing cards. | Changing it is likely to change throughput. `4096` and `10240` were not the winning points for this setup. Treat `8192` as a release invariant unless re-benchmarking. |
| `--max-num-seqs` | `2` | Keeps concurrency deliberately low so long-context interactive requests do not fight for KV cache and scheduler budget. | Raising it can improve small-request concurrency but may hurt long-context latency, memory stability, and graph reuse. Lowering it prevents useful overlap. |
| `--gpu-memory-utilization` | `0.90` | Reserves most GPU memory for model weights, KV cache, and runtime buffers while leaving some driver and fragmentation headroom. | Too high can trigger OOM during prefill, graph capture, or MTP verification. Too low can reduce maximum usable context or batching. |
| `--cpu-offload-gb` | `0` | Keeps the reference path fully GPU-resident for predictable latency. | Enabling CPU offload can make the model fit in tighter memory cases but introduces PCIe traffic and latency spikes, especially without NVLink. |
| `--dtype` | `float16` | Uses FP16 execution compatible with Turing and the AWQ Marlin path. | Switching dtype can select unsupported kernels, increase memory, or reduce performance. BF16 is not generally the safe default for Turing execution. |

## Quantization And Kernel Parameters

| Parameter | Value | Why it matters | What breaks if changed |
|---|---|---|---|
| `--quantization` | `awq_marlin` | Selects the AWQ Marlin quantized linear path used by the Qwopus AWQ weights. | A different quantization backend may fail to load the weights, use slower kernels, or change memory requirements. |
| `--additional-config` | `{"gdn_prefill_backend":"flashqla_legacy"}` | Requests the patched FlashQLA legacy GDN prefill backend. This is a Twin Turing patch-set feature, not a generic upstream vLLM guarantee. | If the backend is missing or renamed, startup may fail or silently fall back. Without FlashQLA legacy, SM75 long-prefill behavior may regress or fail. |
| FlashInfer package pin | `flashinfer-python==0.6.8.post1` | Keeps the sampler and related FlashInfer behavior on the tested SM75-compatible release. | Upgrading can introduce SM75 invalid-argument prefill failures or performance drift. Downgrading may miss required APIs. |
| `VLLM_USE_FLASHINFER_SAMPLER` | `1` | Connects the environment-level sampler selection with the FlashInfer package pin. | If disabled, results no longer represent the documented FlashInfer 0.6.8.post1 path. |
| `VLLM_USE_DEEP_GEMM` | `0` | Avoids unvalidated DeepGEMM routing for this AWQ Marlin deployment. | Enabling it can conflict with the intended quantized kernel stack or produce slower behavior on SM75. |

## Speculative Decode And MTP Parameters

| Parameter | Value | Why it matters | What breaks if changed |
|---|---|---|---|
| `--speculative-config` | `{"method":"mtp","num_speculative_tokens":3}` | Enables MTP speculative decoding with K=3 draft tokens, the best measured decode tradeoff for this setup. | Disabling MTP loses the decode acceleration. K=2 was slower in testing, and K=4 added verification overhead on SM75. |
| `VLLM_QWOPUS_MTP_BF16_DRAFT` | `1` | Loads Qwopus MTP draft layers through the patched BF16 draft route. | Draft weights may be quantized or loaded through an incompatible path, breaking speculative decoding or reducing acceptance quality. |
| `VLLM_SM75_SPEC_SYNC_MODE` | `nosync` | Uses the low-overhead speculative sync behavior validated for the dual Turing path. | More conservative sync modes can reduce speed. Unsupported assumptions can produce instability if the patched runtime expected `nosync`. |
| `--tensor-parallel-size` | `2` | Keeps target and draft execution aligned across both GPUs. | Mismatching TP with visible devices or model partitioning prevents startup or creates severe imbalance. |

## Prefix Caching And Chunked Prefill Parameters

| Parameter | Value | Why it matters | What breaks if changed |
|---|---|---|---|
| `--enable-prefix-caching` | Enabled | Reuses KV cache for repeated system prompts, tool histories, and long interactive context prefixes. | TTFT can rise dramatically for repeated Claude-style sessions, and long-context workflows become much more expensive. |
| `--enable-chunked-prefill` | Enabled | Splits large prefill work into scheduler-friendly chunks instead of monopolizing the engine. | Long prompts can block decode work, increase latency spikes, or interact poorly with the 8192 batched-token budget. |
| `--max-num-batched-tokens` | `8192` | Provides the chunk size and scheduler budget that made chunked prefill and decode coexist well on the tested hardware. | Changing it can either starve decode or overpressure prefill memory. Re-benchmark before publishing numbers with any other value. |
| `--max-model-len` | `128000` | Makes prefix caching useful for very long repeated contexts. | Lower context limits can force truncation before prefix caching has a chance to pay off. |

## Compile And CUDA Graph Parameters

| Parameter | Value | Why it matters | What breaks if changed |
|---|---:|---|---|
| `--performance-mode` | `interactivity` | Biases the engine toward responsive interactive serving rather than maximum offline batch throughput. | Other modes can improve bulk throughput at the cost of latency and may change graph capture decisions. |
| `--optimization-level` | `3` | Enables the high optimization level used by the reference patched vLLM runtime. | Lower levels can miss compile and graph optimizations. Higher or unsupported levels can fail depending on the local patch set. |
| `--max-cudagraph-capture-size` | `4` | Limits CUDA graph capture to small decode shapes that match the low-concurrency interactive service. | Too small can lose graph speedups. Too large can increase warmup time or memory pressure with little benefit for `--max-num-seqs 2`. |
| `--max-num-seqs` | `2` | Keeps captured shapes focused on the expected interactive concurrency. | Raising concurrency without revisiting graph capture can reduce reuse and increase memory pressure. |
| `--max-num-batched-tokens` | `8192` | Helps preserve the fast compiled path while chunked prefill is enabled. | Non-reference values can move requests away from the captured or optimized path and reduce decode throughput. |

## Tool, Reasoning, And Chat Template Parameters

| Parameter | Value | Why it matters | What breaks if changed |
|---|---|---|---|
| `--enable-auto-tool-choice` | Enabled | Lets compatible clients send tool definitions and allow the model/server stack to choose tool calls. | Tool-capable clients may need to force tool behavior manually or may lose automatic tool-call routing. |
| `--tool-call-parser` | `qwen3_coder` | Parses Qwen3-family tool-call text into structured tool-call responses expected by clients. | Tool calls can be emitted as plain text or malformed structures, breaking tool execution loops. |
| `--reasoning-config` | `{"reasoning_start_str":"<think>","reasoning_end_str":"</think>","default_thinking_token_budget":4096}` | Defines the Qwen-style reasoning delimiters and sets the server-side default thinking cap to 4096 tokens. | Wrong delimiters break reasoning extraction. Removing `default_thinking_token_budget=4096` can allow runaway thinking; setting it too low can harm complex tool use. |
| `--reasoning-parser` | `qwen3` | Uses the parser that understands Qwen3-style reasoning blocks. | Reasoning may leak into final answers or fail to be separated from visible output. |
| `--chat-template` | `/path/to/Qwopus3.6-27B-v2-AWQ-4bit/qwen3.6-enhanced.jinja` | Selects the enhanced Qwen3.6 Jinja template used to bridge client messages, tool histories, and Qwen prompt formatting. | A missing template fails startup or request rendering. A different template can change model behavior, tool rendering, and reasoning formatting. |
| `--chat-template-content-format` | `string` | Forces string-content rendering for the current template. This is required for reliable Anthropic-style tool-use histories in the reference service. | Without `string`, vLLM 0.22.x may auto-detect the wrong content format and raise errors on tool-result history. |
| `--override-generation-config` | `{"temperature":0.5,"top_p":0.85,"top_k":20,"min_p":0.0,"presence_penalty":0.0,"repetition_penalty":1.06}` | Provides release-default generation behavior for general interactive use. | Changes can alter response style, reasoning length, benchmark comparability, and tool-call reliability. |

## Change Management

When changing this configuration, treat the service as a coupled runtime rather
than independent flags. At minimum, record:

| Area | Required evidence before publishing a changed value |
|---|---|
| Scheduler values | Throughput, TTFT, and long-context stability before and after the change. |
| FlashInfer or FlashQLA | Package version, startup logs, prefill behavior, and any kernel warnings. |
| MTP | Draft token count, acceptance behavior, decode speed, and correctness checks. |
| Chat template or content format | Tool-use history tests, reasoning extraction tests, and simple chat tests. |
| Thinking budget | Examples showing that short, normal, and complex tool-use requests still behave acceptably. |

If a deployment must diverge, document the reason and avoid presenting its
numbers as the Twin Turing reference configuration.

## Monitoring Dashboard Parameters

The optional dashboard in `monitor/` is separate from the vLLM serving path. It
should be configured as a local observability sidecar.

| Parameter | Default | Why it matters |
|---|---|---|
| `QWEN_PANEL_HOST` | `127.0.0.1` | Keeps the dashboard local by default. Binding to `0.0.0.0` can expose service state, logs, model names, and host telemetry. |
| `QWEN_PANEL_PORT` | `8088` | Stable local dashboard port. |
| `VLLM_ORIGIN` | `http://127.0.0.1:8000` | Source for vLLM `/metrics`, `/health`, and probe calls. |
| `VLLM_BASE` | `$VLLM_ORIGIN/v1` | OpenAI-compatible API base used by model discovery and probes. |
| `VLLM_MODEL` | empty | Optional served-model override. If empty, the dashboard reads `/v1/models`. |
| `VLLM_API_KEY` | `local-vllm` | Local bearer token used by `/api/probe`; keep it a placeholder in public examples. |
| `VLLM_SERVICE_CANDIDATES` | `qwen-vllm-qwopus.service,...` | Comma-separated systemd units to inspect for the active vLLM service. |
| `VLLM_LAUNCHER_STATE_FILE` | `/opt/vllm-2080ti/run-logs/start-manager.state` | Optional launcher state file. Missing files are ignored. Override this for non-reference installs. |
| `QWEN_PANEL_EXPOSE_MODEL_ROOT` | `false` | Returns only the model directory basename by default, avoiding full local path disclosure. |
| `QWEN_PANEL_EXPOSE_JOURNAL` | `true` | Controls whether recent vLLM journal lines are sent to the browser. Set `false` for stricter screenshots or shared demos. |
| `QWEN_PANEL_ENABLE_RELOAD` | `false` | Keeps `/api/reload-model` disabled unless explicitly enabled. |
| `QWEN_PANEL_RELOAD_COMMAND` | empty | Optional safe wrapper command for reload. Never use a hardcoded sudo password. |
| `QWEN_PANEL_GPU_ALIASES_JSON` | `{}` | Optional JSON map for friendly GPU display names keyed by subsystem id. |

See [monitoring-dashboard.md](monitoring-dashboard.md) for the dashboard data
flow, endpoints, and safety notes.
