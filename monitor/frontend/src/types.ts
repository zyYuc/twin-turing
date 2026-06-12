/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ServerLog {
  id: string;
  timestamp: string;
  type: 'info' | 'warn' | 'error';
  message: string;
  source: 'engine' | 'metrics' | 'api' | 'user';
}

export interface GpuTelemetry {
  id: number;
  name: string;
  pcie: string;
  busId: string;
  temp: number;
  tempMax: number;
  coreUtil: number; // percentage
  vramAlloc: number; // GB
  vramTotal: number; // GB
  powerDraw: number; // W
  powerMax: number; // W
  fanSpeed: number; // percentage
}

export interface EnvironmentalTelemetry {
  cpuPackage: number;
  cpuCore: number;
  gpuCore: number;
  gpuHotspot: number;
  nvmeBoot: number;
  nvmeStorage: number;
  vrmZone: number;
  chipset: number;
  motherboard: number;
}

export interface SensorReadingByKey {
  key: string;
  name: string;
  chip: string;
  status: string;
  source: string;
}

export interface TemperatureReadingByKey extends SensorReadingByKey {
  celsius: number | null;
  available: boolean;
}

export interface FanReadingByKey extends SensorReadingByKey {
  rpm: number | null;
}

export interface FanSpeeds {
  cpuFan: number;
  caseFan3a: number;
  caseFan3b: number;
  caseFan4: number;
  x570Fan: number;
  gpuFan: number;
}

export interface ModelConfig {
  id: string;
  name: string;
  size: string;
  type: 'dense' | 'mixture-of-experts';
  contextLength: number;
  recommendedTP: number; // Tensor Parallelism
  vramBase: number; // Base VRAM required in GB
}

export interface HistoryPoint {
  time: string;
  gpu0Util: number;
  gpu1Util: number;
  gpu0Temp: number;
  gpu1Temp: number;
  gpu0Vram: number;
  gpu1Vram: number;
  gpu0Power: number;
  gpu1Power: number;
  tokensPerSec: number;
  kvCacheOccupancy: number;

  // 1. Throughput metrics (吞吐)
  promptTokensCached: number;
  promptTokensTotal: number;
  promptCacheHitTokens: number;
  requestGenerationTokens: number;
  requestPromptTokens: number;
  requestPrefillKvComputedTokens: number;

  // 2. Latency metrics (延时)
  e2eRequestLatencySeconds: number;
  timeToFirstTokenSeconds: number;
  interTokenLatencySeconds: number;
  requestQueueTimeSeconds: number;
  requestPrefillTimeSeconds: number;
  requestDecodeTimeSeconds: number;
  requestInferenceTimeSeconds: number;
  requestTimePerOutputTokenSeconds: number;

  // 3. GPU / Resource metrics (资源)
  kvCacheUsagePerc: number;
  numRequestsRunning: number;
  numRequestsWaiting: number;
}
