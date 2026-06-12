/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Terminal, Play, Trash, Search, Download, AlertTriangle, Info, ShieldAlert, Wifi } from 'lucide-react';
import { ServerLog } from '../types';

interface LogsTabProps {
  logsList: ServerLog[];
  onClearLogs: () => void;
}

export default function LogsTab({ logsList, onClearLogs }: LogsTabProps) {
  const [filterLevel, setFilterLevel] = useState<'all' | 'info' | 'warn' | 'error'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isPaused, setIsPaused] = useState(false);
  const [copied, setCopied] = useState(false);

  const consoleEndRef = useRef<HTMLDivElement | null>(null);

  // Filtered log computations
  const filteredLogs = useMemo(() => {
    return logsList.filter((log) => {
      const matchType =
        filterLevel === 'all' ||
        (filterLevel === 'info' && log.type === 'info') ||
        (filterLevel === 'warn' && log.type === 'warn') ||
        (filterLevel === 'error' && log.type === 'error');
      
      const matchSearch =
        log.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.source.toLowerCase().includes(searchQuery.toLowerCase()) ||
        log.timestamp.includes(searchQuery);

      return matchType && matchSearch;
    });
  }, [logsList, filterLevel, searchQuery]);

  // Statistics counters
  const stats = useMemo(() => {
    let infoCount = 0;
    let warnCount = 0;
    let errorCount = 0;
    logsList.forEach((log) => {
      if (log.type === 'info') infoCount++;
      else if (log.type === 'warn') warnCount++;
      else if (log.type === 'error') errorCount++;
    });
    return { infoCount, warnCount, errorCount, total: logsList.length };
  }, [logsList]);

  // Scroll to bottom whenever new logs arrive, unless paused by the user
  useEffect(() => {
    if (!isPaused && consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logsList, isPaused]);

  // Download complete text history of the logs
  const handleDownloadLogs = () => {
    const textBlobContent = logsList
      .map((log) => `[${log.timestamp}] [${log.type.toUpperCase()}] [${log.source.toUpperCase()}] ${log.message}`)
      .join('\n');
    
    const blob = new Blob([textBlobContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vllm-monitor-logs-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-6" id="logs-console-tab">
      
      {/* Tab Header and Metrics bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-serif text-3xl font-medium text-ink-charcoal flex items-center gap-2">
            <Terminal className="text-brand-primary h-7 w-7" />
            vLLM Live Engine Stream
          </h3>
          <p className="font-serif text-sm text-brand-secondary mt-1">
            Real-time scheduler, prompt samplers, and tensor parallelism diagnostics.
          </p>
        </div>

        {/* Streaming Controls Stats */}
        <div className="flex flex-wrap gap-2.5">
          <div className="px-3 py-1.5 bg-paper-container rounded-lg font-sans text-xs text-ink-charcoal border border-outline-clay-light flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-brand-secondary" />
            <span>Info: <strong className="font-bold">{stats.infoCount}</strong></span>
          </div>
          <div className="px-3 py-1.5 bg-paper-container rounded-lg font-sans text-xs text-ink-charcoal border border-outline-clay-light flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 text-brand-primary-light" />
            <span>Warn: <strong className="font-bold">{stats.warnCount}</strong></span>
          </div>
          <div className="px-3 py-1.5 bg-paper-container rounded-lg font-sans text-xs text-ink-charcoal border border-outline-clay-light flex items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5 text-brand-primary" />
            <span>Error: <strong className="font-bold">{stats.errorCount}</strong></span>
          </div>
        </div>
      </div>

      {/* Terminal Filter Operations Toolbar */}
      <div className="bg-paper-container p-4 rounded-xl border border-outline-clay-light flex flex-col md:flex-row justify-between items-center gap-4">
        
        {/* Search Input Filter */}
        <div className="relative w-full md:w-72">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
            <Search className="h-4 w-4 text-brand-secondary" />
          </span>
          <input
            id="log-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search stream regex, URL paths..."
            className="w-full pl-9 pr-3 py-2 bg-paper-container-lowest border border-outline-clay-light rounded-lg font-sans text-xs text-ink-charcoal placeholder-brand-secondary focus:outline-none focus:ring-1 focus:ring-brand-primary focus:border-brand-primary"
          />
        </div>

        {/* Log levels filtering */}
        <div className="flex flex-wrap gap-2 items-center w-full md:w-auto">
          <span className="font-sans text-xs text-brand-secondary font-medium mr-1 md:block hidden">Level:</span>
          {['all', 'info', 'warn', 'error'].map((lvl) => (
            <button
              key={lvl}
              onClick={() => setFilterLevel(lvl as any)}
              className={`px-3 py-1.5 rounded-full font-sans text-xs font-semibold cursor-pointer transition-colors ${
                filterLevel === lvl
                  ? 'bg-ink-charcoal text-white'
                  : 'bg-paper-container-low text-brand-secondary hover:bg-paper-container-highest border border-outline-clay-light/40'
              }`}
            >
              {lvl.toUpperCase()}
            </button>
          ))}
        </div>

        {/* Clear, Pause, and Download Actions */}
        <div className="flex gap-2 w-full md:w-auto md:justify-end">
          {/* Pause Button */}
          <button
            id="btn-pause-logs"
            onClick={() => setIsPaused(!isPaused)}
            className={`flex items-center gap-1.5 py-2 px-3 rounded-md font-sans text-xs font-medium cursor-pointer transition-colors border ${
              isPaused
                ? 'bg-brand-primary-light text-white border-brand-primary'
                : 'bg-paper-container-lowest text-brand-secondary border-outline-clay hover:text-ink-charcoal'
            }`}
          >
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5" />
                Resume Scroll
              </>
            ) : (
              <>
                <Wifi className="h-3.5 w-3.5 animate-pulse" />
                Freeze Stream
              </>
            )}
          </button>

          {/* Download Logs Button */}
          <button
            id="btn-download-logs"
            onClick={handleDownloadLogs}
            className="flex items-center gap-1.5 py-2 px-3 rounded-md bg-paper-container-lowest text-brand-secondary border border-outline-clay hover:text-ink-charcoal cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export ASCII
          </button>

          {/* Clean Terminal Screen */}
          <button
            id="btn-clear-logs"
            onClick={onClearLogs}
            className="flex items-center gap-1.5 py-2 px-3 rounded-md bg-paper-container-lowest text-brand-primary hover:bg-brand-primary hover:text-white border border-brand-primary-light transition-colors cursor-pointer text-xs"
          >
            <Trash className="h-3.5 w-3.5" />
            Clear Screen
          </button>
        </div>
      </div>

      {/* Actual Retro Styled Terminal Box */}
      <div className="bg-[#2A2826] rounded-xl p-5 shadow-lg w-full h-[450px] flex flex-col relative overflow-hidden border border-[#3C3A38]">
        
        {/* Top Header details inside prompt panel */}
        <div className="flex justify-between items-center mb-3 border-b border-[#3C3A38] pb-2">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 bg-[#ff5f56] rounded-full inline-block" />
            <span className="w-2.5 h-2.5 bg-[#ffbd2e] rounded-full inline-block" />
            <span className="w-2.5 h-2.5 bg-[#27c93f] rounded-full inline-block" />
            <span className="font-mono text-xs text-[#E7E2DC] ml-2 font-bold flex items-center gap-1.5">
              local@vllm-node:/var/log/vllm$
            </span>
          </div>

          <div className="flex items-center gap-2">
            {isPaused && (
              <span className="font-sans text-[10px] text-brand-primary-light uppercase tracking-wider font-extrabold animate-pulse bg-brand-primary-light/10 px-2 py-0.5 rounded border border-brand-primary-light/40">
                Scrolling Suspended
              </span>
            )}
            <span className="text-[11px] text-[#A2A4A1] font-mono">
              Displaying {filteredLogs.length} of {logsList.length} logs
            </span>
          </div>
        </div>

        {/* Scrollable logs list container */}
        <div className="font-mono text-[13px] text-[#C9C6C2] leading-relaxed overflow-y-auto flex-1 flex flex-col space-y-1.5 pr-4 select-text">
          <AnimatePresence initial={false}>
            {filteredLogs.length === 0 ? (
              <div className="text-center text-[#88726C] py-24 italic" id="empty-terminal-msg">
                No matching telemetry sequences found in STDOUT stack.
              </div>
            ) : (
              filteredLogs.map((log) => {
                let logTypeColor = 'text-[#7df7e3]'; // info general
                if (log.type === 'warn') logTypeColor = 'text-[#ffb59e]';
                else if (log.type === 'error') logTypeColor = 'text-[#ff5f56] font-bold';

                return (
                  <motion.div
                    key={log.id}
                    id={`log-row-${log.id}`}
                    initial={{ opacity: 0, x: -5 }}
                    animate={{ opacity: 1, x: 0 }}
                    className="hover:bg-[#343230]/40 py-0.5 px-1 rounded transition-colors flex items-start gap-4 break-words"
                  >
                    <span className="text-[#88726C] select-none shrink-0">[{log.timestamp}]</span>
                    <span className="flex-1 whitespace-pre-wrap break-words">
                      <span className={`${logTypeColor} uppercase select-none font-bold mr-2`}>
                        [{log.type}]
                      </span>
                      {log.message}
                    </span>
                  </motion.div>
                );
              })
            )}
          </AnimatePresence>
          <div ref={consoleEndRef} />
        </div>
      </div>
    </div>
  );
}
