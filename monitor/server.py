#!/usr/bin/env python3
import json
import os
import re
import shlex
import subprocess
import time
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path


ROOT = Path(__file__).resolve().parent
VLLM_ORIGIN = os.environ.get("VLLM_ORIGIN", "http://127.0.0.1:8000")
VLLM_BASE = os.environ.get("VLLM_BASE", f"{VLLM_ORIGIN}/v1")
VLLM_API_KEY = os.environ.get("VLLM_API_KEY", "local-vllm")
MODEL = os.environ.get("VLLM_MODEL", "")
HOST = os.environ.get("QWEN_PANEL_HOST", "127.0.0.1")
PORT = int(os.environ.get("QWEN_PANEL_PORT", "8088"))
ENABLE_RELOAD = os.environ.get("QWEN_PANEL_ENABLE_RELOAD", "false").lower() in ("1", "true", "yes", "on")
RELOAD_COMMAND = os.environ.get("QWEN_PANEL_RELOAD_COMMAND", "")
EXPOSE_MODEL_ROOT = os.environ.get("QWEN_PANEL_EXPOSE_MODEL_ROOT", "false").lower() in ("1", "true", "yes", "on")
EXPOSE_JOURNAL = os.environ.get("QWEN_PANEL_EXPOSE_JOURNAL", "true").lower() in ("1", "true", "yes", "on")
CPU_SAMPLE = None
try:
    GPU_ALIASES = json.loads(os.environ.get("QWEN_PANEL_GPU_ALIASES_JSON", "{}"))
    if not isinstance(GPU_ALIASES, dict):
        GPU_ALIASES = {}
except Exception:
    GPU_ALIASES = {}
STATUS_CACHE_TTL = 1
STATUS_CACHE = {"ts": 0.0, "payload": None}
METRIC_HISTORY = []
LAST_REQUEST_SUMMARY = None
METRIC_WINDOW_SECONDS = 300
METRIC_HISTORY_MAX = 180
METRIC_ROLLING_SECONDS = 5.0
LAST_GPU_ERROR = ""
ACTIVE_ENDPOINT_CACHE = {"origin": None, "base": None, "ts": 0.0}
LAUNCHER_STATE_FILE = Path(os.environ.get("VLLM_LAUNCHER_STATE_FILE", "/opt/vllm-2080ti/run-logs/start-manager.state"))
VLLM_SERVICE_CANDIDATES = [
    item.strip()
    for item in os.environ.get(
        "VLLM_SERVICE_CANDIDATES",
        "qwen-vllm-qwopus.service,qwen-vllm-35b.service,qwen-vllm-27b.service,qwen-vllm.service",
    ).split(",")
    if item.strip()
]
PANEL_SERVICE_NAME = os.environ.get("QWEN_PANEL_SERVICE_NAME", "qwen-panel.service")


def run(cmd, timeout=5):
    try:
        return subprocess.check_output(cmd, text=True, stderr=subprocess.DEVNULL, timeout=timeout)
    except Exception:
        return ""


def active_vllm_service():
    for service in VLLM_SERVICE_CANDIDATES:
        state = run(["systemctl", "is-active", service], timeout=2).strip()
        if state == "active":
            return service
    for service in VLLM_SERVICE_CANDIDATES:
        state = run(["systemctl", "is-enabled", service], timeout=2).strip()
        if state == "enabled":
            return service
    return VLLM_SERVICE_CANDIDATES[0]


def parse_shell_value(raw):
    raw = str(raw or "").strip()
    if len(raw) >= 2 and raw[0] == raw[-1] and raw[0] in ("'", '"'):
        raw = raw[1:-1]
    return raw.replace("\\,", ",").replace("\\=", "=")


def systemctl_show(service, *keys):
    cmd = ["systemctl", "show", service]
    for key in keys:
        cmd.extend(["-p", key])
    result = {}
    for line in run(cmd, timeout=3).splitlines():
        if "=" not in line:
            continue
        key, value = line.split("=", 1)
        result[key] = value
    return result


def launcher_state():
    if not LAUNCHER_STATE_FILE.exists():
        return {}
    result = {}
    try:
        for line in LAUNCHER_STATE_FILE.read_text().splitlines():
            if "=" not in line:
                continue
            key, value = line.split("=", 1)
            result[key.strip()] = parse_shell_value(value)
    except Exception:
        return {}
    return result


def pid_alive(pid_value):
    pid = str(pid_value or "").strip()
    return bool(pid) and Path(f"/proc/{pid}").exists()


def launcher_runtime():
    state = launcher_state()
    service_name = active_vllm_service()
    service_props = systemctl_show(service_name, "MainPID", "FragmentPath")
    pid_file = state.get("LAST_PID_FILE", "")
    log_file = state.get("LAST_LOG_FILE", "")
    state_pid = ""
    if pid_file:
        state_pid = read_text(pid_file).strip()
    if not state_pid and state.get("LAST_PID"):
        state_pid = state.get("LAST_PID")
    service_pid = service_props.get("MainPID", "").strip()
    pid = state_pid if pid_alive(state_pid) else service_pid
    origin = state.get("LAST_API_LOCAL", "").removesuffix("/v1")
    if not origin:
        origin = VLLM_ORIGIN.rstrip("/")
    base = f"{origin}/v1"
    state_source = "launcher" if pid_alive(state_pid) else "systemd"
    served_name = state.get("SERVED_NAME", "") or MODEL or "qwen-local"
    mode = state.get("MODE", "")
    profile = state.get("PROFILE", "")
    if state_source == "systemd":
        mode = mode or "systemd"
        profile = f"systemd:{service_name}"
        log_file = ""
    return {
        "state": state,
        "pid": pid,
        "pid_alive": pid_alive(pid),
        "log_file": log_file,
        "origin": origin,
        "base": base,
        "served_name": served_name,
        "mode": mode,
        "profile": profile,
        "service_name": service_name,
        "unit_file": service_props.get("FragmentPath", ""),
        "state_source": state_source,
    }


