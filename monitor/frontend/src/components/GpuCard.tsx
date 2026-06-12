/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion } from 'motion/react';
import { Cpu, Layers, Zap, Fan, Thermometer } from 'lucide-react';
import { GpuTelemetry } from '../types';

interface GpuCardProps {
  gpu: GpuTelemetry;
}

export default function GpuCard({ gpu }: GpuCardProps) {
  const isHot = gpu.temp >= 70;
  const isOverworked = gpu.coreUtil >= 90;

  // Percentage calculations
  const vramPercent = (gpu.vramAlloc / gpu.vramTotal) * 100;
  const powerPercent = (gpu.powerDraw / gpu.powerMax) * 100;

  return (
    <motion.div
      id={`gpu-card-${gpu.id}`}
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: gpu.id * 0.1 }}
      className="bg-paper-container-lowest rounded-xl p-6 shadow-ambient border border-outline-clay-light transition-all hover:shadow-md hover:border-outline-clay"
    >
      {/* Header of GPU Card */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-6 border-b border-paper-container pb-4">
        <div>
          <h4 className="flex items-center gap-2 font-serif text-2xl font-medium text-ink-charcoal">
            <Cpu className="text-brand-primary h-6 w-6 stroke-[1.8]" />
            {gpu.name}
          </h4>
          <div className="flex gap-4 font-sans text-xs text-brand-secondary mt-1 tracking-wide">
            <span className="bg-paper-container px-2 py-0.5 rounded-md font-mono text-[10px]">
              {gpu.pcie}
            </span>
            <span className="font-mono bg-paper-container px-2 py-0.5 rounded-md text-[10px]">
              Bus: {gpu.busId}
            </span>
          </div>
        </div>

        {/* Thermostat readout */}
        <div className="flex items-center gap-2 self-end sm:self-auto">
          <Thermometer
            className={`h-7 w-7 transition-colors ${
              isHot ? 'text-brand-primary-light animate-pulse' : 'text-brand-secondary'
            }`}
          />
          <div className="text-right">
            <span
              className={`font-serif text-3xl font-semibold tracking-tight ${
                isHot ? 'text-brand-primary-light' : 'text-ink-charcoal'
              }`}
            >
              {gpu.temp}°C
            </span>
          </div>
        </div>
      </div>

      {/* Primary Telemetry Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        
        {/* Core Utilization */}
        <div className="flex flex-col" id={`gpu-${gpu.id}-util-section`}>
          <span className="font-sans text-xs text-brand-secondary font-medium mb-1.5 flex items-center gap-1">
            <Cpu className="h-4 w-4 text-brand-secondary stroke-[1.8]" /> Core Util
          </span>
          <div className="flex items-baseline gap-1 mb-2">
            <span className="font-serif text-3xl font-medium text-ink-charcoal">
              {gpu.coreUtil}
            </span>
            <span className="font-sans text-xs text-brand-secondary">%</span>
          </div>
          <div className="w-full h-2.5 bg-paper-container rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${gpu.coreUtil}%` }}
              transition={{ duration: 0.5 }}
              className={`h-full rounded-full ${
                isOverworked ? 'bg-brand-primary-light' : 'bg-emerald-container'
              }`}
            />
          </div>
        </div>

        {/* VRAM Allocation */}
        <div className="flex flex-col" id={`gpu-${gpu.id}-vram-section`}>
          <span className="font-sans text-xs text-brand-secondary font-medium mb-1.5 flex items-center gap-1">
            <Layers className="h-4 w-4 text-brand-secondary stroke-[1.8]" /> VRAM Alloc
          </span>
          <div className="flex items-baseline gap-1 mb-2">
            <span className="font-serif text-3xl font-medium text-ink-charcoal">
              {gpu.vramAlloc}
            </span>
            <span className="font-sans text-xs text-brand-secondary font-mono tracking-tight">
              GB / {gpu.vramTotal}GB
            </span>
          </div>
          <div className="w-full h-2.5 bg-paper-container rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${vramPercent}%` }}
              transition={{ duration: 0.5 }}
              className={`h-full rounded-full ${
                vramPercent > 80 ? 'bg-brand-primary-light' : 'bg-brand-primary'
              }`}
            />
          </div>
        </div>

        {/* Power Draw */}
        <div className="flex flex-col" id={`gpu-${gpu.id}-power-section`}>
          <span className="font-sans text-xs text-brand-secondary font-medium mb-1.5 flex items-center gap-1">
            <Zap className="h-4 w-4 text-brand-secondary stroke-[1.8]" /> Power Draw
          </span>
          <div className="flex items-baseline gap-1 mb-2">
            <span className="font-serif text-3xl font-medium text-ink-charcoal">
              {gpu.powerDraw}
            </span>
            <span className="font-sans text-xs text-brand-secondary font-mono tracking-tight">
              W / {gpu.powerMax}W
            </span>
          </div>
          <div className="w-full h-2.5 bg-paper-container rounded-full overflow-hidden relative">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${powerPercent}%` }}
              transition={{ duration: 0.5 }}
              className="h-full rounded-full bg-paper-container-high relative overflow-hidden"
            >
              <div
                className={`absolute inset-0 bg-gradient-to-r ${
                  powerPercent > 80
                    ? 'from-brand-primary-light/40 to-brand-primary-light'
                    : 'from-brand-primary/25 to-brand-primary'
                } rounded-full`}
              />
            </motion.div>
          </div>
        </div>

        {/* Fan Speed */}
        <div className="flex flex-col" id={`gpu-${gpu.id}-fan-section`}>
          <span className="font-sans text-xs text-brand-secondary font-medium mb-1.5 flex items-center gap-1">
            <Fan className="h-4 w-4 text-brand-secondary stroke-[1.8]" /> Fan Speed
          </span>
          <div className="flex items-baseline gap-1 mb-2">
            <span className="font-serif text-3xl font-medium text-ink-charcoal">
              {gpu.fanSpeed}
            </span>
            <span className="font-sans text-xs text-brand-secondary">%</span>
          </div>
          <div className="w-full h-2.5 bg-paper-container rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${gpu.fanSpeed}%` }}
              transition={{ duration: 0.5 }}
              className="h-full rounded-full bg-outline-clay"
            />
          </div>
        </div>

      </div>
    </motion.div>
  );
}
