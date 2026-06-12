/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ModelConfig, GpuTelemetry, EnvironmentalTelemetry, FanSpeeds, ServerLog, HistoryPoint } from './types';

// Random user prompt generators for simulation logs
const PROMPTS = [
  'Summarize the primary mechanism of black hole radiation.',
  'Analyze the structural advantages of transformer architectures over RNNs.',
  'Generate a highly optimized Rust implementation of a lock-free queue.',
  'Translate the following dialogue into elegant classical Chinese poetry.',
  'Calculate the vector projection of a given tensor array in numpy.',
  'Explain the difference between FlashAttention-2 and standard attention.',
  'Run MTP speculative decoding on the local Qwen3-family model.',
  'Evaluate token compression ratios of Byte-Pair Encoding vs WordPiece.',
  'Optimize CUDA kernel grid dimensions for massive matrix transposed multiplication.',
];

const AGENT_RESPONSES = [
  'Decoded 128 prompt tokens | Generates 512 tokens | Latency: 485ms',
  'Decoded 1024 prompt tokens | Generates 256 tokens | Latency: 320ms',
  'Decoded 512 prompt tokens | Generates 1500 tokens | Latency: 1120ms',
  'Decoded 64 prompt tokens | Generates 100 tokens | Latency: 110ms',
  'Decoded 4096 prompt tokens | Generates 512 tokens | Latency: 2200ms',
];

export function generateRandomLog(activeModel: ModelConfig): ServerLog {
  const time = new Date().toLocaleTimeString('en-US', { hour12: false });
  const rand = Math.random();
  let message = '';
  let type: 'info' | 'warn' | 'error' = 'info';
  let source: 'engine' | 'metrics' | 'api' = 'api';

  if (rand < 0.4) {
    // API request log
    const randPrompt = PROMPTS[Math.floor(Math.random() * PROMPTS.length)];
    const stats = AGENT_RESPONSES[Math.floor(Math.random() * AGENT_RESPONSES.length)];
    const isError = Math.random() < 0.02; // 2% error rate if extreme
    if (isError) {
      message = `ERROR: API endpoint /v1/chat/completions failed. Client connection closed prematurely.`;
      type = 'error';
    } else {
      message = `INFO: 127.0.0.1 - "POST /v1/chat/completions" 200 - Query: "${randPrompt.substring(0, 40)}..." - ${stats}`;
    }
  } else if (rand < 0.7) {
    // Engine decoding metrics
    const tps = Math.floor(25 + Math.random() * 80);
    message = `vllm.engine: Active requests batch: ${Math.floor(Math.random() * 8) + 1} | Throughput: ${tps} tokens/s | KV cache occupied: ${Math.floor(35 + Math.random() * 40)}%`;
    source = 'engine';
  } else if (rand < 0.9) {
    // Metrics updates
    const tempGpu0 = 60 + Math.floor(Math.random() * 15);
    const kvCache = 50 + Math.floor(Math.random() * 45);
    if (kvCache > 85) {
      message = `WARN: High KV cache utilization (${kvCache}%). Pre-empting sequence decoding to avoid OOM.`;
      type = 'warn';
      source = 'metrics';
    } else {
      message = `vllm.metrics: GPU 0 temp currently at ${tempGpu0}°C, vram utility is fully stable.`;
      source = 'metrics';
    }
  } else {
    // General system state logs
    message = `vllm.engine: scheduler state - running: ${Math.floor(Math.random() * 4)+1} swapped: 0 pending: ${Math.floor(Math.random() * 5)}`;
    source = 'engine';
  }

  return {
    id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
    timestamp: time,
    type,
    message,
    source,
  };
}