def num(value):
    try:
        return float(value)
    except Exception:
        return 0.0


def mib(value):
    return round(num(value), 1)


def gpu_status():
    global LAST_GPU_ERROR
    subsystem_map = gpu_subsystems()
    out = run([
        "nvidia-smi",
        "--query-gpu=index,name,driver_version,temperature.gpu,power.draw,power.limit,fan.speed,"
        "memory.used,memory.total,utilization.gpu,utilization.memory,"
        "pcie.link.gen.current,pcie.link.width.current",
        "--format=csv,noheader,nounits",
    ])
    if not out.strip():
        LAST_GPU_ERROR = "nvidia-smi 不可用，可能是 NVML / 驱动版本不一致"
        return []

    gpus = []
    for line in out.splitlines():
        parts = [p.strip() for p in line.split(",")]
        if len(parts) != 13:
            continue
        used = num(parts[7])
        total = num(parts[8])
        power = num(parts[4])
        limit = num(parts[5])
        index = int(num(parts[0]))
        bus_id = gpu_bus_id_by_index(index)
        subsystem_id = subsystem_map.get(bus_id, {}).get("subsystem_id", "")
        gpus.append({
            "index": index,
            "name": parts[1],
            "alias": GPU_ALIASES.get(subsystem_id, ""),
            "bus_id": bus_id,
            "driver": parts[2],
            "temperature_c": num(parts[3]),
            "power_w": round(power, 1),
            "power_limit_w": round(limit, 1),
            "power_percent": round(power / limit * 100, 1) if limit else 0,
            "fan_percent": None if parts[6] == "N/A" else num(parts[6]),
            "memory_used_mib": used,
            "memory_total_mib": total,
            "memory_percent": round(used / total * 100, 1) if total else 0,
            "gpu_util_percent": num(parts[9]),
            "mem_util_percent": num(parts[10]),
            "pcie_gen": parts[11],
            "pcie_width": parts[12],
        })
    LAST_GPU_ERROR = "" if gpus else "未从 nvidia-smi 读到 GPU 数据"
    return gpus


def gpu_bus_id_by_index(index):
    out = run([
        "nvidia-smi",
        f"--query-gpu=pci.bus_id",
        "--format=csv,noheader",
        "-i",
        str(index),
    ])
    bus = out.strip().splitlines()[0].strip() if out.strip() else ""
    if not bus:
        return ""
    return bus.removeprefix("00000000:").lower()


def gpu_subsystems():
    mapping = {}
    out = run(["lspci", "-nn"])
    current_bus = ""
    for line in out.splitlines():
        if "VGA compatible controller" not in line or "NVIDIA" not in line:
            continue
        bus = line.split()[0].lower()
        current_bus = bus
        detail = run(["lspci", "-nnvv", "-s", bus], timeout=3)
        vendor = ""
        subsystem_id = ""
        for detail_line in detail.splitlines():
            detail_line = detail_line.strip()
            if detail_line.startswith("Subsystem:"):
                vendor = detail_line.removeprefix("Subsystem:").strip()
                match = re.search(r"\[([0-9a-fA-F]{4}:[0-9a-fA-F]{4})\]$", detail_line)
                if match:
                    subsystem_id = match.group(1).lower()
                break
        mapping[current_bus] = {"vendor": vendor, "subsystem_id": subsystem_id}
    return mapping


def memory_status():
    values = {}
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            key, raw = line.split(":", 1)
            values[key] = float(raw.strip().split()[0]) / 1024
    except Exception:
        return {}
    total = values.get("MemTotal", 0)
    available = values.get("MemAvailable", 0)
    used = max(0, total - available)
    return {
        "used_mib": round(used, 1),
        "total_mib": round(total, 1),
        "available_mib": round(available, 1),
        "used_percent": round(used / total * 100, 1) if total else 0,
    }


def status_band(value, warn, hot):
    if value is None:
        return "missing"
    if value >= hot:
        return "hot"
    if value >= warn:
        return "warn"
    return "ok"


def read_text(path):
    try:
        return Path(path).read_text().strip()
    except Exception:
        return ""


def sensor_key(chip, name):
    chip_part = str(chip or "").strip().lower()
    name_part = str(name or "").strip().lower()
    return f"{chip_part}::{name_part}"


def read_cpu_times():
    try:
        fields = Path("/proc/stat").read_text().splitlines()[0].split()[1:]
        values = [int(x) for x in fields]
    except Exception:
        return None
    idle = values[3] + (values[4] if len(values) > 4 else 0)
    return {"total": sum(values), "idle": idle}


def cpu_status():
    global CPU_SAMPLE
    current = read_cpu_times()
    usage = None
    if current and CPU_SAMPLE:
        total_delta = current["total"] - CPU_SAMPLE["total"]
        idle_delta = current["idle"] - CPU_SAMPLE["idle"]
        if total_delta > 0:
            usage = round((1 - idle_delta / total_delta) * 100, 1)
    if current:
        CPU_SAMPLE = current

    try:
        load1, load5, load15 = os.getloadavg()
    except Exception:
        load1 = load5 = load15 = 0.0
    cores = os.cpu_count() or 1
    return {
        "usage_percent": usage,
        "usage_status": status_band(usage, 55, 85),
        "load_avg": {"1m": round(load1, 2), "5m": round(load5, 2), "15m": round(load15, 2)},
        "load_per_core_percent": round(load1 / cores * 100, 1),
        "cores_logical": cores,
    }


