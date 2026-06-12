# Twin Turing Monitor

Local observability dashboard for a vLLM node. It is optional and runs outside
the request path:

```text
Claude CLI -> Headroom -> vLLM -> model
                         ^
                         |
              monitor reads /metrics, /v1/models,
              systemd, journal, nvidia-smi, sensors
```

The dashboard is designed for a single local operator. By default it binds to
`127.0.0.1:8088`.

## Layout

| Path | Purpose |
|---|---|
| `server.py` | Python backend and static-file server. |
| `frontend/` | React/Vite dashboard source. |
| `../systemd/qwen-panel.service.example` | Public-safe systemd unit example. |

## Build The Frontend

```bash
cd monitor/frontend
npm install
npm run build
cp -R dist/* ..
```

## Run The Backend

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

## Runtime Environment

| Variable | Default | Meaning |
|---|---|---|
| `QWEN_PANEL_HOST` | `127.0.0.1` | Bind address. Keep local unless you add authentication and firewalling. |
| `QWEN_PANEL_PORT` | `8088` | Dashboard port. |
| `VLLM_ORIGIN` | `http://127.0.0.1:8000` | vLLM origin for `/health`, `/metrics`, and internal probes. |
| `VLLM_BASE` | `$VLLM_ORIGIN/v1` | OpenAI-compatible API base. |
| `VLLM_MODEL` | empty | Optional model override shown in the UI and used by probes. |
| `VLLM_API_KEY` | `local-vllm` | Local bearer token used only by the probe request. |
| `VLLM_SERVICE_CANDIDATES` | `qwen-vllm-qwopus.service,...` | Comma-separated systemd units to inspect. |
| `VLLM_LAUNCHER_STATE_FILE` | `/opt/vllm-2080ti/run-logs/start-manager.state` | Optional launcher state file. Missing files are ignored. |
| `QWEN_PANEL_EXPOSE_MODEL_ROOT` | `false` | Show only model directory basename by default. |
| `QWEN_PANEL_EXPOSE_JOURNAL` | `true` | Include recent vLLM journal lines. Set `false` for stricter privacy. |
| `QWEN_PANEL_ENABLE_RELOAD` | `false` | Enables the reload endpoint. Disabled by default. |
| `QWEN_PANEL_RELOAD_COMMAND` | empty | Optional safe wrapper command for reload. |
| `QWEN_PANEL_GPU_ALIASES_JSON` | `{}` | Optional JSON map from subsystem IDs to display names. |

## API

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/status` | `GET` | Aggregated vLLM, GPU, host, metrics, service, and startup state. |
| `/api/probe` | `POST` | Sends a short completion request and reports latency and token deltas. |
| `/api/purge-kv-cache` | `POST` | Best-effort call to vLLM's abort endpoint; useful only on compatible builds. |
| `/api/reload-model` | `POST` | Disabled unless `QWEN_PANEL_ENABLE_RELOAD=true`. |

## Safety Notes

- Do not expose this dashboard directly to the public internet.
- Do not enable reload unless passwordless sudo or a narrow wrapper command has
  been reviewed.
- Screenshots and logs can reveal model paths, service names, prompts, or host
  details. Sanitize them before publishing.
- The dashboard is not a production monitoring system. It is a local
  verification and observability aid for the Twin Turing stack.
