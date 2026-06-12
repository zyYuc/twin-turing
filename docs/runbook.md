# Twin Turing Operations And Verification Runbook

This runbook is the release-facing operating procedure for the Twin Turing
stack: patched vLLM 0.22.x, Qwopus/Qwen3.6 AWQ, dual Turing GPUs, Claude CLI,
and Headroom. It intentionally uses localhost, dummy keys, and placeholder
paths. Do not replace placeholders with private IP addresses, hostnames,
passwords, API keys, usernames, or real model paths in public artifacts.

## Scope And Assumptions

- vLLM serves locally on `http://127.0.0.1:8000`.
- Headroom listens locally on `http://127.0.0.1:8787`.
- Claude CLI points at Headroom, not directly at vLLM.
- The served model name is `qwen-local`.
- The systemd unit name is `qwen-vllm-qwopus.service`.
- Local placeholders such as `/path/to/...`, `YOUR_USER`, and `local-vllm`
  are examples only.

Use these shell defaults in the examples below:

```bash
export SERVICE=qwen-vllm-qwopus.service
export VLLM_BASE_URL=http://127.0.0.1:8000
export HEADROOM_BASE_URL=http://127.0.0.1:8787
export MODEL=qwen-local
export API_KEY=local-vllm
```

## Optional Monitoring Dashboard

The 8088 dashboard is a local observability sidecar. It is not required for
inference, but it helps verify GPU state, vLLM metrics, prefix-cache behavior,
startup progress, and recent service logs.

Build the frontend:

```bash
cd monitor/frontend
npm install
npm run build
cp -R dist/* ..
```

Start the backend:

```bash
cd monitor
env \
  QWEN_PANEL_HOST=127.0.0.1 \
  QWEN_PANEL_PORT=8088 \
  VLLM_ORIGIN="$VLLM_BASE_URL" \
  VLLM_BASE="$VLLM_BASE_URL/v1" \
  VLLM_MODEL="$MODEL" \
  VLLM_API_KEY="$API_KEY" \
  python3 server.py
```

Verify:

```bash
curl -fsS http://127.0.0.1:8088/api/status | jq '.model,.services,.metrics.summary'
```

Acceptance: the endpoint returns JSON, the served model is visible, and metrics
populate after vLLM receives traffic. Keep `QWEN_PANEL_HOST=127.0.0.1` unless
you have added authentication and network controls.

## First Boot Checklist

Run this checklist after installing or changing the patched vLLM environment,
model path, chat template, systemd unit, CUDA runtime, FlashInfer version, or
Headroom configuration.

1. Confirm GPU visibility and topology:

   ```bash
   nvidia-smi
   nvidia-smi topo -m
   ```

   Acceptance: both target GPUs are visible, no unexpected process is using
   most of the memory, and the topology matches the expected local machine.

2. Confirm the Python environment identity:

   ```bash
   source /path/to/vllm-env/bin/activate
   python - <<'PY'
   import torch
   from importlib.metadata import version

   print("torch", torch.__version__)
   print("torch_cuda", torch.version.cuda)
   print("cuda_available", torch.cuda.is_available())
   print("cuda_device_count", torch.cuda.device_count())
   print("flashinfer-python", version("flashinfer-python"))
   PY
   vllm --version
   ```

   Acceptance: CUDA is available, both GPUs are visible, the vLLM version is
   the patched runtime expected for this release, and FlashInfer is pinned to
   the known-good SM75 version for the release.

3. Inspect the systemd unit before starting:

   ```bash
   systemctl cat "$SERVICE" --no-pager
   systemctl cat "$SERVICE" --no-pager | cat -An
   ```

   Acceptance: no blank or whitespace-only line interrupts the continued
   `ExecStart` command, and the unit includes these release fast-path settings:
   `CUDA_VISIBLE_DEVICES=0,1`, `VLLM_USE_FLASHINFER_SAMPLER=1`,
   `VLLM_QWOPUS_MTP_BF16_DRAFT=1`, `VLLM_SM75_SPEC_SYNC_MODE=nosync`,
   `--tensor-parallel-size 2`, `--quantization awq_marlin`,
   `--additional-config '{"gdn_prefill_backend":"flashqla_legacy"}'`,
   `--enable-chunked-prefill`, `--enable-prefix-caching`,
   `--speculative-config '{"method":"mtp","num_speculative_tokens":3}'`,
   `--reasoning-parser qwen3`, `--reasoning-config` with
   `default_thinking_token_budget`, and `--chat-template-content-format string`.