def swap_status():
    values = {}
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            key, raw = line.split(":", 1)
            values[key] = float(raw.strip().split()[0]) / 1024
    except Exception:
        return {}
    total = values.get("SwapTotal", 0)
    free = values.get("SwapFree", 0)
    used = max(0, total - free)
    return {
        "used_mib": round(used, 1),
        "total_mib": round(total, 1),
        "used_percent": round(used / total * 100, 1) if total else 0,
    }


def disk_status():
    try:
        stats = os.statvfs("/")
        total = stats.f_blocks * stats.f_frsize
        available = stats.f_bavail * stats.f_frsize
    except Exception:
        return {}
    used = max(0, total - available)
    return {
        "mount": "/",
        "used_gib": round(used / 1024 ** 3, 1),
        "total_gib": round(total / 1024 ** 3, 1),
        "used_percent": round(used / total * 100, 1) if total else 0,
    }


def hwmon_status():
    fans = []
    temps = []
    for hwmon in sorted(Path("/sys/class/hwmon").glob("hwmon*")):
        chip = read_text(hwmon / "name") or hwmon.name
        for fan_input in sorted(hwmon.glob("fan*_input")):
            idx = re.search(r"fan(\d+)_input", fan_input.name)
            number = idx.group(1) if idx else ""
            label = read_text(hwmon / f"fan{number}_label") or f"{chip} fan{number}"
            rpm_raw = read_text(fan_input)
            rpm = int(num(rpm_raw)) if rpm_raw else None
            fans.append({
                "key": sensor_key(chip, label),
                "name": label,
                "chip": chip,
                "rpm": rpm,
                "status": "missing" if rpm is None or rpm == 0 else "ok",
                "source": str(fan_input),
            })
        for temp_input in sorted(hwmon.glob("temp*_input")):
            idx = re.search(r"temp(\d+)_input", temp_input.name)
            number = idx.group(1) if idx else ""
            label = read_text(hwmon / f"temp{number}_label") or f"{chip} temp{number}"
            raw = read_text(temp_input)
            celsius = round(num(raw) / 1000, 1) if raw else None
            available = celsius is not None and -20 < celsius < 125 and celsius != 0
            temps.append({
                "key": sensor_key(chip, label),
                "name": label,
                "chip": chip,
                "celsius": celsius if available else None,
                "status": status_band(celsius if available else None, 70, 85),
                "available": available,
                "source": str(temp_input),
            })

    # Prefer useful, valid thermal readings; keep one stable record per chip+name key.
    seen = set()
    filtered_temps = []
    for temp in temps:
        key = temp["key"]
        if temp["available"] and key not in seen:
            seen.add(key)
            filtered_temps.append(temp)

    fans_by_key = {fan["key"]: fan for fan in fans}
    temperatures_by_key = {temp["key"]: temp for temp in filtered_temps}
    return {
        "fans": fans,
        "fans_by_key": fans_by_key,
        "temperatures": filtered_temps,
        "temperatures_by_key": temperatures_by_key,
    }


def host_status():
    memory = memory_status()
    if memory:
        memory["status"] = status_band(memory.get("used_percent"), 70, 90)
    return {
        "cpu": cpu_status(),
        "memory": memory,
        "disk": disk_status(),
        "sensors": hwmon_status(),
        "collected_at": time.time(),
    }


def vllm_models(origin=None, base=None):
    if not origin or not base:
        origin, base = active_endpoint()
    try:
        with urllib.request.urlopen(f"{base}/models", timeout=2) as resp:
            return json.loads(resp.read().decode())
    except Exception as exc:
        return {"error": str(exc)}


def endpoint_candidates():
    candidates = []
    runtime = launcher_runtime()
    for origin in (
        runtime.get("origin", ""),
        VLLM_ORIGIN,
        VLLM_BASE.removesuffix("/v1"),
        "http://127.0.0.1:8000",
    ):
        origin = origin.rstrip("/")
        if origin and origin not in candidates:
            candidates.append(origin)
    return candidates


def active_endpoint():
    cache = ACTIVE_ENDPOINT_CACHE
    if cache["origin"] is not None:
        try:
            with urllib.request.urlopen(f"{cache['origin']}/v1/models", timeout=0.3) as resp:
                if resp.status < 500:
                    return cache["origin"], cache["base"]
        except Exception:
            pass
    for origin in endpoint_candidates():
        try:
            with urllib.request.urlopen(f"{origin}/v1/models", timeout=0.3) as resp:
                if resp.status < 500:
                    base = f"{origin}/v1"
                    cache["origin"] = origin
                    cache["base"] = base
                    cache["ts"] = time.time()
                    return origin, base
        except Exception:
            continue
    cache["origin"] = None
    cache["base"] = None
    return VLLM_ORIGIN.rstrip("/"), VLLM_BASE.rstrip("/")


def current_model_id(models=None):
    if MODEL:
        return MODEL
    models = models or vllm_models()
    data = models.get("data") if isinstance(models, dict) else None
    if data:
        return data[0].get("id", "")
    return ""


def current_model_root(models=None):
    models = models or vllm_models()
    data = models.get("data") if isinstance(models, dict) else None
    if data:
        root = data[0].get("root", "")
        if root and not EXPOSE_MODEL_ROOT:
            return Path(str(root)).name
        return root
    return ""


def current_model_display(models=None):
    root = current_model_root(models)
    if root:
        return Path(root).name
    return current_model_id(models)


METRIC_RE = re.compile(r"^([a-zA-Z_:][a-zA-Z0-9_:]*)(?:\{([^}]*)\})?\s+([-+eE0-9.]+)$")


def parse_labels(raw):
    labels = {}
    if not raw:
        return labels
    for part in re.finditer(r'(\w+)="([^"]*)"', raw):
        labels[part.group(1)] = part.group(2)
    return labels


