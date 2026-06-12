/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion } from 'motion/react';
import { Thermometer, Fan, Settings, ToggleLeft, ToggleRight, Check } from 'lucide-react';
import { EnvironmentalTelemetry, FanSpeeds } from '../types';

interface EnvironmentPanelProps {
  env: EnvironmentalTelemetry;
  fans: FanSpeeds;
}

export default function EnvironmentPanel({
  env,
  fans,
}: EnvironmentPanelProps) {

  // Sensors mapping for dynamic rendering
  const sensors = [
    { label: 'CPU Package', temp: env.cpuPackage, limit: 95 },
    { label: 'CPU Core (Avg)', temp: env.cpuCore, limit: 90 },
    { label: 'GPU Core', temp: env.gpuCore, limit: 85 },
    { label: 'GPU Hotspot (est.)', temp: env.gpuHotspot, limit: 105 },

    { label: 'NVMe Boot', temp: env.nvmeBoot, limit: 75 },
    { label: 'NVMe Storage', temp: env.nvmeStorage, limit: 75 },
    { label: 'VRM Zone', temp: env.vrmZone, limit: 85 },
    { label: 'Chipset', temp: env.chipset, limit: 80 },
    { label: 'Motherboard', temp: env.motherboard, limit: 65 },
  ];

  // Fan lists mapping
  const fanList = [
    { label: 'CPU Fan', rpm: fans.cpuFan, max: 2000, color: 'bg-outline-clay', unit: 'RPM' },
    { label: 'Case Fans 1 (x3)', rpm: fans.caseFan3a, max: 1500, color: 'bg-outline-clay', unit: 'RPM' },
    { label: 'Case Fans 2 (x3)', rpm: fans.caseFan3b, max: 1500, color: 'bg-outline-clay', unit: 'RPM' },
    { label: 'Case Fans 3 (x4)', rpm: fans.caseFan4, max: 1500, color: 'bg-outline-clay', unit: 'RPM' },
    { label: 'X570 Fan', rpm: fans.x570Fan, max: 3000, color: 'bg-emerald-container', unit: 'RPM' },
    { label: 'GPU Fan', rpm: fans.gpuFan, max: 100, color: 'bg-outline-clay', unit: '%' },
  ];

  return (
    <div className="flex flex-col gap-6" id="environmental-panel">
      
      {/* Title */}
      <h3 className="font-serif text-3xl font-medium text-ink-charcoal mb-2 flex items-center gap-2">
        <Thermometer className="text-brand-primary h-7 w-7" />
        Environmental Monitor
      </h3>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Temperature Sensors Grid Column (left) */}
        <div className="flex flex-col gap-4">
          <div className="flex justify-between items-center mb-2">
            <h4 className="font-serif text-xl font-medium text-ink-charcoal flex items-center gap-2">
              <Thermometer className="h-5 w-5 text-brand-primary-light" />
              Temperature Sensors
            </h4>
            <span className="text-xs text-brand-secondary font-sans font-medium">9 active nodes</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            {sensors.map((sensor, idx) => {
              const hotThreshold = sensor.limit * 0.82;
              const isCrit = sensor.temp >= hotThreshold;
              
              return (
                <motion.div
                  key={sensor.label}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2, delay: idx * 0.03 }}
                  className="bg-paper-container-lowest p-4 rounded-xl border border-outline-clay-light shadow-ambient text-center hover:border-brand-primary/30 transition-colors h-28 flex flex-col items-center justify-between"
                >
                  <span className="font-sans text-xs text-brand-secondary mb-1 block truncate">
                    {sensor.label}
                  </span>
                  <span
                    className={`font-serif text-2xl font-semibold block tracking-tight ${
                      isCrit ? 'text-brand-primary-light font-bold animate-pulse' : 'text-ink-charcoal'
                    }`}
                  >
                    {sensor.temp}°C
                  </span>
                  {/* Miniature progress representing warning load */}
                  <div className="w-8 h-1 bg-paper-container rounded-full mx-auto mt-2 overflow-hidden">
                    <div
                      className={`h-full ${isCrit ? 'bg-brand-primary-light' : 'bg-brand-secondary/40'}`}
                      style={{ width: `${Math.min((sensor.temp / sensor.limit) * 100, 100)}%` }}
                    />
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Fan Control & Management Area (right) */}
        <div className="flex flex-col gap-4">
          <div className="flex justify-between items-center mb-2">
            <h4 className="font-serif text-xl font-medium text-ink-charcoal flex items-center gap-2">
              <Fan className="h-5 w-5 text-brand-secondary" />
              Fan Controllers & Policy
            </h4>

            <span className="text-xs text-emerald-custom font-sans font-medium bg-paper-container px-3 py-1.5 rounded-full">Read-only Monitor</span>
          </div>

          <div className="bg-paper-container-low p-6 rounded-xl border border-outline-clay-light shadow-ambient flex flex-col justify-between">
            
            {/* Display list of fan speed values */}
            <div className="grid gap-4 content-start" id="fan-rpm-listings">
              {fanList.map((fan) => {
                const rpmPercent = (fan.rpm / fan.max) * 100;
                return (
                  <div key={fan.label} id={`fan-${fan.label.toLowerCase().replace(/\s+/g, '-')}`}>
                    <div className="flex justify-between mb-1.5 items-center">
                      <span className="font-sans text-xs font-medium text-brand-secondary">
                        {fan.label}
                      </span>
                      <span className="font-mono text-xs text-ink-charcoal font-semibold tracking-tight">
                        {fan.rpm} {fan.unit}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-paper-container rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${rpmPercent}%` }}
                        transition={{ duration: 0.4 }}
                        className={`h-full rounded-full ${fan.color}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