4. Start or restart the service:

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable "$SERVICE"
   sudo systemctl restart "$SERVICE"
   systemctl status "$SERVICE" --no-pager
   ```

   Acceptance: the unit reaches `active (running)` and does not enter a restart
   loop during model load.

5. Watch first boot logs until the API is ready:

   ```bash
   journalctl -u "$SERVICE" -b -f
   ```

   Acceptance: startup completes without CUDA OOM, missing weight, missing chat
   template, FlashInfer invalid-argument, or unsupported-kernel errors.

6. Confirm local API readiness:

   ```bash
   curl -fsS "$VLLM_BASE_URL/health"
   curl -fsS "$VLLM_BASE_URL/v1/models" | jq .
   ```

   Acceptance: `/health` returns success and `/v1/models` lists `qwen-local`.

7. Start Headroom after vLLM is ready:

   ```bash
   env \
     HEADROOM_LISTEN="$HEADROOM_BASE_URL" \
     HEADROOM_BACKEND=anthropic \
     HEADROOM_ANTHROPIC_API_URL="$VLLM_BASE_URL" \
     HEADROOM_MODE=token \
     headroom
   ```

   If Headroom is managed by systemd or a process supervisor, use the local
   equivalent command and keep the same public-safe environment shape.

8. Export Claude CLI environment:

   ```bash
   export ANTHROPIC_BASE_URL="$HEADROOM_BASE_URL"
   export ANTHROPIC_MODEL="$MODEL"
   export ANTHROPIC_API_KEY="$API_KEY"
   ```

   Acceptance: Claude CLI requests flow through Headroom to local vLLM.

## Startup Log Lines To Verify Fast Paths

Capture a clean boot log after every service change:

```bash
journalctl -u "$SERVICE" -b --no-pager > /tmp/twin-turing-startup.log
```

Search for each fast path. Exact wording may vary by patched vLLM commit, so
the acceptance rule is the configured value and active backend, not only one
literal string.

- Model and server:

  ```bash
  rg -i "serving|api server|model|qwen-local" /tmp/twin-turing-startup.log
  ```

  Acceptance: the served model is `qwen-local` and the server binds the
  intended local port.

- Tensor parallel:

  ```bash
  rg -i "tensor.*parallel|tensor_parallel|tp_size" /tmp/twin-turing-startup.log
  ```

  Acceptance: tensor parallel size is `2`.

- AWQ Marlin:

  ```bash
  rg -i "awq.*marlin|awq_marlin|quantization" /tmp/twin-turing-startup.log
  ```

  Acceptance: quantization is `awq_marlin`, not an unquantized or fallback
  path.

- FlashInfer:

  ```bash
  rg -i "flashinfer|flash infer" /tmp/twin-turing-startup.log
  ```

  Acceptance: FlashInfer is imported and selected where expected.

- FlashQLA legacy GDN:

  ```bash
  rg -i "flashqla|gdn.*prefill|flashqla_legacy" /tmp/twin-turing-startup.log
  ```

  Acceptance: GDN prefill backend is `flashqla_legacy`.

- Chunked prefill:

  ```bash
  rg -i "chunked.*prefill|enable.*chunked" /tmp/twin-turing-startup.log
  ```

  Acceptance: chunked prefill is enabled.

- Prefix caching:

  ```bash
  rg -i "prefix.*cach" /tmp/twin-turing-startup.log
  ```

  Acceptance: prefix caching is enabled, not disabled by configuration.

- MTP K=3:

  ```bash
  rg -i "speculative|mtp|num_speculative_tokens|draft" /tmp/twin-turing-startup.log
  ```

  Acceptance: speculative decoding uses MTP with
  `num_speculative_tokens=3`.

- Qwopus draft patch:

  ```bash
  rg -i "QWOPUS_MTP_BF16_DRAFT|bf16.*draft|mtp.*bf16" /tmp/twin-turing-startup.log
  ```

  Acceptance: draft layers load through the patched BF16-compatible path.

- SM75 sync mode:

  ```bash
  rg -i "SM75_SPEC_SYNC_MODE|spec.*sync|nosync" /tmp/twin-turing-startup.log
  ```

  Acceptance: SM75 speculative sync mode is `nosync`.

- Reasoning parser:

  ```bash
  rg -i "reasoning.*qwen3|reasoning_parser" /tmp/twin-turing-startup.log
  ```

  Acceptance: reasoning parser is `qwen3`.

- Thinking budget:

  ```bash
  rg -i "thinking.*budget|default_thinking_token_budget|reasoning-config" /tmp/twin-turing-startup.log
  ```

  Acceptance: server default thinking budget is present, for example `4096`.

- Template format:

  ```bash
  rg -i "chat-template-content-format|content format.*string|template.*string" /tmp/twin-turing-startup.log
  ```

  Acceptance: chat template content format is `string`.

If any fast-path line is missing, stop before benchmarking. First check
`systemctl cat "$SERVICE" --no-pager | cat -An` for a broken `ExecStart`
continuation, then compare the live process arguments:

```bash
pgrep -af "vllm serve"
```

## API Smoke Tests

Run the smoke tests from the same shell that exports `VLLM_BASE_URL`, `MODEL`,
and `API_KEY`.

1. Health and model registry:

   ```bash
   curl -fsS "$VLLM_BASE_URL/health"
   curl -fsS "$VLLM_BASE_URL/v1/models" | jq .
   ```

2. OpenAI-compatible chat completions:

   ```bash
   curl -fsS "$VLLM_BASE_URL/v1/chat/completions" \
     -H 'Content-Type: application/json' \
     -d @- <<JSON | jq .
   {
     "model": "$MODEL",
     "messages": [
       {"role": "user", "content": "Reply with OK only."}
     ],
     "max_tokens": 8,
     "temperature": 0
   }
   JSON
   ```

   Acceptance: HTTP 200 and a short assistant response.

3. Anthropic-compatible `/v1/messages`:

   ```bash
   curl -fsS "$VLLM_BASE_URL/v1/messages" \
     -H 'Content-Type: application/json' \
     -H "x-api-key: $API_KEY" \
     -H 'anthropic-version: 2023-06-01' \
     -d @- <<JSON | jq .
   {
     "model": "$MODEL",
     "max_tokens": 32,
     "messages": [
       {"role": "user", "content": "Reply with OK only."}
     ]
   }
   JSON
   ```

   Acceptance: HTTP 200 and a `content` array with assistant text.

4. OpenAI-compatible `/v1/responses`, if enabled in the patched runtime:

   ```bash
   curl -fsS "$VLLM_BASE_URL/v1/responses" \
     -H 'Content-Type: application/json' \
     -d @- <<JSON | jq .
   {
     "model": "$MODEL",
     "input": "Reply with OK only.",
     "max_output_tokens": 8,
     "temperature": 0
   }
   JSON
   ```

   Acceptance: HTTP 200. If the route is intentionally not enabled for the
   release, record that fact in the run notes instead of treating it as a model
   failure.

5. Streaming TTFT sanity check:

   ```bash
   python - <<'PY'
   import json
   import os
   import time
   import urllib.request

   base = os.environ.get("VLLM_BASE_URL", "http://127.0.0.1:8000")
   model = os.environ.get("MODEL", "qwen-local")
   payload = {
       "model": model,
       "messages": [{"role": "user", "content": "Write one short sentence."}],
       "max_tokens": 32,
       "stream": True,
       "temperature": 0,
   }
   req = urllib.request.Request(
       f"{base}/v1/chat/completions",
       data=json.dumps(payload).encode(),
       headers={"Content-Type": "application/json"},
   )
   start = time.perf_counter()
   with urllib.request.urlopen(req, timeout=120) as resp:
       for line in resp:
           if line.startswith(b"data: ") and line.strip() != b"data: [DONE]":
               print(f"ttft_ms={1000 * (time.perf_counter() - start):.1f}")
               break
   PY
   ```

   Acceptance: TTFT is in the expected local range for a warm short prompt and
   no stream framing errors occur.

## Claude CLI And Headroom Verification

The expected request path is:

```text
Claude CLI -> Headroom on localhost -> vLLM on localhost
```

1. Verify Headroom is listening:

   ```bash
   curl -fsS "$HEADROOM_BASE_URL/health" || true
   lsof -nP -iTCP:8787 -sTCP:LISTEN
   ```

   Some Headroom builds may not expose `/health`; the listening socket and a
   successful Claude CLI request are the acceptance evidence.

2. Verify Headroom forwards a minimal Anthropic request:

   ```bash
   curl -fsS "$HEADROOM_BASE_URL/v1/messages" \
     -H 'Content-Type: application/json' \
     -H "x-api-key: $API_KEY" \
     -H 'anthropic-version: 2023-06-01' \
     -d @- <<JSON | jq .
   {
     "model": "$MODEL",
     "max_tokens": 32,
     "messages": [
       {"role": "user", "content": "Reply with OK only."}
     ]
   }
   JSON
   ```

   Acceptance: HTTP 200 through Headroom and the vLLM service log shows the
   corresponding request.

3. Verify Claude CLI environment:

   ```bash
   env | rg '^ANTHROPIC_(BASE_URL|MODEL|API_KEY)='
   ```

   Expected public-safe shape:

   ```text
   ANTHROPIC_BASE_URL=http://127.0.0.1:8787
   ANTHROPIC_MODEL=qwen-local
   ANTHROPIC_API_KEY=local-vllm
   ```

4. Run a Claude CLI smoke request:

   ```bash
   ANTHROPIC_BASE_URL="$HEADROOM_BASE_URL" \
   ANTHROPIC_MODEL="$MODEL" \
   ANTHROPIC_API_KEY="$API_KEY" \
   claude -p "Reply with OK only."
   ```

   Acceptance: Claude CLI returns a short response, Headroom logs one forwarded
   request, and vLLM logs one successful `/v1/messages` request.

5. Verify Headroom context reduction on a repeatable local prompt:

   ```bash
   ANTHROPIC_BASE_URL="$HEADROOM_BASE_URL" \
   ANTHROPIC_MODEL="$MODEL" \
   ANTHROPIC_API_KEY="$API_KEY" \
   HEADROOM_LOG_LEVEL=debug \
   claude -p "Summarize this placeholder repository context in one sentence."
   ```

   Acceptance: Headroom debug logs show token accounting or compression mode
   activity, and the vLLM prompt token count is lower or stable compared with a
   direct uncompressed request of the same shape. Do not publish private prompt
   text; record only sanitized token counts.

## Thinking Budget Verification

Twin Turing relies on a server-side default thinking budget to prevent runaway
Qwen-style reasoning. Verify both the startup configuration and request
behavior.

1. Confirm startup configuration:

   ```bash
   journalctl -u "$SERVICE" -b --no-pager \
     | rg -i "reasoning-config|default_thinking_token_budget|thinking.*budget|reasoning.*qwen3"
   ```

   Acceptance: the log or live arguments show `default_thinking_token_budget`,
   for example `4096`, and `--reasoning-parser qwen3`.

2. Confirm live process arguments if the log is too terse:

   ```bash
   pgrep -af "vllm serve" \
     | rg "reasoning-config|default_thinking_token_budget|reasoning-parser"
   ```

3. Send a request without a per-request budget:

   ```bash
   curl -fsS "$VLLM_BASE_URL/v1/messages" \
     -H 'Content-Type: application/json' \
     -H "x-api-key: $API_KEY" \
     -H 'anthropic-version: 2023-06-01' \
     -d @- <<JSON | tee /tmp/twin-turing-thinking-default.json | jq .
   {
     "model": "$MODEL",
     "max_tokens": 256,
     "messages": [
       {"role": "user", "content": "Think briefly, then answer: what is 19 + 23?"}
     ]
   }
   JSON
   ```

   Acceptance: the request completes and does not continue reasoning until
   `max_tokens` is exhausted. If the patched runtime emits reasoning metadata,
   confirm the default budget was applied.

4. Send a request with a smaller per-request budget:

   ```bash
   curl -fsS "$VLLM_BASE_URL/v1/messages" \
     -H 'Content-Type: application/json' \
     -H "x-api-key: $API_KEY" \
     -H 'anthropic-version: 2023-06-01' \
     -d @- <<JSON | tee /tmp/twin-turing-thinking-override.json | jq .
   {
     "model": "$MODEL",
     "max_tokens": 256,
     "thinking_token_budget": 64,
     "messages": [
       {"role": "user", "content": "Think briefly, then answer: what is 31 + 11?"}
     ]
   }
   JSON
   ```

   Acceptance: the request still completes, and behavior is no worse than the
   server default. A `thinking_token_budget` rejection means the runtime was not
   started with the expected reasoning patch or parser configuration.

5. Diagnose runaway thinking:

   ```bash
   jq -r '.. | objects | .text? // empty' /tmp/twin-turing-thinking-default.json \
     | rg -n "<think>|</think>|$"
   ```

   If responses repeatedly fill the entire `max_tokens` budget with thinking
   text, lower the server default for daily operations, for example `512` or
   `1024`, then restart and rerun this section.

## Messages Tool Use And Tool Result Verification

This check protects the Claude CLI compatibility path. It specifically catches
chat-template content-format regressions where simple `/v1/messages` requests
work but tool-use history fails.

1. Run the checked-in verifier:

   ```bash
   BASE_URL="$VLLM_BASE_URL" MODEL="$MODEL" \
     scripts/verify_messages_tool_result.sh | jq .
   ```

   Acceptance: HTTP 200. The service must accept an assistant `tool_use`
   followed by a user `tool_result` and continue the conversation.

2. Run the equivalent inline request when testing outside the repository:

   ```bash
   curl -fsS "$VLLM_BASE_URL/v1/messages" \
     -H 'Content-Type: application/json' \
     -H "x-api-key: $API_KEY" \
     -H 'anthropic-version: 2023-06-01' \
     -d @- <<JSON | jq .
   {
     "model": "$MODEL",
     "max_tokens": 100,
     "messages": [
       {"role": "user", "content": "What is 2+2?"},
       {"role": "assistant", "content": [
         {"type": "text", "text": "Let me calculate that."},
         {"type": "tool_use", "id": "toolu_123", "name": "calculator", "input": {"expression": "2+2"}}
       ]},
       {"role": "user", "content": [
         {"type": "tool_result", "tool_use_id": "toolu_123", "content": "4"}
       ]},
       {"role": "assistant", "content": "The answer is 4."},
       {"role": "user", "content": "And what is 3+3? Answer briefly."}
     ]
   }
   JSON
   ```

3. If this fails with HTTP 500, inspect the unit:

   ```bash
   systemctl cat "$SERVICE" --no-pager | rg "chat-template|tool-call|reasoning"
   journalctl -u "$SERVICE" -b --no-pager | tail -n 200
   ```

   Primary diagnosis: `--chat-template-content-format string` is missing, the
   wrong enhanced Jinja template is loaded, or `ExecStart` argument continuation
   dropped the template-related flags.

## Benchmark Run Checklist

Do not collect release benchmark numbers until all first-boot, fast-path,
API, Claude CLI, thinking-budget, and tool-result checks pass.

1. Reserve the machine:

   ```bash
   nvidia-smi
   ps -eo pid,comm,args | rg "vllm|python|cuda|benchmark" || true
   ```

   Acceptance: no unrelated GPU-heavy process is running.

2. Record immutable run metadata:

   ```bash
   export RUN_ID="$(date -u +%Y-%m-%d)-qwopus36-awq-sm75-001"
   mkdir -p "benchmarks/$RUN_ID"

   {
     date -u +"date_utc=%Y-%m-%dT%H:%M:%SZ"
     vllm --version
     python - <<'PY'
   import torch
   from importlib.metadata import version
   print("torch", torch.__version__)
   print("torch_cuda", torch.version.cuda)
   print("flashinfer-python", version("flashinfer-python"))
   PY
     nvidia-smi --query-gpu=name,driver_version,memory.total --format=csv
     systemctl cat "$SERVICE" --no-pager
   } > "benchmarks/$RUN_ID/environment.txt"
   ```

   Before publishing, sanitize `environment.txt` or summarize it into
   `summary.json`; do not commit private paths or host details.

3. Warm the service:

   ```bash
   curl -fsS "$VLLM_BASE_URL/v1/chat/completions" \
     -H 'Content-Type: application/json' \
     -d "{\"model\":\"$MODEL\",\"messages\":[{\"role\":\"user\",\"content\":\"Reply OK.\"}],\"max_tokens\":8}" \
     >/dev/null
   ```

4. Run the standard scenarios with streaming TTFT measurement:

   ```bash
   python /path/to/benchmark_client.py \
     --base-url "$VLLM_BASE_URL" \
     --model "$MODEL" \
     --endpoint /v1/messages \
     --scenario smoke \
     --prompt-tokens 128 \
     --output-tokens 32 \
     --concurrency 1 \
     --requests 3 \
     --output-jsonl "benchmarks/$RUN_ID/requests.jsonl"

   python /path/to/benchmark_client.py \
     --base-url "$VLLM_BASE_URL" \
     --model "$MODEL" \
     --endpoint /v1/messages \
     --scenario standard \
     --prompt-tokens 3600 \
     --output-tokens 128 \
     --concurrency 1 \
     --requests 3 \
     --output-jsonl "benchmarks/$RUN_ID/requests.jsonl"
   ```

   Acceptance per request: HTTP 200, expected output length, no server restart,
   and recorded TTFT, prefill throughput, decode throughput, total latency,
   finish reason, error state, prompt tokens, and output tokens.

5. Run prefix-cache A/B:

   ```bash
   python /path/to/benchmark_client.py \
     --base-url "$VLLM_BASE_URL" \
     --model "$MODEL" \
     --endpoint /v1/messages \
     --scenario prefix-cache-standard \
     --prompt-tokens 3600 \
     --output-tokens 128 \
     --repeat-shared-prefix 3 \
     --output-jsonl "benchmarks/$RUN_ID/requests.jsonl"
   ```

   Acceptance: cold and prefix-hit runs are recorded separately. Prefix-hit TTFT
   should improve materially for repeated context; if it does not, inspect
   prefix-caching logs and request-prefix stability.

6. Run the low-concurrency check for `max-num-seqs=2`:

   ```bash
   python /path/to/benchmark_client.py \
     --base-url "$VLLM_BASE_URL" \
     --model "$MODEL" \
     --endpoint /v1/messages \
     --scenario two-request-concurrency \
     --prompt-tokens 3600 \
     --output-tokens 128 \
     --concurrency 2 \
     --requests 4 \
     --output-jsonl "benchmarks/$RUN_ID/requests.jsonl"
   ```

7. Optional long-context acceptance:

   ```bash
   python /path/to/benchmark_client.py \
     --base-url "$VLLM_BASE_URL" \
     --model "$MODEL" \
     --endpoint /v1/messages \
     --scenario long-context-64k \
     --prompt-tokens 64000 \
     --output-tokens 256 \
     --concurrency 1 \
     --requests 1 \
     --output-jsonl "benchmarks/$RUN_ID/requests.jsonl"
   ```

   Acceptance: completes without OOM or service instability. Mark this pending
   unless the raw artifact has been reviewed.

8. Monitor service health during the run:

   ```bash
   watch -n 2 nvidia-smi
   journalctl -u "$SERVICE" -b -f
   ```

9. Produce sanitized benchmark artifacts:

   ```bash
   python /path/to/summarize_benchmark.py \
     --input-jsonl "benchmarks/$RUN_ID/requests.jsonl" \
     --output-summary "benchmarks/$RUN_ID/summary.json"

   jq . "benchmarks/$RUN_ID/summary.json"
   ```

   Release artifact requirements are defined in `benchmarks/README.md` and
   `docs/benchmark.md`. Do not commit raw service logs, private prompts,
   usernames, hostnames, absolute model paths, or API keys.

## Rollback Procedure

Rollback must restore the last known-good service posture without deleting
artifacts or overwriting unrelated user changes.

1. Capture the current failing state:

   ```bash
   mkdir -p /tmp/twin-turing-rollback
   systemctl status "$SERVICE" --no-pager > /tmp/twin-turing-rollback/status.before.txt || true
   systemctl cat "$SERVICE" --no-pager > /tmp/twin-turing-rollback/unit.before.txt || true
   journalctl -u "$SERVICE" -b --no-pager > /tmp/twin-turing-rollback/journal.before.txt || true
   pgrep -af "vllm serve" > /tmp/twin-turing-rollback/process.before.txt || true
   ```

2. Stop traffic before changing the runtime:

   ```bash
   # Stop Claude CLI sessions, benchmark clients, and external callers first.
   # Keep this local-only unless an operator has approved a network exposure.
   sudo systemctl stop "$SERVICE"
   ```

3. Restore the previous known-good unit from a reviewed backup:

   ```bash
   sudo cp /path/to/known-good/qwen-vllm-qwopus.service \
     /etc/systemd/system/qwen-vllm-qwopus.service
   sudo systemctl daemon-reload
   ```

   If the rollback is a Python environment or model rollback, repoint only the
   relevant placeholder values in the unit, for example `/path/to/vllm-env` or
   `/path/to/model`. Do not change auth, network binding, or public exposure as
   part of an emergency rollback unless explicitly approved.

4. Restart and verify:

   ```bash
   sudo systemctl start "$SERVICE"
   systemctl status "$SERVICE" --no-pager
   BASE_URL="$VLLM_BASE_URL" scripts/healthcheck.sh
   BASE_URL="$VLLM_BASE_URL" MODEL="$MODEL" scripts/verify_messages_tool_result.sh | jq .
   ```

5. Recheck fast-path logs:

   ```bash
   journalctl -u "$SERVICE" -b --no-pager > /tmp/twin-turing-rollback/journal.after.txt
   rg -i "awq_marlin|flashqla|prefix.*cach|chunked.*prefill|speculative|mtp|thinking.*budget|content format.*string" \
     /tmp/twin-turing-rollback/journal.after.txt
   ```

6. Record the rollback result:

   ```bash
   cat > /tmp/twin-turing-rollback/summary.txt <<'EOF'
   rollback_result: success-or-failure
   reason: placeholder
   restored_unit: /path/to/known-good/qwen-vllm-qwopus.service
   verification: healthcheck, tool_result, startup fast-path grep
   remaining_risk: placeholder
   EOF
   ```

   Keep private rollback logs out of git. Publish only sanitized findings.

## Known Failure Symptoms And Diagnosis

- Unit starts but expected flags are absent from logs.

  Likely cause: broken `ExecStart` continuation or wrong unit loaded.

  Diagnosis:

  ```bash
  systemctl cat "$SERVICE" --no-pager | cat -An
  pgrep -af "vllm serve"
  ```

  First action: remove blank continued lines, reload systemd, and restart.

- `/v1/messages` simple prompts work, but tool-use history returns HTTP 500.

  Likely cause: template content auto-detected incorrectly, wrong template, or
  missing `--chat-template-content-format string`.

  Diagnosis:

  ```bash
  BASE_URL="$VLLM_BASE_URL" MODEL="$MODEL" scripts/verify_messages_tool_result.sh
  journalctl -u "$SERVICE" -b --no-pager | tail -n 200
  ```

  First action: restore the enhanced Jinja template and
  `--chat-template-content-format string`.

- FlashInfer reports an invalid argument during prefill on SM75.

  Likely cause: FlashInfer version drift or unsupported backend selection.

  Diagnosis:

  ```bash
  python -c 'from importlib.metadata import version; print(version("flashinfer-python"))'
  journalctl -u "$SERVICE" -b --no-pager | rg -i "flashinfer|invalid argument"
  ```

  First action: reinstall the release-pinned FlashInfer version and restart.

- GDN prefill falls back or is slow.

  Likely cause: FlashQLA legacy backend is missing or not selected.

  Diagnosis:

  ```bash
  rg -i "flashqla|gdn.*prefill" /tmp/twin-turing-startup.log
  ```

  First action: use the patched vLLM tree and
  `gdn_prefill_backend=flashqla_legacy`.

- Decode throughput is roughly half of expected.

  Likely cause: MTP K=3 is missing, batch-token setting changed, prefix caching
  is disabled, or an unsupported KV path is selected.

  Diagnosis:

  ```bash
  journalctl -u "$SERVICE" -b --no-pager \
    | rg -i "mtp|8192|prefix|kv|speculative|num_speculative_tokens"
  ```

  First action: restore release fast-path settings before rerunning benchmarks.

- TTFT does not improve on repeated prompts.

  Likely cause: prefix caching is disabled or the request prefix is not stable.

  Diagnosis: compare cold vs repeated-prefix benchmark records and inspect
  prefix-cache logs.

  First action: enable prefix caching and make benchmark prefixes byte-stable.

- Claude CLI hangs or bypasses Headroom.

  Likely cause: `ANTHROPIC_BASE_URL` points at vLLM or another endpoint, or
  Headroom is not listening.

  Diagnosis:

  ```bash
  env | rg '^ANTHROPIC_'
  lsof -nP -iTCP:8787 -sTCP:LISTEN
  ```

  First action: point Claude CLI to `http://127.0.0.1:8787` and restart
  Headroom.