def parse_metrics(text):
    gauges = {}
    labelled = {}
    hist = {}
    raw = []
    runtime = "unknown"
    for line in text.splitlines():
        if not line or line.startswith("#") or "_created" in line:
            continue
        match = METRIC_RE.match(line)
        if not match:
            continue
        name, labels_raw, value_raw = match.groups()
        value = num(value_raw)
        labels = parse_labels(labels_raw)
        if name.startswith("vllm:"):
            runtime = "vLLM"
            short = name.removeprefix("vllm:")
        else:
            short = name
        raw.append(line)

        if short.endswith("_sum"):
            base = short[:-4]
            hist.setdefault(base, {})["sum"] = value
        elif short.endswith("_count"):
            base = short[:-6]
            hist.setdefault(base, {})["count"] = value
        elif short.endswith("_bucket"):
            continue
        elif labels:
            labelled.setdefault(short, []).append({"labels": labels, "value": value})
        else:
            gauges[short] = value
    return {"runtime": runtime, "gauges": gauges, "labelled": labelled, "hist": hist, "raw": raw}


def hist_avg(parsed, key):
    item = parsed["hist"].get(key) or {}
    count = item.get("count", 0)
    total = item.get("sum", 0)
    return round(total / count, 4) if count else None


def labelled_value(parsed, key, label_name, label_value):
    for item in parsed["labelled"].get(key, []):
        if item["labels"].get(label_name) == label_value:
            return item["value"]
    return 0.0


def metric_total(parsed, key):
    if not isinstance(parsed, dict):
        return 0.0
    gauges = parsed.get("gauges")
    if isinstance(gauges, dict) and key in gauges:
        return gauges[key]
    if key in parsed and isinstance(parsed.get(key), (int, float)):
        return parsed[key]
    labelled = parsed.get("labelled")
    if isinstance(labelled, dict):
        return sum(item["value"] for item in labelled.get(key, []))
    return 0.0


def build_metric_totals(parsed):
    decode_avg = hist_avg(parsed, "request_decode_time_seconds")
    prefill_avg = hist_avg(parsed, "request_prefill_time_seconds")
    ttft_avg = hist_avg(parsed, "time_to_first_token_seconds")
    tpot_avg = hist_avg(parsed, "request_time_per_output_token_seconds")
    itl_avg = hist_avg(parsed, "inter_token_latency_seconds")

    return {
        "running": metric_total(parsed, "num_requests_running"),
        "waiting": metric_total(parsed, "num_requests_waiting"),
        "kv_cache_percent": round(metric_total(parsed, "kv_cache_usage_perc") * 100, 2),
        "preemptions": metric_total(parsed, "num_preemptions_total"),
        "prompt_tokens_total": metric_total(parsed, "prompt_tokens_total"),
        "generation_tokens_total": metric_total(parsed, "generation_tokens_total"),
        "prompt_cache_hit_tokens": metric_total(parsed, "prompt_tokens_cached_total"),
        "prompt_local_compute_tokens": labelled_value(parsed, "prompt_tokens_by_source_total", "source", "local_compute"),
        "prompt_local_cache_hit_tokens": labelled_value(parsed, "prompt_tokens_by_source_total", "source", "local_cache_hit"),
        "requests_stop": labelled_value(parsed, "request_success_total", "finished_reason", "stop"),
        "requests_length": labelled_value(parsed, "request_success_total", "finished_reason", "length"),
        "requests_error": labelled_value(parsed, "request_success_total", "finished_reason", "error"),
        "avg_prompt_tokens": hist_avg(parsed, "request_prompt_tokens"),
        "avg_generation_tokens": hist_avg(parsed, "request_generation_tokens"),
        "avg_ttft_sec": ttft_avg,
        "avg_prefill_sec": prefill_avg,
        "avg_decode_sec": decode_avg,
        "avg_e2e_sec": hist_avg(parsed, "e2e_request_latency_seconds"),
        "avg_queue_sec": hist_avg(parsed, "request_queue_time_seconds"),
        "avg_inference_sec": hist_avg(parsed, "request_inference_time_seconds"),
        "avg_time_per_output_token_sec": tpot_avg,
        "avg_inter_token_latency_sec": itl_avg,
        "avg_decode_tokens_per_sec": round(1 / tpot_avg, 2) if tpot_avg else None,
        "avg_inter_token_tokens_per_sec": round(1 / itl_avg, 2) if itl_avg else None,
        "request_count": (parsed["hist"].get("e2e_request_latency_seconds") or {}).get("count", 0),
    }


def diff_metric_value(current, previous, key):
    return max(0.0, num(current.get(key, 0)) - num(previous.get(key, 0)))


def diff_labelled_value(current, previous, key, label_name, label_value):
    cur = labelled_value(current, key, label_name, label_value)
    prev = labelled_value(previous, key, label_name, label_value)
    return max(0.0, cur - prev)


def diff_hist_metric(current, previous, key):
    cur = (current or {}).get(key) or {}
    prev = (previous or {}).get(key) or {}
    cur_sum = num(cur.get("sum", 0))
    cur_count = num(cur.get("count", 0))
    prev_sum = num(prev.get("sum", 0))
    prev_count = num(prev.get("count", 0))
    return {
        "sum": max(0.0, cur_sum - prev_sum),
        "count": max(0.0, cur_count - prev_count),
    }


def select_metric_baseline(history, window_seconds=METRIC_ROLLING_SECONDS):
    if len(history) < 2:
        return None

    current_ts = num(history[-1].get("ts", 0))
    cutoff = current_ts - window_seconds
    candidates = history[:-1]
    return min(candidates, key=lambda item: abs(num(item.get("ts", 0)) - cutoff))


