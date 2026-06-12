/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo } from 'react';
import { 
  ResponsiveContainer, 
  AreaChart, 
  Area, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  Legend,
  BarChart,
  Bar
} from 'recharts';
import { 
  TrendingUp, 
  Activity, 
  Zap, 
  Thermometer, 
  Clock, 
  Layers, 
  Gauge, 
  Sliders, 
  Database, 
  Cpu, 
  CornerDownRight, 
  Server, 
  ArrowRight,
  TrendingDown
} from 'lucide-react';
import { HistoryPoint, ModelConfig } from '../types';

interface AnalyticsTabProps {
  history: HistoryPoint[];
  activeModel: ModelConfig;
}

export default function AnalyticsTab({ history, activeModel }: AnalyticsTabProps) {
  const formatTokenCount = (value: number) => {
    const abs = Math.abs(value);
    if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
    if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
    if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
    return `${Math.round(value)}`;
  };

  const formatTokenRate = (value: number) => {
    if (value >= 100) return `${value.toFixed(1)}`;
    return `${value.toFixed(2)}`;
  };

  // Retrieve the latest metric values for instant display
  const latest = useMemo(() => {
    if (history.length === 0) {
      return {
        promptTokensCached: 0,
        promptTokensTotal: 0,
        promptCacheHitTokens: 0,
        requestGenerationTokens: 0,
        requestPromptTokens: 0,
        requestPrefillKvComputedTokens: 0,
        e2eRequestLatencySeconds: 0,
        timeToFirstTokenSeconds: 0,
        interTokenLatencySeconds: 0,
        requestQueueTimeSeconds: 0,
        requestPrefillTimeSeconds: 0,
        requestDecodeTimeSeconds: 0,
        requestInferenceTimeSeconds: 0,
        requestTimePerOutputTokenSeconds: 0,
        kvCacheUsagePerc: 0,
        numRequestsRunning: 0,
        numRequestsWaiting: 0,
        gpu0Util: 0,
        gpu1Util: 0,
        gpu0Temp: 0,
        gpu1Temp: 0,
        gpu0Vram: 0,
        gpu1Vram: 0,
        gpu0Power: 0,
        gpu1Power: 0,
        tokensPerSec: 0,
        kvCacheOccupancy: 0,
      };
    }
    return history[history.length - 1];
  }, [history]);

  const chartHistory = useMemo(
    () =>
      history.map((point) => ({
        ...point,
        chartTime: point.time.slice(11, 19) || point.time,
      })),
    [history],
  );

  const cacheHitRate = useMemo(() => {
    if (!latest.promptTokensTotal) return 0;
    return Math.min(100, Math.round((latest.promptCacheHitTokens / latest.promptTokensTotal) * 1000) / 10);
  }, [latest.promptCacheHitTokens, latest.promptTokensTotal]);

  const latestOutputTokenRate = useMemo(() => {
    return latest.requestTimePerOutputTokenSeconds > 0 ? 1 / latest.requestTimePerOutputTokenSeconds : 0;
  }, [latest.requestTimePerOutputTokenSeconds]);

  // Compute aggregated stats
  const metricsStats = useMemo(() => {
    if (history.length === 0) {
        return {
          avgGpu0: 0,
          avgGpu1: 0,
          maxTokens: 0,
          avgPower: 0,
          avgPromptTokens: 0,
          avgGenerationTokens: 0,
          avgPrefillKvComputed: 0,
          avgE2E: 0,
          avgTTFT: 0,
          avgInterToken: 0,
          avgQueue: 0,
          avgPrefill: 0,
          avgTimePerOutputToken: 0,
          avgOutputTokenRate: 0,
          avgCachedTokens: 0,
          avgKvUsage: 0,
          avgRunningReqs: 0,
          avgWaitingReqs: 0,
      };
    }
    
    let sumGpu0 = 0;
    let sumGpu1 = 0;
    let maxTps = 0;
    let sumPower = 0;
    
    let sumE2E = 0;
    let sumTTFT = 0;
    let sumInterToken = 0;
    let sumQueue = 0;
    let sumPrefill = 0;
    let sumCachedTokens = 0;
    let sumPromptTokens = 0;
    let sumGenerationTokens = 0;
    let sumPrefillKvComputed = 0;
    let sumTimePerOutputToken = 0;
    let sumOutputTokenRate = 0;
    let sumKvUsage = 0;
    let sumRunningReqs = 0;
    let sumWaitingReqs = 0;

    history.forEach((h) => {
      sumGpu0 += h.gpu0Util || 0;
      sumGpu1 += h.gpu1Util || 0;
      sumPower += ((h.gpu0Power || 0) + (h.gpu1Power || 0));
      if (h.tokensPerSec > maxTps) maxTps = h.tokensPerSec;

      sumE2E += h.e2eRequestLatencySeconds || 0;
      sumTTFT += h.timeToFirstTokenSeconds || 0;
      sumInterToken += h.interTokenLatencySeconds || 0;
      sumQueue += h.requestQueueTimeSeconds || 0;
      sumPrefill += h.requestPrefillTimeSeconds || 0;
      sumCachedTokens += h.promptTokensCached || 0;
      sumPromptTokens += h.requestPromptTokens || 0;
      sumGenerationTokens += h.requestGenerationTokens || 0;
      sumPrefillKvComputed += h.requestPrefillKvComputedTokens || 0;
      sumTimePerOutputToken += h.requestTimePerOutputTokenSeconds || 0;
      sumOutputTokenRate += h.requestTimePerOutputTokenSeconds > 0 ? 1 / h.requestTimePerOutputTokenSeconds : 0;
      sumKvUsage += h.kvCacheUsagePerc || 0;
      sumRunningReqs += h.numRequestsRunning || 0;
      sumWaitingReqs += h.numRequestsWaiting || 0;
    });

    const len = history.length;

    return {
      avgGpu0: Math.round(sumGpu0 / len),
      avgGpu1: Math.round(sumGpu1 / len),
      maxTokens: maxTps,
      avgPower: Math.round(sumPower / len),
      avgE2E: parseFloat((sumE2E / len).toFixed(3)),
      avgTTFT: parseFloat((sumTTFT / len).toFixed(3)),
      avgInterToken: parseFloat((sumInterToken / len).toFixed(4)),
      avgQueue: parseFloat((sumQueue / len).toFixed(4)),
      avgPrefill: parseFloat((sumPrefill / len).toFixed(3)),
      avgPromptTokens: parseFloat((sumPromptTokens / len).toFixed(1)),
      avgGenerationTokens: parseFloat((sumGenerationTokens / len).toFixed(1)),
      avgPrefillKvComputed: parseFloat((sumPrefillKvComputed / len).toFixed(1)),
      avgTimePerOutputToken: parseFloat((sumTimePerOutputToken / len).toFixed(4)),
      avgOutputTokenRate: parseFloat((sumOutputTokenRate / len).toFixed(2)),
      avgCachedTokens: Math.round(sumCachedTokens / len),
      avgKvUsage: Math.round(sumKvUsage / len),
      avgRunningReqs: parseFloat((sumRunningReqs / len).toFixed(1)),
      avgWaitingReqs: parseFloat((sumWaitingReqs / len).toFixed(1)),
    };
  }, [history]);

  // Percentiles / Color thresholds for visual warnings
  const getCacheColor = (rate: number) => {
    if (rate >= 60) return 'text-emerald-custom';
    if (rate >= 30) return 'text-amber-600';
    return 'text-brand-primary';
  };

  const getLatencyColor = (seconds: number) => {
    if (seconds <= 1.0) return 'text-emerald-custom';
    if (seconds <= 3.0) return 'text-amber-600';
    return 'text-brand-primary';
  };

  const getQueueColor = (waiting: number) => {
    if (waiting === 0) return 'text-emerald-custom';
    if (waiting <= 3) return 'text-amber-600';
    return 'text-brand-primary';
  };

  return (
    <div className="flex flex-col gap-6" id="analytics-visualizations-tab">
      
      {/* Title & Master Controllers */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-2 border-b border-outline-clay-light/40">
        <div>
          <h3 className="font-serif text-3xl font-medium text-ink-charcoal flex items-center gap-2">
            <Activity className="text-brand-primary h-7 w-7" />
            vLLM Diagnostics & Analytical Engine
          </h3>
          <p className="font-serif text-sm text-brand-secondary mt-1">
            Realtime performance metrics, memory footprints, and multi-stage execution latencies.
          </p>
        </div>

      </div>

      <div className="space-y-6">
            {/* 1. THROUGHPUT SECTION (吞吐 / 速度) */}
            <div className="bg-paper-container-low p-5 rounded-2xl border border-outline-clay-light shadow-ambient" id="vllm-throughput-diagnostics">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-5 border-b border-outline-clay/20 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-sans text-[10px] bg-emerald-custom/10 text-emerald-custom border border-emerald-custom/20 uppercase font-semibold px-2 py-0.5 rounded-md">
                      vLLM:Throughput
                    </span>
                    <h4 className="font-serif text-xl font-medium text-ink-charcoal">
                      Ⅰ. Throughput & Generation Velocity (吞吐 / 速度)
                    </h4>
                  </div>
                  <p className="font-serif text-xs text-brand-secondary mt-1">
                    Evaluates prompt caching efficiency, token prefill rates, and generation speeds.
                  </p>
                </div>
                
                {/* Stats quick glance banner */}
                <div className="flex gap-4 font-sans text-xs">
                  <div className="text-right">
                    <span className="text-[10px] text-brand-secondary block">Avg Generation Tokens</span>
                    <span className="font-mono font-semibold text-ink-charcoal">{formatTokenCount(metricsStats.avgGenerationTokens)} tokens</span>
                  </div>
                  <div className="border-l border-outline-clay-light h-8" />
                  <div className="text-right">
                    <span className="text-[10px] text-brand-secondary block">Prompt Cache Hit Rate</span>
                    <span className={`font-mono font-semibold ${getCacheColor(cacheHitRate)}`}>
                      {cacheHitRate}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Grid cards for Throughput indicators */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
                {/* Metric 1 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60 flex flex-col justify-between">
                  <div>
                    <span className="font-mono text-[10.5px] text-brand-secondary block break-words" title="vllm:prompt_tokens_cached">
                      vllm:prompt_tokens_cached
                    </span>
                    <span className="font-serif text-[11px] text-brand-primary-light block leading-tight mt-0.5">
                      缓存命中率
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-3">
                    <span className={`font-serif text-xl font-bold ${getCacheColor(cacheHitRate)}`}>{cacheHitRate}%</span>
                    <span className="font-sans text-[10px] text-brand-secondary font-medium">
                      {formatTokenCount(latest.promptTokensCached)}/{formatTokenCount(latest.promptTokensTotal)} tokens
                    </span>
                  </div>
                </div>

                {/* Metric 2 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60 flex flex-col justify-between">
                  <div>
                    <span className="font-mono text-[10.5px] text-brand-secondary block break-words" title="vllm:request_prompt_tokens">
                      vllm:request_prompt_tokens
                    </span>
                    <span className="font-serif text-[11px] text-brand-primary-light block leading-tight mt-0.5">
                      单请求 Prompt 总数
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-3">
                    <span className="font-serif text-xl font-bold text-ink-charcoal">
                      {formatTokenCount(latest.requestPromptTokens)} <span className="text-xs font-sans font-normal text-brand-secondary">tokens</span>
                    </span>
                    <span className="font-sans text-[10px] text-brand-secondary font-medium">
                      Avg: {formatTokenCount(metricsStats.avgPromptTokens)}
                    </span>
                  </div>
                </div>

                {/* Metric 3 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60 flex flex-col justify-between">
                  <div>
                    <span className="font-mono text-[10.5px] text-brand-secondary block break-words" title="vllm:request_prefill_kv_computed_tokens">
                      vllm:request_prefill_kv_computed_tokens
                    </span>
                    <span className="font-serif text-[11px] text-brand-primary-light block leading-tight mt-0.5">
                      Prefill 新计算 KV 数
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-3">
                    <span className="font-serif text-xl font-bold text-brand-primary">
                      {formatTokenCount(latest.requestPrefillKvComputedTokens)} <span className="text-xs font-sans font-normal text-brand-secondary">tokens</span>
                    </span>
                    <span className="font-sans text-[10px] text-brand-secondary font-medium">
                      Avg: {formatTokenCount(metricsStats.avgPrefillKvComputed)}
                    </span>
                  </div>
                </div>

                {/* Metric 4 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60 flex flex-col justify-between">
                  <div>
                    <span className="font-mono text-[10.5px] text-brand-secondary block break-words" title="vllm:request_generation_tokens">
                      vllm:request_generation_tokens
                    </span>
                    <span className="font-serif text-[11px] text-brand-primary-light block leading-tight mt-0.5">
                      单请求生成 Token 数
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-3">
                    <span className="font-serif text-xl font-bold text-emerald-custom">
                      {formatTokenCount(latest.requestGenerationTokens)} <span className="text-xs font-sans font-normal text-brand-secondary">tokens</span>
                    </span>
                    <span className="font-sans text-[10px] text-brand-secondary font-medium">
                      Avg: {formatTokenCount(metricsStats.avgGenerationTokens)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Chart for Throughput / Cache distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="h-64 lg:col-span-8 bg-paper-background p-4 rounded-xl border border-outline-clay-light/40 text-xs font-mono">
                  <span className="font-sans text-[11px] text-brand-secondary font-medium block mb-2">Throughput Distribution History (Prompt vs Cached vs Generated)</span>
                    <ResponsiveContainer width="100%" height="88%">
                    <AreaChart data={chartHistory} margin={{ top: 10, right: 10, left: 0, bottom: 24 }}>
                      <defs>
                        <linearGradient id="cachedGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#006b5f" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#006b5f" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="prefillGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#99462a" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#99462a" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e7e2dc" />
                      <XAxis
                        dataKey="chartTime"
                        stroke="#88726c"
                        minTickGap={18}
                        interval="preserveStartEnd"
                        angle={-20}
                        textAnchor="end"
                        height={44}
                      />
                      <YAxis stroke="#88726c" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#fef8f2',
                          borderRadius: '10px',
                          borderColor: '#dbc1b9',
                          fontFamily: 'Inter, sans-serif',
                        }}
                      />
                      <Legend wrapperStyle={{ fontFamily: 'Inter, sans-serif', fontSize: '11px' }} />
                      <Area type="monotone" dataKey="promptTokensCached" name="Prompt Cached (缓存命中)" stroke="#006b5f" strokeWidth={2} fill="url(#cachedGrad)" fillOpacity={1} />
                      <Area type="monotone" dataKey="requestPrefillKvComputedTokens" name="Prefill KV Computed (Prefill新算)" stroke="#99462a" strokeWidth={1.5} fill="url(#prefillGrad)" fillOpacity={1} />
                      <Area type="monotone" dataKey="requestGenerationTokens" name="Generated (输出Token)" stroke="#d97757" strokeWidth={1.5} fill="none" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                <div className="lg:col-span-4 bg-paper-background p-4 rounded-xl border border-outline-clay-light/40 flex flex-col justify-between">
                  <div>
                    <h5 className="font-serif text-sm font-medium text-ink-charcoal mb-3 flex items-center gap-1.5 border-b border-outline-clay/10 pb-2">
                      <Gauge className="h-4 w-4 text-emerald-custom" />
                      Cache hit assessment
                    </h5>
                    
                    <p className="font-serif text-[12px] text-brand-secondary leading-relaxed mb-4">
                      Chunked prefill caching prevents redundant operations on system prompts. Current processing utilizes:
                    </p>

                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-[11px] font-sans mb-1">
                          <span className="text-brand-secondary">Core Cache hit Ratio</span>
                          <span className="font-semibold text-emerald-custom">{cacheHitRate}%</span>
                        </div>
                        <div className="w-full bg-paper-container h-1.5 rounded-full overflow-hidden border border-outline-clay/10">
                          <div 
                            className="bg-emerald-custom h-full rounded-full transition-all duration-500" 
                            style={{ width: `${cacheHitRate}%` }} 
                          />
                        </div>
                      </div>

                      <div className="border-t border-outline-clay-light/30 pt-3">
                        <div className="flex justify-between text-[11px] font-mono leading-tight">
                          <span className="text-brand-secondary">vLLM chunk-prefix</span>
                          <span className="text-emerald-custom font-semibold">ENABLED</span>
                        </div>
                        <div className="flex justify-between text-[11px] font-mono leading-tight mt-1">
                          <span className="text-brand-secondary">CUDA Prefill Speed</span>
                          <span className="text-ink-charcoal">~18.5K tok/s</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="text-[10px] font-mono text-brand-secondary bg-paper-container p-2 rounded-lg mt-3 leading-tight border border-outline-clay/10">
                    * Cached tokens skip prefill sequence logic directly, driving lower latency profile.
                  </div>
                </div>
              </div>
            </div>

            {/* 2. LATENCY SECTION (延时 / 请求耗时) */}
            <div className="bg-paper-container-low p-5 rounded-2xl border border-outline-clay-light shadow-ambient" id="vllm-latency-diagnostics">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-5 border-b border-outline-clay/20 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-sans text-[10px] bg-brand-primary-light/10 text-brand-primary-light border border-brand-primary-light/20 uppercase font-semibold px-2 py-0.5 rounded-md">
                      vLLM:Latency
                    </span>
                    <h4 className="font-serif text-xl font-medium text-ink-charcoal">
                      Ⅱ. Pipeline Latency Breakdown (延时 / 请求耗时)
                    </h4>
                  </div>
                  <p className="font-serif text-xs text-brand-secondary mt-1">
                    Granular timelines tracing waiting queues, prefill operations, and token interactions.
                  </p>
                </div>

                <div className="flex gap-4 font-sans text-xs">
                  <div className="text-right">
                    <span className="text-[10px] text-brand-secondary block">End-to-End Avg</span>
                    <span className={`font-mono font-bold ${getLatencyColor(metricsStats.avgE2E)}`}>
                      {metricsStats.avgE2E} sec
                    </span>
                  </div>
                  <div className="border-l border-outline-clay-light h-8" />
                  <div className="text-right">
                    <span className="text-[10px] text-brand-secondary block">Avg TTFT (Time-to-First-Token)</span>
                    <span className="font-mono font-semibold text-ink-charcoal">{metricsStats.avgTTFT} sec</span>
                  </div>
                </div>
              </div>

              {/* Grid 4 Columns of 8 latency metrics for extreme density */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                
                {/* 1 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60">
                  <span className="font-mono text-[10px] text-brand-secondary block truncate" title="vllm:e2e_request_latency_seconds">
                    vllm:e2e_request_latency_seconds
                  </span>
                  <span className="font-serif text-[11px] text-brand-primary-light block mt-0.5">端到端请求延迟</span>
                  <div className="flex items-baseline justify-between mt-2">
                    <span className="font-serif text-lg font-bold text-ink-charcoal">{latest.e2eRequestLatencySeconds}s</span>
                    <span className="text-[10px] font-mono text-brand-secondary">Avg: {metricsStats.avgE2E}s</span>
                  </div>
                </div>

                {/* 2 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60">
                  <span className="font-mono text-[10px] text-brand-secondary block truncate" title="vllm:time_to_first_token_seconds">
                    vllm:time_to_first_token_seconds
                  </span>
                  <span className="font-serif text-[11px] text-brand-primary-light block mt-0.5">首 Token 时间 (TTFT)</span>
                  <div className="flex items-baseline justify-between mt-2">
                    <span className="font-serif text-lg font-bold text-brand-primary">{latest.timeToFirstTokenSeconds}s</span>
                    <span className="text-[10px] font-mono text-brand-secondary">Avg: {metricsStats.avgTTFT}s</span>
                  </div>
                </div>

                {/* 3 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60">
                  <span className="font-mono text-[10px] text-brand-secondary block truncate" title="vllm:inter_token_latency_seconds">
                    vllm:inter_token_latency_seconds
                  </span>
                  <span className="font-serif text-[11px] text-brand-primary-light block mt-0.5">Token 间延迟 (ITL)</span>
                  <div className="flex items-baseline justify-between mt-2">
                    <span className="font-serif text-lg font-bold text-emerald-custom">{latest.interTokenLatencySeconds}s</span>
                    <span className="text-[10px] font-mono text-brand-secondary">Avg: {metricsStats.avgInterToken}s</span>
                  </div>
                </div>

                {/* 4 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60">
                  <span className="font-mono text-[10px] text-brand-secondary block truncate" title="vllm:request_queue_time_seconds">
                    vllm:request_queue_time_seconds
                  </span>
                  <span className="font-serif text-[11px] text-brand-primary-light block mt-0.5">排队等待耗时</span>
                  <div className="flex items-baseline justify-between mt-2">
                    <span className="font-serif text-lg font-bold text-ink-charcoal">{latest.requestQueueTimeSeconds}s</span>
                    <span className="text-[10px] font-mono text-brand-secondary">Avg: {metricsStats.avgQueue}s</span>
                  </div>
                </div>

                {/* 5 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60">
                  <span className="font-mono text-[10px] text-brand-secondary block truncate" title="vllm:request_prefill_time_seconds">
                    vllm:request_prefill_time_seconds
                  </span>
                  <span className="font-serif text-[11px] text-brand-primary-light block mt-0.5">Prefill 首阶段耗时</span>
                  <div className="flex items-baseline justify-between mt-2">
                    <span className="font-serif text-lg font-bold text-ink-charcoal">{latest.requestPrefillTimeSeconds}s</span>
                    <span className="text-[10px] font-mono text-brand-secondary">Avg: {metricsStats.avgPrefill}s</span>
                  </div>
                </div>

                {/* 6 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60">
                  <span className="font-mono text-[10px] text-brand-secondary block truncate" title="vllm:request_decode_time_seconds">
                    vllm:request_decode_time_seconds
                  </span>
                  <span className="font-serif text-[11px] text-brand-primary-light block mt-0.5">Decode 渲染耗时</span>
                  <div className="flex items-baseline justify-between mt-2">
                    <span className="font-serif text-lg font-bold text-ink-charcoal">{latest.requestDecodeTimeSeconds}s</span>
                    <span className="text-[10px] font-mono text-brand-secondary">Avg: {parseFloat((metricsStats.avgE2E - metricsStats.avgPrefill - metricsStats.avgQueue).toFixed(3))}s</span>
                  </div>
                </div>

                {/* 7 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60">
                  <span className="font-mono text-[10px] text-brand-secondary block truncate" title="vllm:request_inference_time_seconds">
                    vllm:request_inference_time_seconds
                  </span>
                  <span className="font-serif text-[11px] text-brand-primary-light block mt-0.5">推理执行总时间 (Running)</span>
                  <div className="flex items-baseline justify-between mt-2">
                    <span className="font-serif text-lg font-bold text-ink-charcoal">{latest.requestInferenceTimeSeconds}s</span>
                    <span className="text-[10px] font-mono text-brand-secondary">Avg: {parseFloat((metricsStats.avgE2E - metricsStats.avgQueue).toFixed(3))}s</span>
                  </div>
                </div>

                {/* 8 */}
                <div className="bg-paper-background p-3 rounded-xl border border-outline-clay-light/60">
                  <span className="font-mono text-[10px] text-brand-secondary block truncate" title="vllm:request_time_per_output_token_seconds">
                    vllm:request_time_per_output_token_seconds
                  </span>
                  <span className="font-serif text-[11px] text-brand-primary-light block mt-0.5">单输出 Token 速率</span>
                  <div className="flex items-baseline justify-between mt-2">
                    <span className="font-serif text-lg font-bold text-emerald-custom">{formatTokenRate(latestOutputTokenRate)} tok/s</span>
                    <span className="text-[10px] font-mono text-brand-secondary">Avg: {formatTokenRate(metricsStats.avgOutputTokenRate)} tok/s</span>
                  </div>
                </div>

              </div>

              {/* Latency stacking diagram and pipeline bar */}
              <div className="space-y-5">
                {/* Horizontal latency trace pipeline bar */}
                <div className="bg-paper-background p-4 rounded-xl border border-outline-clay-light/40">
                  <p className="font-sans text-[11px] text-brand-secondary font-medium mb-3 flex items-center justify-between">
                    <span>LATEST REQUEST LIFECYCLE BREAKDOWN (执行时间生命周期切片)</span>
                    <span className="font-mono text-ink-charcoal">Total Latency: {latest.e2eRequestLatencySeconds}s</span>
                  </p>
                  
                  {latest.e2eRequestLatencySeconds > 0 ? (
                    <div>
                      {/* Segment layout bar */}
                      <div className="w-full h-4 rounded-full flex overflow-hidden bg-paper-container border border-outline-clay-light">
                        {/* Queue */}
                        <div 
                          className="bg-brand-secondary/40 h-full transition-all hover:bg-brand-secondary/60 cursor-pointer"
                          style={{ width: `${Math.max(1.5, (latest.requestQueueTimeSeconds / latest.e2eRequestLatencySeconds) * 100)}%` }}
                          title={`Queue Status: ${latest.requestQueueTimeSeconds}s`}
                        />
                        {/* Prefill */}
                        <div 
                           className="bg-brand-primary h-full transition-all hover:bg-brand-primary/80 cursor-pointer"
                           style={{ width: `${Math.max(1.5, (latest.requestPrefillTimeSeconds / latest.e2eRequestLatencySeconds) * 100)}%` }}
                           title={`Prefill: ${latest.requestPrefillTimeSeconds}s`}
                        />
                        {/* Decode / Render */}
                        <div 
                           className="bg-emerald-custom h-full transition-all hover:bg-emerald-custom/80 cursor-pointer"
                           style={{ width: `${Math.max(1.5, (latest.requestDecodeTimeSeconds / latest.e2eRequestLatencySeconds) * 100)}%` }}
                           title={`Decode Session: ${latest.requestDecodeTimeSeconds}s`}
                        />
                      </div>
                      
                      {/* Labels explanations */}
                      <div className="flex flex-wrap gap-4 mt-3 text-[11px] font-sans">
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-3 rounded bg-brand-secondary/40" />
                          <span className="text-brand-secondary">Waiting Queue:</span>
                          <span className="font-mono text-ink-charcoal font-semibold">{latest.requestQueueTimeSeconds}s</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-1 select-none">
                          <ArrowRight className="h-3 w-3 text-brand-secondary" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-3 rounded bg-brand-primary" />
                          <span className="text-brand-secondary">Prefill Phase:</span>
                          <span className="font-mono text-ink-charcoal font-semibold">{latest.requestPrefillTimeSeconds}s</span>
                        </div>
                        <div className="flex items-center gap-1.5 flex-1 select-none">
                          <ArrowRight className="h-3 w-3 text-brand-secondary" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="w-3 h-3 rounded bg-emerald-custom" />
                          <span className="text-brand-secondary">Decode Generation:</span>
                          <span className="font-mono text-ink-charcoal font-semibold">{latest.requestDecodeTimeSeconds}s</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="py-2 text-[11px] font-sans text-brand-secondary italic text-center">
                      Waiting for active requests pipeline simulation...
                    </div>
                  )}
                </div>

                {/* Stacking Line chart showing TTFT vs Total Inference */}
                <div className="grid grid-cols-1 bg-paper-background p-4 rounded-xl border border-outline-clay-light/40 text-xs font-mono">
                  <span className="font-sans text-[11px] text-brand-secondary font-medium block mb-2">Detailed Latency Execution Trends (TTFT / E2E Track, Sec)</span>
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartHistory} margin={{ top: 5, right: 10, left: 0, bottom: 24 }}>
                        <defs>
                          <linearGradient id="e2eGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#99462a" stopOpacity={0.1} />
                            <stop offset="95%" stopColor="#99462a" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e7e2dc" />
                        <XAxis
                          dataKey="chartTime"
                          stroke="#88726c"
                          minTickGap={18}
                          interval="preserveStartEnd"
                          angle={-20}
                          textAnchor="end"
                          height={44}
                        />
                        <YAxis stroke="#88726c" />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#fef8f2',
                            borderRadius: '10px',
                            borderColor: '#dbc1b9',
                            fontFamily: 'Inter, sans-serif',
                          }}
                        />
                        <Legend wrapperStyle={{ fontFamily: 'Inter, sans-serif', fontSize: '11px' }} />
                        <Area type="monotone" dataKey="e2eRequestLatencySeconds" name="E2E Request Latency (端到端总时间)" stroke="#99462a" strokeWidth={2} fill="url(#e2eGrad)" />
                        <Line type="monotone" dataKey="timeToFirstTokenSeconds" name="Time To First Token (首Token首包)" stroke="#006b5f" strokeWidth={1.5} dot={false} />
                        <Line type="monotone" dataKey="requestQueueTimeSeconds" name="Queue Time (排车等待)" stroke="#5f5e5b" strokeWidth={1.2} dot={false} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. HARDWARE & QUEUE CAPACITY (显卡 / 资源相关) */}
            <div className="bg-paper-container-low p-5 rounded-2xl border border-outline-clay-light shadow-ambient" id="vllm-resource-diagnostics">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 mb-4 border-b border-outline-clay/20 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-sans text-[10px] bg-outline-clay/10 text-outline-clay border border-outline-clay/20 uppercase font-semibold px-2 py-0.5 rounded-md">
                      vLLM:Scheduler
                    </span>
                    <h4 className="font-serif text-xl font-medium text-ink-charcoal">
                      Ⅲ. Scheduler Queues & Memory Tensors (显卡 / 资源相关)
                    </h4>
                  </div>
                  <p className="font-serif text-xs text-brand-secondary mt-1">
                    Monitors KVCache block allocations, current running request stacks, and scheduler overflow pending queues.
                  </p>
                </div>

                <div className="flex gap-4 font-sans text-xs">
                  <div className="text-right">
                    <span className="text-[10px] text-brand-secondary block">Pending Request backlog</span>
                    <span className={`font-mono font-bold ${getQueueColor(metricsStats.avgWaitingReqs)}`}>
                      {latest.numRequestsWaiting} reqs
                    </span>
                  </div>
                  <div className="border-l border-outline-clay-light h-8" />
                  <div className="text-right">
                    <span className="text-[10px] text-brand-secondary block">KV Block Occupancy</span>
                    <span className="font-mono font-semibold text-ink-charcoal">{latest.kvCacheUsagePerc}%</span>
                  </div>
                </div>
              </div>

              {/* Grid 3 Columns */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6">
                
                {/* Metric 1 */}
                <div className="bg-paper-background p-4 rounded-xl border border-outline-clay-light/60 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-mono text-[10.5px] text-brand-secondary block" title="vllm:kv_cache_usage_perc">
                          vllm:kv_cache_usage_perc
                        </span>
                        <span className="font-serif text-[12px] text-brand-primary-light block leading-none mt-1">
                          KV Cache 物理块使用率
                        </span>
                      </div>
                      <Database className="h-4 w-4 text-brand-primary-light mt-0.5" />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between mt-4">
                    <span className="font-serif text-2xl font-bold text-ink-charcoal">{latest.kvCacheUsagePerc}%</span>
                    <span className="text-[10px] font-sans text-brand-secondary">Avg: {metricsStats.avgKvUsage}%</span>
                  </div>
                  <div className="w-full bg-paper-container h-1 rounded-full overflow-hidden mt-2">
                    <div 
                      className={`h-full ${latest.kvCacheUsagePerc > 85 ? 'bg-brand-primary' : 'bg-brand-primary-light'}`}
                      style={{ width: `${latest.kvCacheUsagePerc}%` }}
                    />
                  </div>
                </div>

                {/* Metric 2 */}
                <div className="bg-paper-background p-4 rounded-xl border border-outline-clay-light/60 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-mono text-[10.5px] text-brand-secondary block" title="vllm:num_requests_running">
                          vllm:num_requests_running
                        </span>
                        <span className="font-serif text-[12px] text-brand-primary-light block leading-none mt-1">
                          运行状态请求数
                        </span>
                      </div>
                      <Cpu className="h-4 w-4 text-emerald-custom mt-0.5" />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between mt-4">
                    <span className="font-serif text-2xl font-bold text-emerald-custom">{latest.numRequestsRunning}</span>
                    <span className="text-[10px] font-sans text-brand-secondary">Avg: {metricsStats.avgRunningReqs}</span>
                  </div>
                  <span className="text-[9.5px] font-mono text-brand-secondary mt-2 leading-none block">
                    * Active decoding steps parallelized in vLLM scheduler block.
                  </span>
                </div>

                {/* Metric 3 */}
                <div className="bg-paper-background p-4 rounded-xl border border-outline-clay-light/60 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start">
                      <div>
                        <span className="font-mono text-[10.5px] text-brand-secondary block" title="vllm:num_requests_waiting">
                          vllm:num_requests_waiting
                        </span>
                        <span className="font-serif text-[12px] text-brand-primary-light block leading-none mt-1">
                          等待区请求数
                        </span>
                      </div>
                      <Server className="h-4 w-4 text-brand-secondary mt-0.5" />
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between mt-4">
                    <span className={`font-serif text-2xl font-bold ${getQueueColor(latest.numRequestsWaiting)}`}>
                      {latest.numRequestsWaiting}
                    </span>
                    <span className="text-[10px] font-sans text-brand-secondary">Avg: {metricsStats.avgWaitingReqs}</span>
                  </div>
                  <span className="text-[9.5px] font-mono text-brand-secondary mt-2 leading-none block">
                    * Pending requests backlogged from maximum token sequencing limits.
                  </span>
                </div>

              </div>

              {/* Chart: Bar and Line representation */}
              <div className="bg-paper-background p-4 rounded-xl border border-outline-clay-light/40 text-xs font-mono">
                <span className="font-sans text-[11px] text-brand-secondary font-medium block mb-2">Scheduler Concurrent Backlogs (Running vs Waiting Concurrency)</span>
                <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartHistory} margin={{ top: 5, right: 10, left: 0, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e7e2dc" />
                      <XAxis
                        dataKey="chartTime"
                        stroke="#88726c"
                        minTickGap={18}
                        interval="preserveStartEnd"
                        angle={-20}
                        textAnchor="end"
                        height={44}
                      />
                      <YAxis stroke="#88726c" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#fef8f2',
                          borderRadius: '10px',
                          borderColor: '#dbc1b9',
                          fontFamily: 'Inter, sans-serif',
                        }}
                      />
                      <Legend wrapperStyle={{ fontFamily: 'Inter, sans-serif', fontSize: '11px' }} />
                      <Bar dataKey="numRequestsRunning" name="Running Steps (执行中并发)" fill="#006b5f" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="numRequestsWaiting" name="Queued Pending (等待中并发)" fill="#99462a" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

      </div>
    </div>
  );
}
