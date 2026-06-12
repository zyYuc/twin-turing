/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  EnvironmentalTelemetry,
  FanSpeeds,
  GpuTelemetry,
  HistoryPoint,
  ModelConfig,
  ServerLog,
  FanReadingByKey,
  TemperatureReadingByKey,
} from './types';

export interface ApiStatus {
  time: string;
  epoch: number;
  model: string;
  model_display: string;
  model_root: string;
  runtime: string;
  vllm_origin: string;
  vllm_base: string;
  services: {
    vllm: string;
    vllm_name: string;
    panel: string;
  };
  vllm: {
    object?: string;
    data?: Array<{
      id: string;
      root?: string;
      max_model_len?: number;
    }>;
  };
  gpus: Array<{
    index: number;
    name: string;
    alias?: string;
    bus_id: string;
    temperature_c: number;
    power_w: number;
    power_limit_w: number;
    fan_percent: number | null;
    memory_used_mib: number;
    memory_total_mib: number;
    memory_percent: number;
    gpu_util_percent: number;
    pcie_gen: string;
    pcie_width: string;
  }>;
  gpu_error?: string;
  memory?: { used_mib: number; total_mib: number; available_mib: number; used_percent: number; status?: string };
  host?: {
    cpu?: {
      usage_percent?: number;
      load_avg?: { '1m': number; '5m': number; '15m': number };
      load_per_core_percent?: number;
      cores_logical?: number;
    };
    memory?: { used_mib: number; total_mib: number; available_mib: number; used_percent: number; status?: string };
    swap?: { used_mib: number; total_mib: number; used_percent: number };
    disk?: { mount: string; used_gib: number; total_gib: number; used_percent: number };
    sensors?: {
      fans?: Array<{ name: string; rpm: number | null; status: string }>;
      temperatures?: Array<{ name: string; celsius: number | null; status: string }>;
      fans_by_key?: Record<string, FanReadingByKey>;
      temperatures_by_key?: Record<string, TemperatureReadingByKey>;
    };
    collected_at?: number;
  };
  startup?: { ready: boolean; phase: string; detail: string; progress_percent: number; recent?: string[] };
  journal_recent?: string[];
  metrics?: {
    summary?: {
      running?: number;
      waiting?: number;
      kv_cache_percent?: number;
      prompt_tokens_total?: number;
      generation_tokens_total?: number;
      prompt_cache_hit_tokens?: number;
      avg_prompt_tokens?: number;
      avg_generation_tokens?: number;
      avg_ttft_sec?: number;
      avg_prefill_sec?: number;
      avg_decode_sec?: number;
      avg_e2e_sec?: number;
      avg_queue_sec?: number;
      avg_inference_sec?: number;
      avg_time_per_output_token_sec?: number;
      avg_inter_token_latency_sec?: number;
      avg_decode_tokens_per_sec?: number;
      avg_inter_token_tokens_per_sec?: number;
      request_count?: number;
    };
    important?: string[];
  };
  errors?: string[];
}

export interface MonitorSnapshot {
  activeModel: ModelConfig;
  telemetry: {
    gpu0: GpuTelemetry;
    gpu1: GpuTelemetry;
    env: EnvironmentalTelemetry;
    fans: FanSpeeds;
    tokensPerSec: number;
    promptTokensCached: number;
    promptTokensTotal: number;
    promptCacheHitTokens: number;
    requestGenerationTokens: number;
    requestPromptTokens: number;
    requestPrefillKvComputedTokens: number;
    e2eRequestLatencySeconds: number;
    timeToFirstTokenSeconds: number;
    interTokenLatencySeconds: number;
    requestQueueTimeSeconds: number;
    requestPrefillTimeSeconds: number;
    requestDecodeTimeSeconds: number;
    requestInferenceTimeSeconds: number;
    requestTimePerOutputTokenSeconds: number;
    kvCacheUsagePerc: number;
    numRequestsRunning: number;
    numRequestsWaiting: number;
  };
  logs: ServerLog[];
  historyPoint: HistoryPoint;
  nodeHealth: 'Healthy' | 'Loading' | 'Error';
  modelLoadProgress: number;
}

function classifyLogType(line: string): ServerLog['type'] {
  const lower = line.toLowerCase();
  if (
    lower.includes('error') ||
    lower.includes('traceback') ||
    lower.includes('exception') ||
    lower.includes('failed')
  ) {
    return 'error';
  }
  if (lower.includes('warn') || lower.includes('warning')) {
    return 'warn';
  }
  return 'info';
}

export const API_BASE = ((import.meta as any).env?.VITE_PANEL_API_BASE as string | undefined) || '';

export async function fetchStatus(): Promise<ApiStatus> {
  const res = await fetch(`${API_BASE || ''}/api/status`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`status ${res.status}`);
  }
  return res.json();
}

export async function probeModel(): Promise<{ answer?: string; elapsed_sec?: number; error?: string }> {
  const res = await fetch(`${API_BASE || ''}/api/probe`, { method: 'POST', cache: 'no-store' });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error || `probe ${res.status}`);
  return json;
}