def build_metric_window(history):
    global LAST_REQUEST_SUMMARY
    current = history[-1] if history else {}
    parsed = current.get("parsed") or {}
    totals = current.get("totals") or {}
    baseline = select_metric_baseline(history)
    if not baseline:
        summary = {
            "window_seconds": 0.0,
            "running": metric_total(parsed, "num_requests_running"),
            "waiting": metric_total(parsed, "num_requests_waiting"),
            "kv_cache_percent": round(metric_total(parsed, "kv_cache_usage_perc") * 100, 2),
            "preemptions": 0.0,
            "prompt_tokens_total": 0.0,
            "generation_tokens_total": 0.0,
            "prompt_cache_hit_tokens": 0.0,
            "prompt_local_compute_tokens": 0.0,
            "prompt_local_cache_hit_tokens": 0.0,
            "requests_stop": 0.0,
            "requests_length": 0.0,
            "requests_error": 0.0,
            "avg_prompt_tokens": 0.0,
            "avg_generation_tokens": 0.0,
            "avg_ttft_sec": 0.0,
            "avg_prefill_sec": 0.0,
            "avg_decode_sec": 0.0,
            "avg_e2e_sec": 0.0,
            "avg_queue_sec": 0.0,
            "avg_inference_sec": 0.0,
            "avg_time_per_output_token_sec": 0.0,
            "avg_inter_token_latency_sec": 0.0,
            "avg_decode_tokens_per_sec": 0.0,
            "avg_inter_token_tokens_per_sec": 0.0,
            "live_generation_tokens_per_sec": 0.0,
            "live_prompt_tokens_per_sec": 0.0,
            "request_count": num(totals.get("request_count", 0.0)),
        }
        if LAST_REQUEST_SUMMARY:
            summary.update(LAST_REQUEST_SUMMARY)
            summary.update({
                "running": metric_total(parsed, "num_requests_running"),
                "waiting": metric_total(parsed, "num_requests_waiting"),
                "kv_cache_percent": round(metric_total(parsed, "kv_cache_usage_perc") * 100, 2),
            })
        return summary

    previous = baseline.get("parsed") or {}
    previous_totals = baseline.get("totals") or {}
    prompt_hist = diff_hist_metric(parsed.get("hist", {}), previous.get("hist", {}), "request_prompt_tokens")
    generation_hist = diff_hist_metric(parsed.get("hist", {}), previous.get("hist", {}), "request_generation_tokens")
    ttft_hist = diff_hist_metric(parsed.get("hist", {}), previous.get("hist", {}), "time_to_first_token_seconds")
    prefill_hist = diff_hist_metric(parsed.get("hist", {}), previous.get("hist", {}), "request_prefill_time_seconds")
    decode_hist = diff_hist_metric(parsed.get("hist", {}), previous.get("hist", {}), "request_decode_time_seconds")
    e2e_hist = diff_hist_metric(parsed.get("hist", {}), previous.get("hist", {}), "e2e_request_latency_seconds")
    queue_hist = diff_hist_metric(parsed.get("hist", {}), previous.get("hist", {}), "request_queue_time_seconds")
    inference_hist = diff_hist_metric(parsed.get("hist", {}), previous.get("hist", {}), "request_inference_time_seconds")
    tpot_hist = diff_hist_metric(parsed.get("hist", {}), previous.get("hist", {}), "request_time_per_output_token_seconds")
    itl_hist = diff_hist_metric(parsed.get("hist", {}), previous.get("hist", {}), "inter_token_latency_seconds")

    current_totals = {
        "preemptions": metric_total(totals, "preemptions"),
        "prompt_tokens_total": metric_total(totals, "prompt_tokens_total"),
        "generation_tokens_total": metric_total(totals, "generation_tokens_total"),
        "prompt_cache_hit_tokens": metric_total(totals, "prompt_cache_hit_tokens"),
        "prompt_local_compute_tokens": metric_total(totals, "prompt_local_compute_tokens"),
        "prompt_local_cache_hit_tokens": metric_total(totals, "prompt_local_cache_hit_tokens"),
        "requests_stop": metric_total(totals, "requests_stop"),
        "requests_length": metric_total(totals, "requests_length"),
        "requests_error": metric_total(totals, "requests_error"),
    }
    previous_window_totals = {
        "preemptions": metric_total(previous_totals, "preemptions"),
        "prompt_tokens_total": metric_total(previous_totals, "prompt_tokens_total"),
        "generation_tokens_total": metric_total(previous_totals, "generation_tokens_total"),
        "prompt_cache_hit_tokens": metric_total(previous_totals, "prompt_cache_hit_tokens"),
        "prompt_local_compute_tokens": metric_total(previous_totals, "prompt_local_compute_tokens"),
        "prompt_local_cache_hit_tokens": metric_total(previous_totals, "prompt_local_cache_hit_tokens"),
        "requests_stop": metric_total(previous_totals, "requests_stop"),
        "requests_length": metric_total(previous_totals, "requests_length"),
        "requests_error": metric_total(previous_totals, "requests_error"),
    }

    elapsed_seconds = max(0.001, num(current.get("ts", 0)) - num(baseline.get("ts", 0)))
    deltas = {
        key: max(0.0, current_totals[key] - previous_window_totals[key])
        for key in current_totals
    }
    live_generation_tokens_per_sec = round(deltas["generation_tokens_total"] / elapsed_seconds, 2)
    live_prompt_tokens_per_sec = round(deltas["prompt_tokens_total"] / elapsed_seconds, 2)

    request_count = e2e_hist["count"]
    completed_count = max(0.0, request_count)
    avg_prompt_tokens = round(prompt_hist["sum"] / prompt_hist["count"], 1) if prompt_hist["count"] else 0.0
    avg_generation_tokens = round(generation_hist["sum"] / generation_hist["count"], 1) if generation_hist["count"] else 0.0
    avg_ttft_sec = round(ttft_hist["sum"] / ttft_hist["count"], 4) if ttft_hist["count"] else 0.0
    avg_prefill_sec = round(prefill_hist["sum"] / prefill_hist["count"], 4) if prefill_hist["count"] else 0.0
    avg_decode_sec = round(decode_hist["sum"] / decode_hist["count"], 4) if decode_hist["count"] else 0.0
    avg_e2e_sec = round(e2e_hist["sum"] / e2e_hist["count"], 4) if e2e_hist["count"] else 0.0
    avg_queue_sec = round(queue_hist["sum"] / queue_hist["count"], 4) if queue_hist["count"] else 0.0
    avg_inference_sec = round(inference_hist["sum"] / inference_hist["count"], 4) if inference_hist["count"] else 0.0
    avg_tpot = round(tpot_hist["sum"] / tpot_hist["count"], 4) if tpot_hist["count"] else 0.0
    avg_itl = round(itl_hist["sum"] / itl_hist["count"], 4) if itl_hist["count"] else 0.0
    decode_tokens_per_sec = round(1 / avg_tpot, 2) if avg_tpot else live_generation_tokens_per_sec

    summary = {
        "window_seconds": round(elapsed_seconds, 1),
        "running": metric_total(parsed, "num_requests_running"),
        "waiting": metric_total(parsed, "num_requests_waiting"),
        "kv_cache_percent": round(metric_total(parsed, "kv_cache_usage_perc") * 100, 2),
        "preemptions": deltas["preemptions"],
        "prompt_tokens_total": avg_prompt_tokens,
        "generation_tokens_total": avg_generation_tokens,
        "prompt_cache_hit_tokens": round(deltas["prompt_cache_hit_tokens"] / completed_count, 1) if completed_count else 0.0,
        "prompt_local_compute_tokens": round(deltas["prompt_local_compute_tokens"] / completed_count, 1) if completed_count else 0.0,
        "prompt_local_cache_hit_tokens": round(deltas["prompt_local_cache_hit_tokens"] / completed_count, 1) if completed_count else 0.0,
        "requests_stop": deltas["requests_stop"],
        "requests_length": deltas["requests_length"],
        "requests_error": deltas["requests_error"],
        "avg_prompt_tokens": avg_prompt_tokens,
        "avg_generation_tokens": avg_generation_tokens,
        "avg_ttft_sec": avg_ttft_sec,
        "avg_prefill_sec": avg_prefill_sec,
        "avg_decode_sec": avg_decode_sec,
        "avg_e2e_sec": avg_e2e_sec,
        "avg_queue_sec": avg_queue_sec,
        "avg_inference_sec": avg_inference_sec,
        "avg_time_per_output_token_sec": avg_tpot,
        "avg_inter_token_latency_sec": avg_itl,
        "avg_decode_tokens_per_sec": decode_tokens_per_sec,
        "live_generation_tokens_per_sec": live_generation_tokens_per_sec,
        "live_prompt_tokens_per_sec": live_prompt_tokens_per_sec,
        "avg_inter_token_tokens_per_sec": round(1 / avg_itl, 2) if avg_itl else 0.0,
        "request_count": request_count,
    }
    if completed_count:
        LAST_REQUEST_SUMMARY = dict(summary)
    elif LAST_REQUEST_SUMMARY:
        summary.update(LAST_REQUEST_SUMMARY)
        summary.update({
            "running": metric_total(parsed, "num_requests_running"),
            "waiting": metric_total(parsed, "num_requests_waiting"),
            "kv_cache_percent": round(metric_total(parsed, "kv_cache_usage_perc") * 100, 2),
            "live_generation_tokens_per_sec": live_generation_tokens_per_sec,
            "live_prompt_tokens_per_sec": live_prompt_tokens_per_sec,
            "window_seconds": round(elapsed_seconds, 1),
        })
    return summary


