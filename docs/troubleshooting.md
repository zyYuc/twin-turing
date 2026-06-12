# Troubleshooting

## systemd ExecStart Arguments Disappear

Symptom: settings such as MTP, prefix caching, quantization, or reasoning parser appear in the unit file but are missing from vLLM startup logs.

Cause: a blank or whitespace-only line inside a continued `ExecStart` command can terminate argument parsing.

Check:

```bash
systemctl cat qwen-vllm-qwopus-0221.service | cat -An
```

## Tool-Use History Returns HTTP 500

Symptom: `/v1/messages` works for simple prompts, then fails after tool-use or tool-result content appears.

Likely fix:

```text
--chat-template-content-format string
```

## FlashInfer Prefill Fails on SM75

Symptom: FlashInfer prefill reports an invalid argument on RTX 2080 Ti.

The tested stable version is:

```text
flashinfer-python==0.6.8.post1
```

## Decode Throughput Suddenly Halves

Check these first:

- `max-num-batched-tokens` is still `8192`.
- MTP K=3 is actually present in the startup log.
- Prefix caching is enabled.
- The service file did not lose arguments after a bad line continuation.
- KV layout has not been changed to HND.

## Long Thinking / Runaway Reasoning

The service should include a reasoning config like:

```text
--reasoning-config '{"reasoning_start_str":"<think>","reasoning_end_str":"</think>","default_thinking_token_budget":4096}'
```

Lower the default for shorter daily responses. For example, `512` or `1024` is more aggressive than `4096`.

## Monitoring Dashboard Does Not Open

Check whether the backend is listening:

```bash
ss -ltnp | rg ':8088'
curl -fsS http://127.0.0.1:8088/api/status | jq .
```

If port `8088` is already used, start the dashboard with another local port:

```bash
QWEN_PANEL_PORT=8090 python3 monitor/server.py
```

## Monitoring Dashboard Has No vLLM Data

Confirm the dashboard points at the same local vLLM endpoint used by clients:

```bash
curl -fsS http://127.0.0.1:8000/v1/models | jq .
curl -fsS http://127.0.0.1:8000/metrics | head
```

Then set:

```bash
VLLM_ORIGIN=http://127.0.0.1:8000
VLLM_BASE=http://127.0.0.1:8000/v1
```

## Monitoring Dashboard Shows Too Much Local Detail

For screenshots, demos, or shared access, use stricter settings:

```bash
QWEN_PANEL_EXPOSE_MODEL_ROOT=false
QWEN_PANEL_EXPOSE_JOURNAL=false
```

Review screenshots for usernames, hostnames, private IPs, model paths, raw
prompts, raw responses, and bearer tokens before publishing.

## Reload Button Does Nothing

The reload endpoint is disabled by default. This is intentional. Enable it only
after configuring a narrow, audited reload command:

```bash
QWEN_PANEL_ENABLE_RELOAD=true
QWEN_PANEL_RELOAD_COMMAND='/usr/local/bin/restart-local-vllm'
```

Do not put a sudo password in source code, env files, screenshots, or docs.
