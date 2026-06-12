# Monitoring Dashboard

Twin Turing includes an optional local dashboard for observing the vLLM node
while Claude CLI and Headroom are doing real work. It is meant to answer quick
operator questions:

- Is vLLM alive and which model is being served?
- Are both GPUs visible, balanced, and within memory/thermal limits?
- Is prefix caching actually producing hit tokens?
- Are MTP acceptance, TTFT, queue time, decode time, and KV cache moving in the
  expected direction?
- Did the service finish loading or is it still warming up?

The dashboard is not in the inference request path. It reads state from the
side.

```mermaid
flowchart LR
    cli["Claude CLI"]
    headroom["Headroom"]
    vllm["vLLM API\n127.0.0.1:8000"]
    model["Qwen3.6 / Qwopus AWQ"]
    monitor["Twin Turing Monitor\n127.0.0.1:8088"]
    browser["Browser"]
    metrics["/metrics\n/v1/models\nprobe request"]
    host["systemd\njournalctl\nnvidia-smi\nlm-sensors"]

    cli --> headroom --> vllm --> model
    browser --> monitor
    monitor -. reads .-> metrics
    monitor -. reads .-> host
    metrics -. from .-> vllm
```

## Source Layout

| Path | Purpose |
|---|---|
| [monitor/server.py](../monitor/server.py) | Python HTTP server, API aggregator, static file server. |
| [monitor/frontend](../monitor/frontend) | React/Vite UI source. |
| [systemd/qwen-panel.service.example](../systemd/qwen-panel.service.example) | Safe systemd example for the dashboard. |
| [monitor/README.md](../monitor/README.md) | Build and runtime instructions. |

## Default Security Posture

The open-source default is local-only:

```bash
QWEN_PANEL_HOST=127.0.0.1
QWEN_PANEL_PORT=8088
```

Do not bind the dashboard to `0.0.0.0` unless it is behind authentication,
firewalling, and a trusted network boundary. The dashboard can expose operational
details such as service names, model identifiers, journal summaries, GPU state,
and timing counters.

The backend deliberately avoids hardcoded passwords. The model reload endpoint
is disabled unless explicitly enabled:

```bash
QWEN_PANEL_ENABLE_RELOAD=false
```

If you need remote reload, prefer a narrow wrapper command or passwordless
sudoers rule limited to one systemd unit. Do not put a sudo password in source
code, environment examples, screenshots, or documentation.

## Build And Run

Build the static frontend:

```bash
cd monitor/frontend
npm install
npm run build
cp -R dist/* ..
```

Run the backend:

```bash
cd monitor
env \
  QWEN_PANEL_HOST=127.0.0.1 \
  QWEN_PANEL_PORT=8088 \
  VLLM_ORIGIN=http://127.0.0.1:8000 \
  VLLM_BASE=http://127.0.0.1:8000/v1 \
  VLLM_MODEL=qwen-local \
  VLLM_API_KEY=local-vllm \
  python3 server.py
```

Open `http://127.0.0.1:8088`.

## What The Backend Reads

| Source | Used For | Notes |
|---|---|---|
| `GET /v1/models` | Served model id, context length, optional root. | Full model path is hidden by default; only basename is returned unless `QWEN_PANEL_EXPOSE_MODEL_ROOT=true`. |
| `GET /metrics` | vLLM counters and histograms. | Prefix-cache hit tokens, prompt/generation totals, queue/prefill/decode/e2e timing, KV usage, request counts, and MTP acceptance where exported. |
| `nvidia-smi` | GPU temperature, power, fan, memory, utilization, PCIe link. | Requires NVIDIA driver tools on the host. |
| `lspci` | GPU subsystem ids and bus mapping. | Optional; missing output is tolerated. |
| `/proc` and system tools | CPU, memory, swap, disk state. | Best-effort Linux host telemetry. |
| `lm-sensors` / hwmon | motherboard fans and temperatures. | Sensor labels differ by board; aliases can be configured externally. |
| `systemctl` | vLLM and dashboard service state. | Service candidates are configured by `VLLM_SERVICE_CANDIDATES`. |
| `journalctl` | recent vLLM log tail and startup phase. | Set `QWEN_PANEL_EXPOSE_JOURNAL=false` if logs should not be returned to the browser. |

## Endpoints

| Endpoint | Method | Use |
|---|---|---|
| `/api/status` | `GET` | Main UI polling endpoint. |
| `/api/probe` | `POST` | Sends a short request through vLLM and reports elapsed time plus token deltas. |
| `/api/purge-kv-cache` | `POST` | Best-effort cache purge/abort probe for compatible patched builds. |
| `/api/reload-model` | `POST` | Disabled by default; restarts vLLM only when explicitly enabled. |

## Screenshot Guidance

When publishing screenshots, check the image for:

- private IP addresses or public tunnel domains
- real usernames, hostnames, model paths, and service paths
- raw prompts or raw responses
- API keys or bearer tokens
- journal lines that include local filesystem paths

Prefer screenshots that show aggregate telemetry, not raw logs. If raw logs are
important for explanation, crop or rewrite them into sanitized examples.

## How It Helps The Release Story

The dashboard is useful because Twin Turing is a coupled system. Good Claude CLI
latency is not explained by one flag alone; it comes from Headroom compression,
stable prompt prefixes, vLLM prefix cache hits, chunked prefill, MTP decode, and
healthy GPU memory/thermal behavior. The monitor gives a local operator a quick
way to see those pieces move together during a real coding session.