def vllm_metrics(origin=None):
    if not origin:
        origin, _base = active_endpoint()
    try:
        with urllib.request.urlopen(f"{origin}/metrics", timeout=2) as resp:
            text = resp.read().decode()
    except Exception as exc:
        return {"error": str(exc)}

    parsed = parse_metrics(text)
    totals = build_metric_totals(parsed)
    now = time.time()
    METRIC_HISTORY.append({"ts": now, "parsed": parsed, "totals": totals})
    cutoff = now - METRIC_WINDOW_SECONDS
    METRIC_HISTORY[:] = [item for item in METRIC_HISTORY if item["ts"] >= cutoff][-METRIC_HISTORY_MAX:]
    realtime = build_metric_window(METRIC_HISTORY)

    journal_for_logs = fetch_vllm_journal(10)
    important = recent_vllm_logs(lines=journal_for_logs)

    return {"runtime": "vLLM", "summary": realtime, "totals": totals, "hist": parsed["hist"], "important": important[:240]}


def service_args():
    service_name = active_vllm_service()
    out = run(["systemctl", "cat", service_name], timeout=3)
    env = []
    exec_start = ""
    for line in out.splitlines():
        if line.startswith("Environment="):
            env.append(line.removeprefix("Environment="))
        elif line.startswith("ExecStart="):
            exec_start = line.removeprefix("ExecStart=")
    return {"name": service_name, "environment": env, "exec_start": exec_start}