export async function purgeKvCache(): Promise<{ status: string; detail: string }> {
  const res = await fetch(`${API_BASE || ''}/api/purge-kv-cache`, { method: 'POST', cache: 'no-store' });
  return res.json();
}

export async function reloadModel(): Promise<{ status: string; detail: string }> {
  const res = await fetch(`${API_BASE || ''}/api/reload-model`, { method: 'POST', cache: 'no-store' });
  return res.json();
}

function fanPercent(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(v)) return 0;
  return Math.round(v);
}

function tempByKey(
  tempsByKey: Record<string, TemperatureReadingByKey> | undefined,
  key: string,
  fallbackName?: string,
  temps?: Array<{ name: string; celsius: number | null; status: string }>,
) {
  const direct = tempsByKey?.[key];
  if (direct && direct.celsius !== null && direct.celsius !== undefined) return direct.celsius;
  const hit = fallbackName ? temps?.find((t) => t.name.toLowerCase().includes(fallbackName.toLowerCase())) : undefined;
  return hit?.celsius ?? 0;
}

function fanByKey(
  fansByKey: Record<string, FanReadingByKey> | undefined,
  key: string,
  fallbackName?: string,
  fans?: Array<{ name: string; rpm: number | null; status: string }>,
) {
  const direct = fansByKey?.[key];
  if (direct && direct.rpm !== null && direct.rpm !== undefined) return direct.rpm;
  const hit = fallbackName ? fans?.find((f) => f.name.toLowerCase().includes(fallbackName.toLowerCase())) : undefined;
  return hit?.rpm ?? 0;
}

