# Setup

This document is the reproducibility path for Twin Turing: dual RTX 2080 Ti
22GB cards, no NVLink, patched vLLM 0.22.x, Qwopus3.6 AWQ, Claude CLI, and
Headroom. It is written as an engineering record, not as a universal installer.

Do not publish private hostnames, private IP addresses, passwords, real API
keys, model-license tokens, or local-only paths. All paths and keys below are
examples.

## Hardware Prerequisites

The reference machine uses:

| Item | Requirement |
|---|---|
| GPU | 2 x RTX 2080 Ti 22GB |
| Architecture | NVIDIA Turing / SM75 |
| Interconnect | No NVLink expected |
| Runtime topology | Tensor parallel size 2 |
| OS | Linux host with systemd |
| Driver / CUDA | New enough for the PyTorch CUDA wheel and local toolkit |
| Storage | Enough local disk for model weights, vLLM build artifacts, and cache |

Check the GPU topology before tuning:

```bash
nvidia-smi
nvidia-smi topo -m
```

The service example assumes both cards are visible as `CUDA_VISIBLE_DEVICES=0,1`.
If the device order differs, fix that before comparing benchmark numbers.

## Source And Model Layout

This repository contains the release notes, examples, and verification scripts.
It does not contain model weights or the full patched vLLM source tree.

Expected local inputs:

- Qwopus3.6 AWQ model weights in a local directory.
- The enhanced Qwen3.6 Jinja template beside the model, or another reviewed
  template path.
- A patched vLLM 0.22.x checkout that includes the SM75 / Qwopus changes
  summarized in [docs/patch-notes.md](patch-notes.md).
- The systemd example from
  [systemd/qwen-vllm-qwopus-0221.service.example](../systemd/qwen-vllm-qwopus-0221.service.example).
- Claude CLI and Headroom environment examples from [configs/](../configs).

Keep private deployment details outside the repository. Use placeholders such as
`/path/to/Qwopus3.6-27B-v2-AWQ-4bit`, `YOUR_USER`, and `local-vllm` in public
examples.

## Python, CUDA, PyTorch, And vLLM Build Overview

Use a dedicated Python environment for the patched vLLM tree. The exact Python
minor version, CUDA toolkit, and PyTorch wheel should be recorded with any
benchmark result, because mixed CUDA/PyTorch builds are a common source of false
reproduction failures.

Example environment skeleton:

```bash
python3 -m venv ~/vllm-env-0.22.1-sm75
source ~/vllm-env-0.22.1-sm75/bin/activate
python -m pip install --upgrade pip setuptools wheel
python -m pip install ninja cmake packaging
```

Install a PyTorch build that matches the NVIDIA driver and CUDA runtime on the
host. Use the official PyTorch selector for the final command, then record the
chosen wheel tag. For example, a CUDA wheel install usually has this shape:

```bash
python -m pip install torch --index-url https://download.pytorch.org/whl/cuXXX
python - <<'PY'
import torch
print("torch", torch.__version__)
print("cuda", torch.version.cuda)
print("available", torch.cuda.is_available())
print("devices", torch.cuda.device_count())
PY
```

Build and install the patched vLLM checkout inside the same environment:

```bash
git clone <patched-vllm-repo-url> ~/src/vllm-sm75-qwopus
cd ~/src/vllm-sm75-qwopus
git checkout <patched-vllm-0.22.x-branch-or-commit>
python -m pip install -e .
vllm --version
```

For release artifacts, record:

- Upstream vLLM base tag or commit.
- Patched vLLM branch and commit.
- PyTorch version and CUDA build tag.
- NVIDIA driver version.
- `python -m pip freeze` output or a locked requirements file.

## FlashInfer Pin

The tested SM75 path pins FlashInfer to:

```text
flashinfer-python==0.6.8.post1
```

Install it after PyTorch is available and before starting vLLM:

```bash
python -m pip install --force-reinstall 'flashinfer-python==0.6.8.post1'
python - <<'PY'
from importlib.metadata import version
print(version("flashinfer-python"))
PY
```

Do not silently upgrade this package when reproducing Twin Turing numbers. Newer
FlashInfer versions may select kernels that fail during SM75 prefill on RTX
2080 Ti.

## FlashQLA Dependency

The production configuration uses the patched FlashQLA legacy GDN prefill path:

```text
--additional-config '{"gdn_prefill_backend":"flashqla_legacy"}'
```

This is not a generic upstream vLLM switch. It depends on the patched vLLM tree
containing the FlashQLA legacy backend and its build/runtime dependencies. If
the service starts without that backend, the startup logs and prefill behavior
will not match the reference setup.

At minimum, verify these before benchmarking:

- The patched vLLM checkout includes the FlashQLA legacy backend.
- vLLM imports successfully in the target virtual environment.
- Startup logs show the requested GDN prefill backend instead of a fallback.
- Long-prefill requests do not report FlashInfer invalid-argument failures.