def service_status():
    service_name = active_vllm_service()
    active = run(["systemctl", "is-active", service_name], timeout=2).strip()
    panel = run(["systemctl", "is-active", PANEL_SERVICE_NAME], timeout=2).strip()
    runtime = launcher_runtime()
    if runtime["pid_alive"]:
        return {
            "vllm": "active",
            "vllm_name": runtime.get("served_name") or "launcher-managed-vllm",
            "panel": panel or "unknown",
            "manager": runtime.get("state_source", "launcher"),
            "pid": runtime["pid"],
            "mode": runtime.get("mode", ""),
            "profile": runtime.get("profile", ""),
            "log_file": runtime.get("log_file", ""),
        }
    return {
        "vllm": active or "unknown",
        "vllm_name": service_name,
        "panel": panel or "unknown",
        "manager": "systemd",
    }


def chain_status(models=None):
    origin, base = active_endpoint()
    backend_ok = not isinstance(models, dict) or "error" not in models
    return {
        "backend_origin": origin,
        "backend_base": base,
        "backend_model": current_model_id(models) if backend_ok else "",
        "backend_ok": backend_ok,
        "backend_error": models.get("error", "") if isinstance(models, dict) else "",
        "model_root": current_model_root(models),
    }



def fetch_vllm_journal(minutes=15, line_count=400):
    """Fetch a recent tail of the vLLM journal once, return raw line list."""
    runtime = launcher_runtime()
    if runtime["pid_alive"] and runtime["log_file"] and Path(runtime["log_file"]).exists():
        try:
            lines = Path(runtime["log_file"]).read_text(errors="replace").splitlines()
            return [line.strip() for line in lines[-line_count:] if line.strip()]
        except Exception:
            pass
    service_name = active_vllm_service()
    out = run([
        "journalctl", "-u", service_name, "-n", str(line_count),
        "--no-pager", "-l",
    ], timeout=4)
    return [line.strip() for line in out.splitlines() if line.strip()]

def recent_vllm_errors(lines=None):
    if lines is None:
        lines = fetch_vllm_journal(15)
    result = []
    for line in lines:
        if any(s in line for s in ("ERROR", "maximum context", "Internal Server Error", "VLLMValidationError")):
            result.append(line)
    return result[-30:]


def recent_vllm_logs(lines=None):
    if lines is None:
        lines = fetch_vllm_journal(10)
    result = []
    for line in lines:
        if any(token in line for token in (
            "Starting to load model",
            "Loading weights took",
            "Loading drafter model",
            "Model loading took",
            "torch.compile took",
            "Directly load the compiled graph",
            "No available shared memory broadcast block found",
            "WARN",
            "ERROR",
            "Traceback",
        )):
            result.append(line)
    return result[-80:]


def recent_vllm_journal(lines=None, limit=200):
    if lines is None:
        lines = fetch_vllm_journal(15)
    return lines[-limit:]


def vllm_startup_status(ready=None, lines=None):
    service_name = active_vllm_service()
    runtime = launcher_runtime()
    if lines is None:
        lines = fetch_vllm_journal(15)
    recent = lines[-120:]

    api_ready = False if ready is None else bool(ready)
    phase = "服务未就绪"
    detail = "正在等待 vLLM API 可用"
    progress = 8

    if api_ready:
        phase = "API 已就绪"
        detail = "8000 端口已监听，可接收请求"
        progress = 100

    for line in recent:
        if runtime["pid_alive"] and runtime.get("profile"):
            phase = "服务已拉起"
            if runtime.get("state_source") == "systemd":
                detail = f"systemd 已启动 {runtime.get('service_name') or 'vLLM'}"
            else:
                detail = f"launcher 已启动 {runtime.get('served_name') or 'vLLM'}，模式 {runtime.get('mode') or 'unknown'}"
            progress = max(progress, 18)
        if f"Started {service_name}" in line:
            phase = "服务已拉起"
            detail = "systemd 已启动 vLLM 服务"
            progress = max(progress, 18)
        if "Starting to load model" in line:
            phase = "正在加载主模型权重"
            detail = "主模型权重正在装入双卡显存"
            progress = max(progress, 36)
        if "Loading weights took" in line:
            phase = "主模型权重已载入"
            detail = "基础权重已加载完成，继续初始化后续组件"
            progress = max(progress, 54)
        if "Loading drafter model" in line:
            phase = "正在加载草稿模型"
            detail = "MTP drafter 正在初始化"
            progress = max(progress, 66)
        if "Model loading took" in line:
            phase = "正在初始化缓存"
            detail = "模型已装入，正在准备编码缓存和执行环境"
            progress = max(progress, 78)
        if "torch.compile took" in line or "Directly load the compiled graph" in line:
            phase = "正在加载编译缓存"
            detail = "torch.compile 缓存已命中，正在做最后准备"
            progress = max(progress, 90)
        if "No available shared memory broadcast block found" in line:
            phase = "正在收尾初始化"
            detail = "共享内存广播仍在等待，服务接近可用"
            progress = max(progress, 94)

    return {
        "ready": api_ready,
        "phase": phase,
        "detail": detail,
        "progress_percent": progress,
        "recent": recent[-12:],
    }


