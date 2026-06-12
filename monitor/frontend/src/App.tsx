/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Activity, ShieldCheck, RefreshCw, Server, Terminal, Cpu, HardDrive } from 'lucide-react';

import { ServerLog, HistoryPoint, ModelConfig } from './types';
// Model list now comes from backend, no longer from data.ts
import { fetchStatus, statusToSnapshot, type ApiStatus } from './backend';

import GpuCard from './components/GpuCard';
import EnvironmentPanel from './components/EnvironmentPanel';
import SimulatorControls from './components/SimulatorControls';
import LogsTab from './components/LogsTab';
import AnalyticsTab from './components/AnalyticsTab';
import type { MonitorSnapshot } from './backend';

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'analytics' | 'logs'>('dashboard');
  const [activeModel, setActiveModel] = useState<ModelConfig>({ id: 'loading', name: 'Loading...', size: '', type: 'dense', contextLength: 0, recommendedTP: 1, vramBase: 0 });
  const [telemetry, setTelemetry] = useState<MonitorSnapshot['telemetry'] | null>(null);
  const [logs, setLogs] = useState<ServerLog[]>([]);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [status, setStatus] = useState<ApiStatus | null>(null);
  const [nodeHealthStatus, setNodeHealthStatus] = useState<'Healthy' | 'Loading' | 'Error'>('Loading');
  const [modelLoadProgress, setModelLoadProgress] = useState<number>(0);
  const [fanPolicy, setFanPolicy] = useState<'auto' | 'manual'>('auto');
  const [manualFanSpeed, setManualFanSpeed] = useState<number>(50);
  const [statusLine, setStatusLine] = useState('正在连接监控后端');
  const [requestRate, setRequestRate] = useState<number>(0);
  const [complexity, setComplexity] = useState<number>(0);
  const [benchmarking, setBenchmarking] = useState<boolean>(false);

  const fetchAndApplyStatus = async () => {
    const status = await fetchStatus();
    setStatus(status);
    const snapshot = statusToSnapshot(status);
    setActiveModel(snapshot.activeModel);
    setTelemetry(snapshot.telemetry);
    setLogs((prev) => {
      const merged = [...snapshot.logs, ...prev.filter((l) => !snapshot.logs.find((x) => x.id === l.id))];
      return merged.slice(0, 200);
    });
    setHistory((prev) => {
      const next = [...prev, snapshot.historyPoint];
      return next.slice(-48);
    });
    setNodeHealthStatus(snapshot.nodeHealth);
    setModelLoadProgress(snapshot.modelLoadProgress);
    setStatusLine(status.startup?.detail || '监控正常');
    return status;
  };

  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      try {
        const status = await fetchAndApplyStatus();
        if (cancelled) return;
      } catch (err) {
        if (cancelled) return;
        setNodeHealthStatus('Error');
        setStatusLine(err instanceof Error ? err.message : '后端连接失败');
      }
    };
    tick();
    const timer = setInterval(tick, 2000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const handlePurgeKVCache = async () => {
    try {
      const res = await fetch('/api/purge-kv-cache', { method: 'POST' });
      const data = await res.json();
      const type = data.status === 'ok' ? 'info' : 'warn';
      setLogs((prev) => [{ id: `purge-${Date.now()}`, timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }), type, message: data.detail || 'Purge completed', source: 'user' }, ...prev].slice(0, 200));
    } catch (err) {
      setLogs((prev) => [{ id: `purge-err-${Date.now()}`, timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }), type: 'error', message: err instanceof Error ? err.message : 'Purge failed', source: 'user' }, ...prev].slice(0, 200));
    }
  };
  const handleRebootNode = async () => {
    try {
      const res = await fetch('/api/reload-model', { method: 'POST' });
      const data = await res.json();
      const type = data.status === 'ok' ? 'info' : 'error';
      setLogs((prev) => [{ id: `reload-${Date.now()}`, timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }), type, message: data.detail || 'Model reloaded', source: 'user' }, ...prev].slice(0, 200));
      // Reset health to Loading since service is restarting
      setNodeHealthStatus('Loading');
      setModelLoadProgress(0);
    } catch (err) {
      setLogs((prev) => [{ id: `reload-err-${Date.now()}`, timestamp: new Date().toLocaleTimeString('en-US', { hour12: false }), type: 'error', message: err instanceof Error ? err.message : 'Reload failed', source: 'user' }, ...prev].slice(0, 200));
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-paper-background antialiased selection:bg-brand-primary/25 selection:text-ink-charcoal">
      
      {/* Editorial Styled Top Header */}
      <header className="w-full bg-paper-container-lowest border-b border-outline-clay-light sticky top-0 z-50 shadow-sm" id="global-navigation-header">
        <div className="max-w-container-max mx-auto px-margin-mobile md:px-margin-desktop py-4 flex flex-col md:flex-row justify-between items-center gap-4">
          
          {/* Logo brand */}
          <div className="flex flex-col md:flex-row items-center gap-2 md:gap-8 w-full md:w-auto">
            <h1 className="font-serif text-3xl font-semibold text-brand-primary m-0 flex items-center gap-2 cursor-pointer" onClick={() => setActiveTab('dashboard')}>
              <Activity className="text-brand-primary h-8 w-8 stroke-[2.2] animate-pulse" />
              VLLM Monitor
            </h1>

            {/* Top tabs */}
            <nav className="flex overflow-x-auto w-full md:w-auto gap-1 pb-2 md:pb-0 no-scrollbar" id="primary-menu-nav">
              {[
                { id: 'dashboard', label: 'Monitor' },
                { id: 'analytics', label: 'Analytics' },
                { id: 'logs', label: 'Live Logs' },
              ].map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`nav-link-${tab.id}`}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`px-4 py-2 font-sans text-xs font-semibold rounded-full tracking-wide transition-all uppercase cursor-pointer ${
                      isActive
                        ? 'bg-brand-primary text-white shadow-sm'
                        : 'text-brand-secondary hover:text-brand-primary hover:bg-paper-container font-medium'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Node Info / Diagnostics status indicator */}
          <div className="flex items-center gap-4 hidden md:flex" id="node-system-status-indicator">
            <div className="text-right">
              <div className="font-sans text-xs font-bold text-ink-charcoal tracking-wide flex items-center justify-end gap-1.5">
                <Server className="h-3.5 w-3.5 text-brand-secondary" />
                <span>Local-vLLM</span>
              </div>
              <div className="font-sans text-[11px] text-emerald-custom flex items-center justify-end gap-1.5 font-bold mt-0.5">
                {nodeHealthStatus === 'Healthy' ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-emerald-custom shadow-[0_0_8px_rgba(0,107,95,0.4)] animate-pulse" />
                    Healthy
                  </>
                ) : nodeHealthStatus === 'Loading' ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-brand-primary-light animate-ping" />
                    Warmup Reloading
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-brand-primary-light" />
                    Anomalous Warn
                  </>
                )}
              </div>
            </div>
          </div>

        </div>
      </header>

      {/* Main Container View Canvas */}
      <main className="flex-grow max-w-container-max mx-auto w-full p-margin-mobile md:p-margin-desktop space-y-8">
        
        {/* Hardware Focus title card headings */}
        <header className="mb-4" id="headline-intro">
          <h2 className="font-serif text-4xl font-semibold tracking-tight text-ink-dark mb-1">
                {activeTab === 'dashboard' && 'Hardware Focus'}
            {activeTab === 'analytics' && 'Performance Analytics'}
            {activeTab === 'logs' && 'Logger Diagnostics'}
          </h2>
          <p className="font-serif text-base text-brand-secondary leading-relaxed">
            {activeTab === 'dashboard' && 'Real-time telemetry, model operations workload and hardware env states.'}
            {activeTab === 'analytics' && 'Insight charts monitoring cache performance, computation throughput, and power draws.'}
            {activeTab === 'logs' && 'Standard out engine buffers tracking tensor parallel scheduler processes.'}
          </p>
        </header>

        {/* Dynamic transitions and state viewport */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === 'dashboard' && (
              <div className="space-y-8" id="dashboard-tab-window">
                {!telemetry && (
                  <section className="bg-paper-container-low border border-outline-clay-light rounded-xl p-6 shadow-ambient">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="font-sans text-xs uppercase tracking-widest text-brand-secondary">Loading</p>
                        <h3 className="font-serif text-2xl font-medium text-ink-charcoal mt-1">正在连接监控后端</h3>
                        <p className="font-serif text-sm text-brand-secondary mt-1">{statusLine}</p>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-xs text-brand-secondary">Node status</div>
                        <div className={`mt-1 font-semibold ${nodeHealthStatus === 'Error' ? 'text-brand-primary-light' : 'text-emerald-custom'}`}>
                          {nodeHealthStatus}
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 h-2 rounded-full bg-paper-container overflow-hidden">
                      <div className="h-full bg-brand-primary transition-all" style={{ width: `${Math.max(4, modelLoadProgress)}%` }} />
                    </div>
                  </section>
                )}
                
                {/* Live Logs Miniature Segment Widget (Full Width Banner) */}
                <div
                  className="bg-[#2A2826] rounded-xl p-5 shadow-lg w-full h-[185px] flex flex-col relative overflow-hidden border border-[#3C3A38] mb-8 cursor-pointer group"
                  onClick={() => setActiveTab('logs')}
                  id="dashboard-live-log-summary"
                  title="Click to view detailed console log manager"
                >
                  <div className="flex justify-between items-center mb-3 border-b border-[#3C3A38] pb-2">
                    <h4 className="font-sans text-xs text-[#E7E2DC] font-bold flex items-center gap-2">
                      <Terminal className="h-4 w-4 text-[#7df7e3] stroke-[1.8]" />
                      Live Engine Stream
                    </h4>
                    <span className="flex h-2.5 w-2.5 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#7df7e3] opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#7df7e3]"></span>
                    </span>
                  </div>

                  <div className="font-mono text-[12px] text-[#C9C6C2] leading-relaxed overflow-y-auto flex-1 flex flex-col space-y-1 pr-4">
                    {logs.slice(-5).map((log) => {
                      let tagColor = 'text-[#7df7e3]';
                      if (log.type === 'warn') tagColor = 'text-[#ffb59e]';
                      else if (log.type === 'error') tagColor = 'text-[#ff5f56] font-bold animate-pulse';

                      return (
                        <p key={log.id} className="whitespace-pre-wrap break-words leading-snug">
                          <span className="text-[#88726C] mr-2">[{log.timestamp}]</span>
                          <span className={`${tagColor} font-bold mr-1.5`}>[{log.type.toUpperCase()}]</span>
                          {log.message}
                        </p>
                      );
                    })}
                  </div>
                </div>

                {/* vLLM Model Loading Progress Widget */}
                <div className="bg-paper-container-low border border-outline-clay-light/60 rounded-xl p-4 shadow-ambient mb-8 flex flex-col gap-3">
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2">
                       <div className={`h-2.5 w-2.5 rounded-full relative ${nodeHealthStatus === 'Loading' ? 'bg-amber-500 animate-pulse' : 'bg-emerald-custom'}`}>
                         {nodeHealthStatus === 'Loading' && (
                           <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75 animate-bounce"></span>
                         )}
                       </div>
                       <span className="font-sans text-[11px] font-bold text-ink-charcoal uppercase tracking-wider">
                         {nodeHealthStatus === 'Loading' ? 'vLLM weights loading sequence' : 'vLLM Engine Status'}
                       </span>
                    </div>
                    <span className="font-mono text-xs font-semibold text-brand-primary">
                      {nodeHealthStatus === 'Loading' ? `Loading Weights: ${modelLoadProgress}%` : 'Model Weights Sync (100%)'}
                    </span>
                  </div>

                  {/* Progress track */}
                  <div className="w-full bg-paper-container h-3 rounded-full overflow-hidden border border-outline-clay/20 relative">
                    <div 
                      className={`h-full rounded-full transition-all duration-300 relative ${
                        nodeHealthStatus === 'Loading' 
                          ? 'bg-amber-500 bg-[linear-gradient(45deg,rgba(255,255,255,0.15)_25%,transparent_25%,transparent_50%,rgba(255,255,255,0.15)_50%,rgba(255,255,255,0.15)_75%,transparent_75%,transparent)] bg-[length:16px_16px] animate-stripes' 
                          : 'bg-emerald-custom'
                      }`} 
                      style={{ width: `${modelLoadProgress}%` }} 
                    />
                  </div>

                  <div className="flex justify-between items-center text-[11px] font-mono text-[#5f5e5b]">
                    <span>
                      {nodeHealthStatus === 'Loading' 
                        ? 'CUDA worker threads allocating pipeline partitions...' 
                        : 'GPU weights allocated & tensor-parallel clusters fully synchronized.'
                      }
                    </span>
                    <span className="font-sans font-semibold text-ink-charcoal text-[11.5px] bg-[#f2ede7] px-2.5 py-0.5 rounded border border-[#dbc1b9]/40">
                      Active: {activeModel.name}
                    </span>
                  </div>
                </div>

                {/* Dashboard Multi Grid Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  
                  {/* Left GPU Clusters Area Column (Takes 2/3 wide on desktop) */}
                  <div className="lg:col-span-2 space-y-8" id="gpu-cluster-viewport">
                    
                    {/* GPU Arrays Container Title */}
                    <div className="flex flex-col gap-6">
                      <div className="flex justify-between items-baseline mb-1">
                        <h3 className="font-serif text-3xl font-medium text-ink-charcoal">
                          GPU Compute Array
                        </h3>
                        <span className="font-sans text-xs font-bold text-brand-secondary bg-paper-container px-3.5 py-1 rounded-full uppercase tracking-wide">
                          {activeModel.recommendedTP === 2 ? '2 GPUs Active (TP=2)' : '1 GPU Active (Standby TPU)'}
                        </span>
                      </div>

                      {/* GPU Cards layout */}
                      {telemetry && (
                        <>
                          <GpuCard gpu={telemetry.gpu0} />
                          <GpuCard gpu={telemetry.gpu1} />
                        </>
                      )}
                    </div>

                    {/* Shared overall node specifications (Host Status overview) */}
                    <div className="space-y-4">
                      <h3 className="font-serif text-xl font-medium text-ink-charcoal mb-2">
                        Host Status Overview
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4" id="host-specifications-summary">
                        
                        {/* CPU */}
                        <div className="bg-paper-container-low p-5 rounded-xl border border-outline-clay-light shadow-ambient">
                          <div className="flex items-center gap-2 mb-3">
                            <Cpu className="h-4.5 w-4.5 text-brand-secondary" />
                            <span className="font-sans text-xs text-ink-charcoal font-bold tracking-wide">CPU Processing</span>
                          </div>
                          <div className="flex items-baseline gap-1.5 mb-2">
                        <span className="font-serif text-3xl font-semibold text-ink-charcoal">
                              {Math.round(status?.host?.cpu?.usage_percent ?? 0)}%
                            </span>
                            <span className="font-sans text-[11px] text-brand-secondary font-semibold font-mono">
                              {status?.host?.cpu?.cores_logical ?? 0} logical cores
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-paper-container rounded-full overflow-hidden">
                            <div
                              className="h-full bg-outline-clay rounded-full"
                              style={{ width: `${Math.max(0, Math.min(100, status?.host?.cpu?.usage_percent ?? 0))}%` }}
                            />
                          </div>
                        </div>

                        {/* RAM */}
                        <div className="bg-paper-container-low p-5 rounded-xl border border-outline-clay-light shadow-ambient">
                          <div className="flex items-center gap-2 mb-3">
                            <Cpu className="h-4.5 w-4.5 text-brand-secondary" />
                            <span className="font-sans text-xs text-ink-charcoal font-bold tracking-wide">System RAM</span>
                          </div>
                          <div className="flex items-baseline gap-1.5 mb-2">
                            <span className="font-serif text-3xl font-semibold text-ink-charcoal">
                              {(status?.host?.memory?.used_mib ?? 0).toFixed(1)}
                            </span>
                            <span className="font-sans text-[11px] text-brand-secondary font-semibold font-mono">
                              MiB / {(status?.host?.memory?.total_mib ?? 0).toFixed(1)} MiB
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-paper-container rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-container rounded-full"
                              style={{ width: `${Math.max(0, Math.min(100, status?.host?.memory?.used_percent ?? 0))}%` }}
                            />
                          </div>
                        </div>

                        {/* Disk RAID */}
                        <div className="bg-paper-container-low p-5 rounded-xl border border-outline-clay-light shadow-ambient">
                          <div className="flex items-center gap-2 mb-3">
                            <HardDrive className="h-4.5 w-4.5 text-brand-secondary" />
                            <span className="font-sans text-xs text-ink-charcoal font-bold tracking-wide">System Storage</span>
                          </div>
                          <div className="flex items-baseline gap-1.5 mb-2">
                            <span className="font-serif text-3xl font-semibold text-ink-charcoal">
                              {(status?.host?.disk?.used_gib ?? 0).toFixed(1)}
                            </span>
                            <span className="font-sans text-[11px] text-brand-secondary font-semibold font-mono">
                              GiB / {(status?.host?.disk?.total_gib ?? 0).toFixed(1)} GiB
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-paper-container rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-container rounded-full"
                              style={{ width: `${Math.max(0, Math.min(100, status?.host?.disk?.used_percent ?? 0))}%` }}
                            />
                          </div>
                        </div>

                      </div>
                    </div>

                    {/* Environment Sensors stats */}
                    {telemetry && (
                      <EnvironmentPanel
                        env={telemetry.env}
                        fans={telemetry.fans}
                      />
                    )}

                  </div>
                  
                  {/* Right Controls Matrix Column (Takes 1/3) */}
                  <div className="space-y-8" id="simulator-controls-viewport">
                    
                    {/* Telemetry settings controls */}
                    <SimulatorControls
                      activeModel={activeModel}
                      requestRate={requestRate}
                      complexity={complexity}
                      benchmarking={benchmarking}
                      nodeHealthStatus={nodeHealthStatus}
                      onRequestRateChange={(r) => setRequestRate(r)}
                      onComplexityChange={(c) => setComplexity(c)}
                      onBenchmarkToggle={() => setBenchmarking(!benchmarking)}
                      onPurgeKVCache={handlePurgeKVCache}
                      onRebootNode={handleRebootNode}
                    />

                  </div>

                </div>

              </div>
            )}

            {/* Performance Analytics Tab view */}
            {activeTab === 'analytics' && (
              <AnalyticsTab history={history} activeModel={activeModel} />
            )}

            {/* Logs streams console */}
            {activeTab === 'logs' && (
              <LogsTab logsList={logs} onClearLogs={() => setLogs([])} />
            )}

          </motion.div>
        </AnimatePresence>

      </main>

      {/* Elegant Editorial Footer */}
      <footer className="w-full py-8 mt-16 bg-paper-container-lowest border-t border-outline-clay-light" id="global-application-footer">
        <div className="flex flex-col md:flex-row justify-between items-center px-margin-mobile md:px-margin-desktop max-w-container-max mx-auto gap-4">
          <span className="font-serif text-sm font-medium text-ink-charcoal">
            {status?.vllm?.data?.[0]?.id ? `Model: ${status.vllm.data[0].id}` : 'vLLM live monitor'}
          </span>
          <div className="flex flex-wrap justify-center gap-6 font-sans text-xs text-brand-secondary font-medium uppercase tracking-wider">
            <span>API: <strong className="font-bold text-emerald-custom">{nodeHealthStatus}</strong></span>
            <span>Refresh: <strong className="font-bold text-brand-primary">2.0s</strong></span>
            <span>Last update: <strong className="font-bold text-brand-primary">{status?.time || '--'}</strong></span>
          </div>
        </div>
      </footer>
      
    </div>
  );
}
