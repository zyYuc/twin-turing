/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion } from 'motion/react';
import { Play, RotateCcw, AlertOctagon, Trash, Layers, HelpCircle, Activity } from 'lucide-react';
import { ModelConfig } from '../types';
// Model list comes from backend, no longer imported from data.ts

interface SimulatorControlsProps {
  activeModel: ModelConfig;
  requestRate: number;
  complexity: number;
  benchmarking: boolean;
  nodeHealthStatus: 'Healthy' | 'Loading' | 'Error';
  // onModelChange removed - model is read-only from backend
  onRequestRateChange: (rate: number) => void;
  onComplexityChange: (comp: number) => void;
  onBenchmarkToggle: () => void;
  onPurgeKVCache: () => void;
  onRebootNode: () => void;
}

export default function SimulatorControls({
  activeModel,
  requestRate,
  complexity,
  benchmarking,
  nodeHealthStatus,
  // onModelChange removed - model is read-only
  onRequestRateChange,
  onComplexityChange,
  onBenchmarkToggle,
  onPurgeKVCache,
  onRebootNode,
}: SimulatorControlsProps) {

  const isModelLoading = nodeHealthStatus === 'Loading';

  return (
    <div className="bg-paper-container rounded-xl p-5 border border-outline-clay-light shadow-ambient flex flex-col gap-6" id="simulator-controls-panel">
      
      {/* Simulation Engine Title */}
      <div className="flex items-center gap-2 border-b border-outline-clay-light pb-3">
        <Activity className="h-5 w-5 text-brand-primary" />
        <h4 className="font-serif text-lg font-medium text-ink-charcoal">
          Telemetry Controls
        </h4>
      </div>

      {/* Node Status Indicator */}
      <div className="flex items-center justify-between bg-paper-container-low p-3 rounded-lg border border-outline-clay-light">
        <span className="font-sans text-xs text-brand-secondary font-medium">Node Telemetry status:</span>
        <div className="flex items-center gap-1.5">
          {nodeHealthStatus === 'Healthy' && (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-custom animate-pulse" />
              <span className="font-sans text-xs text-emerald-custom font-bold">Online & Stable</span>
            </>
          )}
          {nodeHealthStatus === 'Loading' && (
            <>
              <span className="w-2 h-2 rounded-full bg-brand-primary animate-ping" />
              <span className="font-sans text-xs text-brand-primary font-bold">Model Reloading...</span>
            </>
          )}
          {nodeHealthStatus === 'Error' && (
            <>
              <span className="w-2 h-2 rounded-full bg-brand-primary-light" />
              <span className="font-sans text-xs text-brand-primary-light font-bold">Fault Warning</span>
            </>
          )}
        </div>
      </div>

      {/* Model Selection Options */}
      <div className="flex flex-col gap-2">
        <label className="font-sans text-xs font-semibold text-brand-secondary flex items-center gap-1">
          <Layers className="h-3.5 w-3.5" />
          vLLM Load Model Weight Config
        </label>
        <div
          id="model-selector"
          className="w-full font-sans text-xs p-2.5 bg-paper-container-lowest border border-outline-clay-light rounded-lg text-ink-charcoal"
        >
          <span className="font-medium">{activeModel.name}</span>
          <span className="text-brand-secondary ml-2">({activeModel.size})</span>
        </div>
        {/* Helper layout tags with selected model parameters */}
        <div className="bg-paper-container-lowest/50 p-3 rounded-md border border-outline-clay-light/50 flex flex-col gap-1.5 font-sans text-[11px] text-brand-secondary">
          <div className="flex justify-between">
            <span>Minimum Model Footprint:</span>
            <span className="font-semibold text-ink-charcoal font-mono">{activeModel.vramBase} GB VRAM</span>
          </div>
          <div className="flex justify-between">
            <span>Tensor Parallelism Index:</span>
            <span className="font-semibold text-brand-primary font-mono">TP={activeModel.recommendedTP} ({activeModel.recommendedTP === 2 ? 'Dual-GPU load' : 'Single-GPU load'})</span>
          </div>
          <div className="flex justify-between">
            <span>Context Limit:</span>
            <span className="font-semibold text-ink-charcoal font-mono">{activeModel.contextLength.toLocaleString()} tokens</span>
          </div>
        </div>
      </div>

      {/* Request Speed Rate Slider */}
      <div className="flex flex-col gap-2">
        <div className="flex justify-between items-baseline">
          <label className="font-sans text-xs font-semibold text-brand-secondary">
            Concurrent Request Rate
          </label>
          <span className="font-mono text-xs font-bold text-ink-charcoal bg-paper-container-high px-2 py-0.5 rounded-sm">
            {requestRate} QPS
          </span>
        </div>
        <input
          id="simulation-request-rate"
          type="range"
          min="0"
          max="20"
          value={requestRate}
          disabled={isModelLoading}
          onChange={(e) => onRequestRateChange(parseFloat(e.target.value))}
          className="w-full h-1.5 bg-paper-container-high rounded-full appearance-none cursor-pointer accent-brand-primary disabled:opacity-50"
        />
        <span className="text-[10px] text-brand-secondary">
          {requestRate === 0
            ? 'No traffic. GPUs remain in IDLE state.'
            : `API traffic generates continuous core calculations and warmth.`}
        </span>
      </div>

      {/* KV cache complexity slider */}
      <div className="flex flex-col gap-2">
        <div className="flex justify-between items-baseline">
          <label className="font-sans text-xs font-semibold text-brand-secondary">
            KV Cache Context Depth
          </label>
          <span className="font-mono text-xs font-bold text-ink-charcoal bg-paper-container-high px-2 py-0.5 rounded-sm">
            {complexity}%
          </span>
        </div>
        <input
          id="simulation-complexity"
          type="range"
          min="0"
          max="100"
          value={complexity}
          disabled={isModelLoading}
          onChange={(e) => onComplexityChange(parseInt(e.target.value))}
          className="w-full h-1.5 bg-paper-container-high rounded-full appearance-none cursor-pointer accent-brand-primary disabled:opacity-50"
        />
        <span className="text-[10px] text-brand-secondary">
          Increasing context depth consumes higher key-value reservation buffers (VRAM).
        </span>
      </div>

      {/* Primary Simulator Controls Trigger Area */}
      <div className="flex flex-col gap-3 pt-2 border-t border-outline-clay-light/60">
        
        {/* Toggle Stress Benchmark */}
        <button
          id="btn-stress-test"
          disabled={isModelLoading}
          onClick={onBenchmarkToggle}
          className={`flex items-center justify-center gap-2 p-2.5 rounded-full font-sans text-xs font-semibold transition-all shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 ${
            benchmarking
              ? 'bg-brand-primary-light text-paper-container-lowest hover:bg-brand-primary cursor-pointer'
              : 'bg-ink-charcoal text-white hover:bg-black cursor-pointer'
          } disabled:opacity-50`}
        >
          <RotateCcw className={`h-4 w-4 ${benchmarking ? 'animate-spin' : ''}`} />
          {benchmarking ? 'Halt GPU Benchmark Stressor' : 'Run 10s GPU Silicon Benchmark'}
        </button>

        <div className="grid grid-cols-2 gap-2 mt-1">
          {/* Purge Cache Button */}
          <button
            id="btn-purge-cache"
            onClick={onPurgeKVCache}
            disabled={isModelLoading || complexity === 0}
            className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-full border border-outline-clay font-sans text-[11px] font-medium text-brand-secondary hover:text-brand-primary hover:bg-paper-container-lowest transition-all disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
            title="Schedules garbage collection to release unreferenced key-value tensors"
          >
            <Trash className="h-3.5 w-3.5" />
            Purge KV Cache
          </button>

          {/* Reboot Node Button */}
          <button
            id="btn-reboot-node"
            disabled={isModelLoading}
            onClick={onRebootNode}
            className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-full border border-brand-primary-light font-sans text-[11px] font-medium text-brand-primary hover:bg-brand-primary hover:text-white transition-all disabled:opacity-45 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            Reload Model
          </button>
        </div>
        
      </div>
    </div>
  );
}
