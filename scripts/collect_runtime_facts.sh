#!/usr/bin/env bash
set -euo pipefail

SERVICE="${SERVICE:-qwen-vllm-qwopus-0221.service}"
PYTHON_BIN="${PYTHON_BIN:-python3}"

echo "== os =="
uname -a || true
cat /etc/os-release 2>/dev/null | sed -n '1,12p' || true

echo
echo "== gpu =="
nvidia-smi --query-gpu=index,name,driver_version,memory.total --format=csv,noheader 2>/dev/null || true
nvidia-smi topo -m 2>/dev/null || true

echo
echo "== cuda =="
if command -v nvcc >/dev/null 2>&1; then
  nvcc --version
else
  echo "nvcc not found in PATH"
fi

echo
echo "== systemd service =="
systemctl cat "$SERVICE" --no-pager 2>/dev/null || true

echo
echo "== live vllm process =="
pgrep -af "vllm serve" || true

echo
echo "== python packages =="
"$PYTHON_BIN" - <<'PY'
import sys
from importlib.metadata import version, PackageNotFoundError

print("python", sys.version.replace("\n", " "))
for pkg in ["vllm", "torch", "flashinfer-python", "triton", "transformers", "accelerate", "numpy", "xformers", "flash-attn"]:
    try:
        print(pkg, version(pkg))
    except PackageNotFoundError:
        print(pkg, "not-installed")

try:
    import torch
    print("torch_cuda", torch.version.cuda)
    print("cuda_available", torch.cuda.is_available())
    print("cuda_device_count", torch.cuda.device_count())
except Exception as exc:
    print("torch_probe_error", repr(exc))
PY