// Keep temperature state in a simple state simulation between updates
export function simulateTelemetry(
  activeModel: ModelConfig,
  requestRate: number, // 0 - 20
  complexity: number, // 0 - 100
  benchmarking: boolean,
  fanPolicy: 'auto' | 'manual',
  manualFanSpeed: number, // 0 - 100
  prevGpu0Temp: number = 72,
  prevGpu1Temp: number = 45
): {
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
} {
  // Cores
  let gpu0Util = 1 + Math.random() * 2;
  let gpu1Util = 1 + Math.random() * 2;

  if (benchmarking) {
    gpu0Util = 98 + Math.random() * 2;
    gpu1Util = 98 + Math.random() * 2;
  } else if (requestRate > 0) {
    const totalLoad = Math.min((requestRate / 20) * 85 + (complexity / 100) * 15, 100);
    if (activeModel.recommendedTP === 1) {
      gpu0Util = Math.max(12, totalLoad);
      gpu1Util = 2 + Math.random() * 2; // idle
    } else {
      gpu0Util = Math.max(12, totalLoad * 0.95 + Math.random() * 4);
      gpu1Util = Math.max(11, totalLoad * 0.92 + Math.random() * 4);
    }
  }

  gpu0Util = Math.min(Math.max(gpu0Util, 0), 100);
  gpu1Util = Math.min(Math.max(gpu1Util, 0), 100);

  // VRAM allocations
  let gpu0Alloc = 1.1; // background baseline
  let gpu1Alloc = 1.2;

  const dynamicCache = (complexity / 100) * 6.5 + (requestRate / 20) * 1.5;

  if (activeModel.recommendedTP === 1) {
    gpu0Alloc = activeModel.vramBase + dynamicCache;
    gpu1Alloc = 1.2 + Math.random() * 0.2; // idle background
  } else {
    // Split model across TP=2
    const splitBase = activeModel.vramBase / 2;
    gpu0Alloc = splitBase + dynamicCache * 0.5 + 0.8;
    gpu1Alloc = splitBase + dynamicCache * 0.5 + 0.6;
  }

  // Cap at 24GB
  gpu0Alloc = Math.min(gpu0Alloc, 23.8);
  gpu1Alloc = Math.min(gpu1Alloc, 23.8);

  // Power Draw
  const basePower0 = 25;
  const basePower1 = 28;
  const maxPower = 450;
  
  let gpu0Power = basePower0 + (gpu0Util / 100) * (maxPower - basePower0) * 0.9;
  let gpu1Power = basePower1 + (gpu1Util / 100) * (maxPower - basePower1) * 0.9;
  
  if (gpu0Util > 90) gpu0Power = maxPower * 0.85 + Math.random() * 40;
  if (gpu1Util > 90) gpu1Power = maxPower * 0.82 + Math.random() * 40;

  gpu0Power = Math.min(Math.max(gpu0Power, basePower0), maxPower);
  gpu1Power = Math.min(Math.max(gpu1Power, basePower1), maxPower);

  // Fan curves
  let fanSpeed0 = manualFanSpeed;
  let fanSpeed1 = manualFanSpeed;

  if (fanPolicy === 'auto') {
    // Speed dynamic response to current temperatures
    fanSpeed0 = Math.max(30, Math.min(100, Math.round((prevGpu0Temp - 40) * 2)));
    fanSpeed1 = Math.max(30, Math.min(100, Math.round((prevGpu1Temp - 40) * 1.8)));
  }

  // Integrate temperature over time (towards target equilibrium)
  // Target temp is function of core util and power draw
  const targetTemp0 = 35 + (gpu0Power / maxPower) * 45 - (fanSpeed0 / 100) * 12;
  const targetTemp1 = 35 + (gpu1Power / maxPower) * 45 - (fanSpeed1 / 100) * 12;

  // Temperature smoothing factor (inertia)
  const dt = 0.2; // time step inertia
  const nextTemp0 = prevGpu0Temp + (targetTemp0 - prevGpu0Temp) * dt;
  const nextTemp1 = prevGpu1Temp + (targetTemp1 - prevGpu1Temp) * dt;

  const finalTemp0 = Math.min(Math.max(Math.round(nextTemp0 + (Math.random() * 0.6 - 0.3)), 30), 95);
  const finalTemp1 = Math.min(Math.max(Math.round(nextTemp1 + (Math.random() * 0.6 - 0.3)), 30), 95);

  const gpu0: GpuTelemetry = {
    id: 0,
    name: 'NVIDIA RTX 2080 Ti · GPU 0',
    pcie: 'PCIe Gen4 ×16',
    busId: '0000:01:00.0',
    temp: finalTemp0,
    tempMax: 90,
    coreUtil: Math.round(gpu0Util),
    vramAlloc: parseFloat(gpu0Alloc.toFixed(1)),
    vramTotal: 22,
    powerDraw: Math.round(gpu0Power),
    powerMax: 300,
    fanSpeed: Math.round(fanSpeed0),
  };

  const gpu1: GpuTelemetry = {
    id: 1,
    name: 'NVIDIA RTX 2080 Ti · GPU 1',
    pcie: 'PCIe Gen4 ×16',
    busId: '0000:02:00.0',
    temp: finalTemp1,
    tempMax: 90,
    coreUtil: Math.round(gpu1Util),
    vramAlloc: parseFloat(gpu1Alloc.toFixed(1)),
    vramTotal: 22,
    powerDraw: Math.round(gpu1Power),
    powerMax: 300,
    fanSpeed: Math.round(fanSpeed1),
  };

  // Environmental Sensors
  const systemHeatFactor = (gpu0.powerDraw + gpu1.powerDraw) / 900;
  
  const env: EnvironmentalTelemetry = {
    cpuPackage: Math.min(Math.round(38 + systemHeatFactor * 32 + Math.random() * 2), 98),
    cpuCore: Math.min(Math.round(36 + systemHeatFactor * 29 + Math.random() * 2), 94),
    gpuCore: gpu0.temp,
    gpuHotspot: Math.min(Math.round(gpu0.temp + 12 + Math.random() * 2), 105),
    nvmeBoot: Math.min(Math.round(32 + systemHeatFactor * 10 + Math.random() * 1), 75),
    nvmeStorage: Math.min(Math.round(34 + systemHeatFactor * 11 + Math.random() * 1), 75),
    vrmZone: Math.min(Math.round(40 + systemHeatFactor * 15 + Math.random() * 2), 85),
    chipset: Math.min(Math.round(38 + systemHeatFactor * 10 + Math.random() * 1), 80),
    motherboard: Math.min(Math.round(32 + systemHeatFactor * 8 + Math.random() * 1), 65),
  };

  // Dedicated Fan RPM speeds based on policy
  const generalFanPercent = (gpu0.fanSpeed + gpu1.fanSpeed) / 2;
  const fans: FanSpeeds = {
    cpuFan: Math.round(800 + (env.cpuPackage / 100) * 1200),
    caseFan3a: Math.round(600 + (generalFanPercent / 100) * 900),
    caseFan3b: Math.round(590 + (generalFanPercent / 100) * 920),
    caseFan4: Math.round(700 + (generalFanPercent / 100) * 950),
    x570Fan: Math.round(400 + (env.chipset / 100) * 800),
    gpuFan: Math.round(1000 + (gpu0.fanSpeed / 100) * 2200),
  };

  // Core generated token metrics matching simulated throughput
  let tokensPerSec = 0;
  if (requestRate > 0) {
    // Qwen3-family decodes around 65-80 tokens/sec, AWQ path varies by cache state
    const baseSpeed = activeModel.id.includes('72b') ? 45 : 95;
    tokensPerSec = Math.round((baseSpeed + Math.random() * 15) * (requestRate / 12) * (activeModel.recommendedTP === 2 ? 1.4 : 1.0));
    if (benchmarking) tokensPerSec = Math.round(tokensPerSec * 1.8);
  }

  // 1. Throughput/Speed Calculations
  const promptTokensCached = requestRate > 0 
    ? Math.round((requestRate * 450) * (complexity / 100) + Math.random() * 150)
    : 0;
  const requestPromptTokens = requestRate > 0
    ? Math.round(1024 + Math.random() * 512 + (complexity / 100) * 4096)
    : 0;
  const promptTokensTotal = requestRate > 0
    ? Math.max(promptTokensCached, Math.round(promptTokensCached + requestPromptTokens * 0.8 + Math.random() * 80))
    : 0;
  const promptCacheHitTokens = promptTokensCached;
  const requestPrefillKvComputedTokens = requestRate > 0
    ? Math.max(128, Math.round(requestPromptTokens - promptTokensCached * 0.75))
    : 0;
  const requestGenerationTokens = requestRate > 0
    ? Math.round(150 + Math.random() * 100 + (benchmarking ? 150 : 0))
    : 0;

  // 2. Latency/Request Time Calculations (in seconds)
  const requestQueueTimeSeconds = requestRate > 0
    ? Math.max(0.002, requestRate > 12 
        ? parseFloat(((requestRate - 12) * 0.18 + Math.random() * 0.05).toFixed(4))
        : parseFloat((0.005 + Math.random() * 0.015).toFixed(4)))
    : 0;

  const requestPrefillTimeSeconds = requestRate > 0
    ? parseFloat((0.02 + (requestPrefillKvComputedTokens * 0.00004)).toFixed(4))
    : 0;

  const interTokenLatencySeconds = requestRate > 0
    ? parseFloat((0.012 + Math.random() * 0.004 + (activeModel.id.includes('72b') ? 0.015 : 0)).toFixed(4))
    : 0;

  const requestDecodeTimeSeconds = requestRate > 0
    ? parseFloat((requestGenerationTokens * interTokenLatencySeconds).toFixed(4))
    : 0;

  const timeToFirstTokenSeconds = requestRate > 0
    ? parseFloat((requestQueueTimeSeconds + requestPrefillTimeSeconds).toFixed(4))
    : 0;

  const requestInferenceTimeSeconds = requestRate > 0
    ? parseFloat((requestPrefillTimeSeconds + requestDecodeTimeSeconds).toFixed(4))
    : 0;

  const e2eRequestLatencySeconds = requestRate > 0
    ? parseFloat((requestQueueTimeSeconds + requestInferenceTimeSeconds).toFixed(4))
    : 0;

  const requestTimePerOutputTokenSeconds = requestRate > 0
    ? parseFloat((interTokenLatencySeconds + (requestPrefillTimeSeconds / Math.max(1, requestGenerationTokens))).toFixed(4))
    : 0;

  // 3. GPU/Resource metrics
  const kvCacheUsagePerc = Math.round(Math.min(100, complexity * 0.85 + (requestRate * 0.9) + Math.random() * 2));
  const numRequestsRunning = requestRate > 0
    ? Math.round(requestRate * 0.65 + (benchmarking ? 14 : 0) + Math.random() * 1)
    : 0;
  const numRequestsWaiting = requestRate > 12
    ? Math.round(Math.max(0, (requestRate - 12) * 1.8 + Math.random() * 1.5))
    : 0;

  return {
    gpu0,
    gpu1,
    env,
    fans,
    tokensPerSec,
    promptTokensCached,
    promptTokensTotal,
    promptCacheHitTokens,
    requestGenerationTokens,
    requestPromptTokens,
    requestPrefillKvComputedTokens,
    e2eRequestLatencySeconds,
    timeToFirstTokenSeconds,
    interTokenLatencySeconds,
    requestQueueTimeSeconds,
    requestPrefillTimeSeconds,
    requestDecodeTimeSeconds,
    requestInferenceTimeSeconds,
    requestTimePerOutputTokenSeconds,
    kvCacheUsagePerc,
    numRequestsRunning,
    numRequestsWaiting,
  };
}