## systemd Service Example

Start from the checked-in example:

```bash
sudo cp systemd/qwen-vllm-qwopus-0221.service.example \
  /etc/systemd/system/qwen-vllm-qwopus.service
sudo systemctl edit --full qwen-vllm-qwopus.service
```

Replace only local placeholders:

- `YOUR_USER` and `YOUR_GROUP`.
- Virtualenv path.
- Model path.
- Chat-template path.
- Host and port, if not using local-only serving.
- Served model name, if not using `qwen-local`.

Important settings carried by the example:

- `CUDA_VISIBLE_DEVICES=0,1`
- `VLLM_USE_FLASHINFER_SAMPLER=1`
- `VLLM_QWOPUS_MTP_BF16_DRAFT=1`
- `VLLM_SM75_SPEC_SYNC_MODE=nosync`
- `--tensor-parallel-size 2`
- `--quantization awq_marlin`
- `--enable-chunked-prefill`
- `--enable-prefix-caching`
- `--speculative-config '{"method":"mtp","num_speculative_tokens":3}'`
- `--chat-template-content-format string`
- `--reasoning-config` with a default thinking budget

Keep the continued `ExecStart` command tight. A blank or whitespace-only line in
the middle of a backslash-continued command can drop all following vLLM
arguments.

Apply and watch the service:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now qwen-vllm-qwopus.service
systemctl status qwen-vllm-qwopus.service --no-pager
journalctl -u qwen-vllm-qwopus.service -f
```

## Claude CLI And Headroom Environment

Headroom sits between Claude CLI and the local vLLM-compatible API:

```text
Claude CLI -> Headroom -> local vLLM
```

Use the checked-in examples as public-safe templates:

- [configs/headroom.env.example](../configs/headroom.env.example)
- [configs/claude-cli.env.example](../configs/claude-cli.env.example)

The examples intentionally point at localhost and use `local-vllm` as a dummy
key. For a private deployment, keep the real environment file outside the
repository or in an ignored local path.

Minimal shape:

```bash
# Headroom listens locally and forwards to vLLM.
HEADROOM_LISTEN=http://127.0.0.1:8787
HEADROOM_ANTHROPIC_API_URL=http://127.0.0.1:8000

# Claude CLI points at Headroom.
ANTHROPIC_BASE_URL=http://127.0.0.1:8787
ANTHROPIC_MODEL=qwen-local
ANTHROPIC_API_KEY=local-vllm
```

If exposing the stack beyond localhost, add an explicit auth and network review
before publishing any configuration.

## Verification Steps

Run the checks from the same shell environment that will be used for service
operations.

1. Confirm the service is alive:

   ```bash
   BASE_URL=http://127.0.0.1:8000 scripts/healthcheck.sh
   ```

2. Confirm OpenAI-compatible chat:

   ```bash
   curl -fsS http://127.0.0.1:8000/v1/chat/completions \
     -H 'Content-Type: application/json' \
     -d '{
       "model": "qwen-local",
       "messages": [{"role": "user", "content": "Reply with OK only."}],
       "max_tokens": 8
     }'
   ```

3. Confirm Anthropic-compatible messages with tool-use history:

   ```bash
   BASE_URL=http://127.0.0.1:8000 MODEL=qwen-local \
     scripts/verify_messages_tool_result.sh
   ```

4. Inspect startup logs for the expected fast-path settings:

   ```bash
   journalctl -u qwen-vllm-qwopus.service --no-pager | tail -n 200
   ```

   Look for the configured model path, tensor parallel size 2, AWQ Marlin,
   FlashInfer, FlashQLA legacy GDN prefill, prefix caching, chunked prefill,
   MTP K=3, `chat-template-content-format string`, and the default thinking
   budget.

5. Record the environment with the benchmark:

   ```bash
   nvidia-smi
   python - <<'PY'
   import torch
   from importlib.metadata import version
   print("torch", torch.__version__)
   print("torch cuda", torch.version.cuda)
   print("flashinfer-python", version("flashinfer-python"))
   PY
   vllm --version
   ```

If any of these checks fail, fix the environment before collecting benchmark
numbers. The most common reproduction mistakes are a missing `ExecStart`
argument after a bad line continuation, a FlashInfer version drift, a missing
FlashQLA backend, or a chat template rendered with the wrong content format.

## Public Release Checklist

Before publishing setup material:

- Replace all private IP addresses and hostnames with localhost or placeholders.
- Replace real API keys with `local-vllm` or another obvious dummy value.
- Replace user-specific paths with `/path/to/...` or `YOUR_USER`.
- Confirm model weights and private logs are not committed.
- Confirm the enhanced Jinja template source and license are credited in
  [docs/references.md](references.md).
- Re-run the verification steps after editing public examples.