export function statusToSnapshot(status: ApiStatus, previous?: HistoryPoint): MonitorSnapshot {
  const g0 = status.gpus?.[0];
  const g1 = status.gpus?.[1] || g0;
  const temps = status.host?.sensors?.temperatures || [];
  const fans = status.host?.sensors?.fans || [];
  const tempsByKey = status.host?.sensors?.temperatures_by_key;
  const fansByKey = status.host?.sensors?.fans_by_key;
  const summary = status.metrics?.summary || {};

  const activeModel: ModelConfig = {
    id: status.model || 'qwen-local',
    name: status.model_display || status.model || 'qwen-local',
    size: status.vllm?.data?.[0]?.max_model_len ? `${status.vllm.data[0].max_model_len.toLocaleString()} ctx` : 'live',
    type: 'dense',
    contextLength: status.vllm?.data?.[0]?.max_model_len || 128000,
    recommendedTP: (status.gpus?.length || 0) >= 2 ? 2 : 1,
    vramBase: Math.round((g0?.memory_used_mib || 0) / 1024),
  };

  const gpu0: GpuTelemetry = {
    id: 0,
    name: `${g0?.alias || g0?.name || 'GPU 0'} · GPU 0`,
    pcie: `PCIe Gen${g0?.pcie_gen || '?'} ×${g0?.pcie_width || '?'}`,
    busId: g0?.bus_id || '',
    temp: Math.round(g0?.temperature_c || 0),
    tempMax: 90,
    coreUtil: Math.round(g0?.gpu_util_percent || 0),
    vramAlloc: parseFloat(((g0?.memory_used_mib || 0) / 1024).toFixed(1)),
    vramTotal: parseFloat(((g0?.memory_total_mib || 1) / 1024).toFixed(1)),
    powerDraw: Math.round(g0?.power_w || 0),
    powerMax: Math.round(g0?.power_limit_w || 0),
    fanSpeed: fanPercent(g0?.fan_percent),
  };

  const gpu1: GpuTelemetry = {
    id: 1,
    name: `${g1?.alias || g1?.name || 'GPU 1'} · GPU 1`,
    pcie: `PCIe Gen${g1?.pcie_gen || '?'} ×${g1?.pcie_width || '?'}`,
    busId: g1?.bus_id || '',
    temp: Math.round(g1?.temperature_c || 0),
    tempMax: 90,
    coreUtil: Math.round(g1?.gpu_util_percent || 0),
    vramAlloc: parseFloat(((g1?.memory_used_mib || 0) / 1024).toFixed(1)),
    vramTotal: parseFloat(((g1?.memory_total_mib || 1) / 1024).toFixed(1)),
    powerDraw: Math.round(g1?.power_w || 0),
    powerMax: Math.round(g1?.power_limit_w || 0),
    fanSpeed: fanPercent(g1?.fan_percent),
  };

  const env: EnvironmentalTelemetry = {
    cpuPackage: Math.round(tempByKey(tempsByKey, 'k10temp::tctl', 'tctl', temps) || 0),
    cpuCore: Math.round(tempByKey(tempsByKey, 'k10temp::tccd1', 'tccd1', temps) || 0),
    gpuCore: Math.round(g0?.temperature_c || 0),
    gpuHotspot: Math.round(g0?.temperature_c || 0),
    nvmeBoot: Math.round(tempByKey(tempsByKey, 'nvme::composite', 'composite', temps) || 0),
    nvmeStorage: Math.round(tempByKey(tempsByKey, 'nvme::sensor 1', 'sensor 1', temps) || 0),
    vrmZone: Math.round(tempByKey(tempsByKey, 'nvme::sensor 2', 'sensor 2', temps) || 0),
    chipset: Math.round(tempByKey(tempsByKey, 'asusec::chipset', 'chipset', temps) || 0),
    motherboard: Math.round(tempByKey(tempsByKey, 'asusec::motherboard', 'motherboard', temps) || 0),
  };

  const fanItems = fans.slice(0, 8);
  const fan = (idx: number) => fanPercent(fanItems[idx]?.rpm);
  const fanSpeeds: FanSpeeds = {
    cpuFan: fanByKey(fansByKey, 'nct6798::nct6798 fan2', 'fan2', fans),
    caseFan3a: fanByKey(fansByKey, 'nct6798::nct6798 fan1', 'fan1', fans),
    caseFan3b: fanByKey(fansByKey, 'nct6798::nct6798 fan3', 'fan3', fans),
    caseFan4: fanByKey(fansByKey, 'nct6798::nct6798 fan4', 'fan4', fans),
    x570Fan: fanByKey(fansByKey, 'asusec::chipset', 'chipset', fans),
    gpuFan: fanPercent(g0?.fan_percent),
  };

  const point: HistoryPoint = {
    time: status.time,
    gpu0Util: gpu0.coreUtil,
    gpu1Util: gpu1.coreUtil,
    gpu0Temp: gpu0.temp,
    gpu1Temp: gpu1.temp,
    gpu0Vram: gpu0.vramAlloc,
    gpu1Vram: gpu1.vramAlloc,
    gpu0Power: gpu0.powerDraw,
    gpu1Power: gpu1.powerDraw,
    tokensPerSec: summary.avg_decode_tokens_per_sec || 0,
    kvCacheOccupancy: summary.kv_cache_percent || 0,
    promptTokensCached: summary.prompt_cache_hit_tokens || 0,
    promptTokensTotal: summary.prompt_tokens_total || 0,
    promptCacheHitTokens: summary.prompt_cache_hit_tokens || 0,
    requestGenerationTokens: summary.avg_generation_tokens || 0,
    requestPromptTokens: summary.avg_prompt_tokens || 0,
    requestPrefillKvComputedTokens: summary.avg_prompt_tokens || 0,
    e2eRequestLatencySeconds: summary.avg_e2e_sec || 0,
    timeToFirstTokenSeconds: summary.avg_ttft_sec || 0,
    interTokenLatencySeconds: summary.avg_inter_token_latency_sec || 0,
    requestQueueTimeSeconds: summary.avg_queue_sec || 0,
    requestPrefillTimeSeconds: summary.avg_prefill_sec || 0,
    requestDecodeTimeSeconds: summary.avg_decode_sec || 0,
    requestInferenceTimeSeconds: summary.avg_inference_sec || 0,
    requestTimePerOutputTokenSeconds: summary.avg_time_per_output_token_sec || 0,
    kvCacheUsagePerc: summary.kv_cache_percent || 0,
    numRequestsRunning: summary.running || 0,
    numRequestsWaiting: summary.waiting || 0,
  };

  const logs: ServerLog[] = [];
  const seenMessages = new Set<string>();
  const pushLog = (entry: ServerLog) => {
    const dedupeKey = `${entry.source}:${entry.message}`;
    if (seenMessages.has(dedupeKey)) return;
    seenMessages.add(dedupeKey);
    logs.push(entry);
  };

  if (status.startup) {
    pushLog({
      id: `startup-${status.epoch}`,
      timestamp: status.time,
      type: status.startup.ready ? 'info' : 'warn',
      message: `${status.startup.phase} - ${status.startup.detail}`,
      source: 'engine',
    });
  }

  const journalRecent = (status.journal_recent || []).slice(-160);
  if (journalRecent.length > 0) {
    journalRecent.forEach((line, idx) => {
      pushLog({
        id: `journal-${status.epoch}-${idx}`,
        timestamp: status.time,
        type: classifyLogType(line),
        message: line,
        source: 'engine',
      });
    });
  } else {
    (status.startup?.recent || []).slice(-12).forEach((line, idx) => {
      pushLog({
        id: `recent-${status.epoch}-${idx}-${line.slice(0, 32)}`,
        timestamp: status.time,
        type: classifyLogType(line),
        message: line,
        source: 'engine',
      });
    });
    (status.errors || []).slice(-8).forEach((line, idx) => {
      pushLog({
        id: `err-${status.epoch}-${idx}`,
        timestamp: status.time,
        type: 'error',
        message: line,
        source: 'engine',
      });
    });
    (status.metrics?.important || []).slice(-12).forEach((line, idx) => {
      pushLog({
        id: `metric-${status.epoch}-${idx}`,
        timestamp: status.time,
        type: classifyLogType(line),
        message: line,
        source: 'metrics',
      });
    });
  }

  return {
    activeModel,
    telemetry: { ...point, gpu0, gpu1, env, fans: fanSpeeds },
    logs,
    historyPoint: point,
    nodeHealth: (status.startup?.ready === true || status.services?.vllm === 'active') ? 'Healthy' : 'Loading',
    modelLoadProgress: status.startup?.progress_percent || 0,
  };
}