- Claude CLI works directly but the Headroom path fails.

  Likely cause: Headroom backend URL or mode is wrong.

  Diagnosis: check `HEADROOM_ANTHROPIC_API_URL`, Headroom logs, and a direct
  Headroom `/v1/messages` curl.

  First action: set Headroom backend URL to `http://127.0.0.1:8000`.

- Thinking output consumes the whole response.

  Likely cause: server default budget is missing, reasoning parser is missing,
  or the default is too high for the workflow.

  Diagnosis: inspect `reasoning-config`, then send default and override budget
  probes.

  First action: restore `--reasoning-parser qwen3`; lower the default budget if
  needed.

- `thinking_token_budget` is rejected.

  Likely cause: patched thinking-budget runtime is not active or reasoning
  config is missing.

  Diagnosis:

  ```bash
  vllm --version
  pgrep -af "vllm serve" | rg "reasoning"
  ```

  First action: start the patched runtime with `--reasoning-config`.

- CUDA OOM occurs during the first request.

  Likely cause: model length, GPU memory utilization, concurrency, or extra
  processes exceed local capacity.

  Diagnosis:

  ```bash
  nvidia-smi
  journalctl -u "$SERVICE" -b --no-pager | tail -n 200
  ```

  First action: stop unrelated GPU processes; lower concurrency or model length
  only after recording the deviation.