def probe_request():
    origin, base = active_endpoint()
    model = current_model_id()
    before = vllm_metrics().get("totals", {})
    prompt = "\n".join([
        "请用中文回答：状态探测。",
        "下面这段长前缀会被重复发送，用来观察 vLLM 的 prompt cache 命中情况。",
        "请保持回答简短，只返回一句话，不要解释。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
        "重复前缀：缓存命中率应该跟随真实复用变化。",
    ])

    def send_probe():
        req = {
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
            "max_tokens": 64,
            "temperature": 0.2,
            "top_p": 0.9,
            "stream": False,
        }
        data = json.dumps(req).encode()
        http_req = urllib.request.Request(
            f"{base}/chat/completions",
            data=data,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {VLLM_API_KEY}"},
        )
        started = time.time()
        with urllib.request.urlopen(http_req, timeout=30) as resp:
            result = json.loads(resp.read().decode())
        return result, time.time() - started

    result, elapsed = send_probe()
    after = vllm_metrics().get("totals", {})
    usage = result.get("usage", {})
    out_tokens = usage.get("completion_tokens") or 0
    in_tokens = usage.get("prompt_tokens") or 0
    answer = result.get("choices", [{}])[0].get("message", {}).get("content", "")
    reasoning = result.get("choices", [{}])[0].get("message", {}).get("reasoning_content", "")
    return {
        "endpoint": origin,
        "elapsed_sec": round(elapsed, 3),
        "prompt_tokens": in_tokens,
        "output_tokens": out_tokens,
        "wall_tokens_per_sec": round(out_tokens / elapsed, 2) if elapsed and out_tokens else None,
        "answer": answer,
        "reasoning_preview": reasoning[:500],
        "metric_delta": {
            "prompt_tokens": after.get("prompt_tokens_total", 0) - before.get("prompt_tokens_total", 0),
            "generation_tokens": after.get("generation_tokens_total", 0) - before.get("generation_tokens_total", 0),
            "requests": after.get("request_count", 0) - before.get("request_count", 0),
        },
        "gpus": gpu_status(),
    }



def purge_kv_cache():
    """Attempt to purge KV cache via vLLM internal endpoint."""
    origin, base = active_endpoint()
    try:
        req = urllib.request.Request(f"{origin}/v1/abort", data=b'{}', method="POST")
        req.add_header("Content-Type", "application/json")
        with urllib.request.urlopen(req, timeout=5) as resp:
            result = json.loads(resp.read().decode())
        return {"status": "ok", "detail": "KV cache purge requested", "result": result}
    except Exception as e:
        try:
            with urllib.request.urlopen(f"{origin}/metrics", timeout=3) as resp:
                resp.read()
            return {"status": "partial", "detail": f"abort endpoint unavailable, metrics refreshed. Original error: {e}"}
        except Exception:
            return {"status": "error", "detail": str(e)}


def reload_model():
    """Restart vLLM service to reload model."""
    if not ENABLE_RELOAD:
        return {
            "status": "disabled",
            "detail": "Model reload is disabled. Set QWEN_PANEL_ENABLE_RELOAD=true and configure sudoers or QWEN_PANEL_RELOAD_COMMAND to enable it.",
        }
    service_name = active_vllm_service()
    try:
        cmd = shlex.split(RELOAD_COMMAND) if RELOAD_COMMAND else ["sudo", "-n", "systemctl", "restart", service_name]
        result = subprocess.run(
            cmd,
            capture_output=True,
            timeout=10,
        )
        if result.returncode == 0:
            return {"status": "ok", "detail": f"Restarted {service_name}"}
        else:
            return {"status": "error", "detail": result.stderr.decode(errors="replace")}
    except Exception as e:
        return {"status": "error", "detail": str(e)}

def build_status_payload():
    origin, base = active_endpoint()
    models = vllm_models(origin, base)
    metrics = vllm_metrics(origin)
    gpus = gpu_status()
    ready = not isinstance(models, dict) or "error" not in models
    chain = chain_status(models)
    journal_lines = fetch_vllm_journal(15) if EXPOSE_JOURNAL else []
    return {
        "time": time.strftime("%Y-%m-%d %H:%M:%S"),
        "epoch": time.time(),
        "model": current_model_id(models),
        "model_display": current_model_display(models),
        "model_root": current_model_root(models),
        "runtime": metrics.get("runtime", "unknown"),
        "vllm_origin": origin,
        "vllm_base": base,
        "services": service_status(),
        "vllm": models,
        "gpus": gpus,
        "gpu_error": LAST_GPU_ERROR,
        "memory": memory_status(),
        "host": host_status(),
        "chain": chain,
        "startup": vllm_startup_status(ready=ready, lines=journal_lines),
        "journal_recent": recent_vllm_journal(lines=journal_lines, limit=200) if EXPOSE_JOURNAL else [],
        "metrics": metrics,
        "errors": recent_vllm_errors(lines=journal_lines),
    }


def get_status_payload():
    now = time.time()
    payload = STATUS_CACHE.get("payload")
    cached_at = STATUS_CACHE.get("ts", 0.0)
    if payload is not None and now - cached_at < STATUS_CACHE_TTL:
        return payload

    payload = build_status_payload()
    STATUS_CACHE["ts"] = now
    STATUS_CACHE["payload"] = payload
    return payload


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        message = format % args
        if '"GET /api/status HTTP/1.1" 200' in message:
            return
        if '"GET / HTTP/1.1" 200' in message:
            return
        if '"GET /assets/' in message and ' 200 ' in message:
            return
        super().log_message(format, *args)

    def send_json(self, payload, status=200):
        body = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()

    def do_GET(self):
        if self.path == "/api/status":
            self.send_json(get_status_payload())
            return
        return super().do_GET()

    def do_POST(self):
        if self.path == "/api/probe":
            try:
                self.send_json(probe_request())
            except urllib.error.HTTPError as exc:
                self.send_json({"error": exc.read().decode(errors="replace")}, exc.code)
            except Exception as exc:
                self.send_json({"error": str(exc)}, 500)
        elif self.path == "/api/purge-kv-cache":
            try:
                result = purge_kv_cache()
                self.send_json(result)
            except Exception as exc:
                self.send_json({"error": str(exc)}, 500)
        elif self.path == "/api/reload-model":
            try:
                result = reload_model()
                self.send_json(result)
            except Exception as exc:
                self.send_json({"error": str(exc)}, 500)
        else:
            self.send_error(404)


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"vLLM monitor listening on http://{HOST}:{PORT}")
    server.serve_forever()