- The service enters a restart loop after model load starts.

  Likely cause: bad model path, missing template path, incompatible patched
  wheel, or CUDA library mismatch.

  Diagnosis:

  ```bash
  systemctl status "$SERVICE" --no-pager
  journalctl -u "$SERVICE" -b --no-pager | tail -n 200
  ```

  First action: fix the first missing file or import error shown in the logs.

- `/v1/responses` returns 404.

  Likely cause: the route is not enabled in this patched runtime.

  Diagnosis:

  ```bash
  curl -i "$VLLM_BASE_URL/v1/responses"
  ```

  First action: record the route as unsupported for the release if intentional;
  use `/v1/messages` for primary validation.

- Benchmark artifacts are not publishable.

  Likely cause: raw logs include private prompts, paths, hostnames, or keys.

  Diagnosis: review `benchmarks/$RUN_ID` before commit.

  First action: replace raw logs with sanitized `summary.json` and
  `requests.jsonl`.

## Completion Criteria

A Twin Turing service change is operationally verified when:

- first boot checks pass,
- startup logs prove the fast paths are active,
- API smoke tests pass,
- Claude CLI through Headroom works,
- thinking budget checks pass,
- messages `tool_use` / `tool_result` history passes,
- benchmark artifacts are sanitized and complete for the claimed result, and
- rollback has a reviewed known-good target.

Do not publish performance claims from a run that skipped any relevant
verification step.
