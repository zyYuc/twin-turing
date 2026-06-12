/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion } from 'motion/react';
import { Cpu, HardDrive, Info, Share2, Layers, Server } from 'lucide-react';

export default function HardwareTab() {
  return (
    <div className="flex flex-col gap-6" id="hardware-specification-tab">
      
      {/* Title */}
      <div>
        <h3 className="font-serif text-3xl font-medium text-ink-charcoal flex items-center gap-2">
          <Server className="text-brand-primary h-7 w-7" />
          Hardware & Interconnect Specifications
        </h3>
        <p className="font-serif text-sm text-brand-secondary mt-1">
          Node-01 computing layout architecture, silicon parameters, memory lanes, and PCIe bridge mapping.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6" id="hardware-specifications">
        
        {/* Computing Core column (left) */}
        <div className="bg-paper-container-low p-5 rounded-xl border border-outline-clay-light shadow-ambient flex flex-col gap-4">
          <h4 className="font-serif text-lg font-medium text-ink-charcoal flex items-center gap-2 border-b border-outline-clay-light/40 pb-2">
            <Cpu className="h-5 w-5 text-brand-primary-light" />
            Host Processing Array
          </h4>
          
          <div className="flex flex-col gap-3 font-sans text-xs text-ink-charcoal">
            <div className="flex flex-col p-2.5 bg-paper-container-lowest rounded-md">
              <span className="text-brand-secondary font-semibold text-[10px] uppercase">Central CPU Socket</span>
              <strong className="text-ink-charcoal font-serif text-sm font-semibold mt-1">AMD Ryzen™ Threadripper™ PRO 7995WX</strong>
              <span className="text-[10px] text-brand-secondary font-mono mt-0.5">96 Physical Cores · 192 Processing Threads @ 5.1GHz</span>
            </div>

            <div className="flex flex-col p-2.5 bg-paper-container-lowest rounded-md">
              <span className="text-brand-secondary font-semibold text-[10px] uppercase">System RAM Lanes</span>
              <strong className="text-ink-charcoal font-serif text-sm font-semibold mt-1">128GB DDR5 ECC Registered</strong>
              <span className="text-[10px] text-brand-secondary font-mono mt-0.5">8-Channel Architecture @ 4800MT/s (Max 2.0TB)</span>
            </div>

            <div className="flex flex-col p-2.5 bg-paper-container-lowest rounded-md">
              <span className="text-brand-secondary font-semibold text-[10px] uppercase">Motherboard Chipset</span>
              <strong className="text-ink-charcoal font-serif text-sm font-semibold mt-1">ASUS Pro WS WRX90E-SAGE SE</strong>
              <span className="text-[10px] text-brand-secondary font-mono mt-0.5">AMD WRX90 Socket sTR5 · Dual 10Gb Ethernet Ports</span>
            </div>
          </div>
        </div>

        {/* Physical Storage & Electricity (Middle) */}
        <div className="bg-paper-container-low p-5 rounded-xl border border-outline-clay-light shadow-ambient flex flex-col gap-4">
          <h4 className="font-serif text-lg font-medium text-ink-charcoal flex items-center gap-2 border-b border-outline-clay-light/40 pb-2">
            <HardDrive className="h-5 w-5 text-brand-secondary" />
            Storage & Power Subsystems
          </h4>
          
          <div className="flex flex-col gap-3 font-sans text-xs text-ink-charcoal">
            <div className="flex flex-col p-2.5 bg-paper-container-lowest rounded-md">
              <span className="text-brand-secondary font-semibold text-[10px] uppercase">Boot Array</span>
              <strong className="text-ink-charcoal font-serif text-sm font-semibold mt-1">Samsung 990 PRO 2.0TB NVMe</strong>
              <span className="text-[10px] text-brand-secondary font-mono mt-0.5">PCIe Gen5 M.2 Slot · Form Factor 2280</span>
            </div>

            <div className="flex flex-col p-2.5 bg-paper-container-lowest rounded-md">
              <span className="text-brand-secondary font-semibold text-[10px] uppercase">Data / Model Storage RAID</span>
              <strong className="text-ink-charcoal font-serif text-sm font-semibold mt-1">Samsung 990 PRO 4.0TB M.2 NVMe</strong>
              <span className="text-[10px] text-brand-secondary font-mono mt-0.5">PCIe Gen4 RAID 0 Striped array (14,500 MB/s speed)</span>
            </div>

            <div className="flex flex-col p-2.5 bg-paper-container-lowest rounded-md">
              <span className="text-brand-secondary font-semibold text-[10px] uppercase">Power Distribution (PSU)</span>
              <strong className="text-ink-charcoal font-serif text-sm font-semibold mt-1">Dual EVGA SuperNOVA 1600W</strong>
              <span className="text-[10px] text-brand-secondary font-mono mt-0.5">Titanium T2 Grade · Dual EPS standard bridge (redundant)</span>
            </div>
          </div>
        </div>

        {/* Accelerators specification column (right) */}
        <div className="bg-paper-container-low p-5 rounded-xl border border-outline-clay-light shadow-ambient flex flex-col gap-4">
          <h4 className="font-serif text-lg font-medium text-ink-charcoal flex items-center gap-2 border-b border-outline-clay-light/40 pb-2">
            <Layers className="h-5 w-5 text-brand-primary" />
            GPU Coproc Array Specs
          </h4>
          
          <div className="flex flex-col gap-3 font-sans text-xs text-ink-charcoal">
            <div className="flex flex-col p-2.5 bg-paper-container-lowest rounded-md">
              <span className="text-brand-secondary font-semibold text-[10px] uppercase">Active Accelerators</span>
              <strong className="text-ink-charcoal font-serif text-sm font-semibold mt-1">2x NVIDIA GeForce RTX™ 2080 Ti</strong>
              <span className="text-[10px] text-brand-secondary font-mono mt-0.5">Ada Lovelace Architecture · AD102 Cores Array</span>
            </div>

            <div className="flex flex-col p-2.5 bg-paper-container-lowest rounded-md">
              <span className="text-brand-secondary font-semibold text-[10px] uppercase">Video Memory Type</span>
              <strong className="text-ink-charcoal font-serif text-sm font-semibold mt-1">24GB GDDR6X Micron VRAM per device</strong>
              <span className="text-[10px] text-brand-secondary font-mono mt-0.5">384-bit memory interface bandwidth (1.0 TB/s per GPU)</span>
            </div>

            <div className="flex flex-col p-2.5 bg-paper-container-lowest rounded-md">
              <span className="text-brand-secondary font-semibold text-[10px] uppercase">Tensor Core Compute Blocks</span>
              <strong className="text-ink-charcoal font-serif text-sm font-semibold mt-1">1024 Fourth-Gen Tensor Cores</strong>
              <span className="text-[10px] text-brand-secondary font-mono mt-0.5">Dual-FP8 specialized FP16 FP32 Matrix calculations</span>
            </div>
          </div>
        </div>

      </div>

      {/* PCIe Lane Topology Diagrams */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-paper-container-low p-6 rounded-xl border border-outline-clay-light shadow-ambient flex flex-col gap-4"
        id="topology-pcie-links"
      >
        <h4 className="font-serif text-xl font-medium text-ink-charcoal flex items-center gap-2">
          <Share2 className="h-5 w-5 text-brand-primary" />
          PCI Express Topology & Bridge Network Map
        </h4>

        <p className="font-sans text-xs text-brand-secondary">
          Both hardware nodes sit on direct host PCIe lanes routed through CPU lanes. Dual Peer-to-Peer unified routing bypasses core motherboard DMA cycles.
        </p>

        {/* ASCII/Visual lane grid mapping */}
        <div className="bg-[#2A2826] p-6 rounded-lg text-[#C9C6C2] font-mono text-xs overflow-x-auto leading-relaxed border border-[#3C3A38]">
          <div className="min-w-[620px]">
{`   [AMD Threadripper PRO CPU Root Complex] (128 PCIe Gen5 Lanes Available)
                       |
        +--------------+--------------+
        | (Gen4 x16 Direct)          | (Gen4 x16 Direct)
        |                            |
  [ASUS SAGE Lane Bridge Slot 1] [ASUS SAGE Lane Bridge Slot 3]
        |                            |
     [GPU-0] NVIDIA RTX 2080 Ti      [GPU-1] NVIDIA RTX 2080 Ti
     Address: 0000:01:00.0        Address: 0000:02:00.0
     Bandwidth: PCIe Gen4 x16     Bandwidth: PCIe Gen4 x16
     Link Rate: 16.0 GT/s         Link Rate: 16.0 GT/s
        |                            |
        +<<<<<<<<<<<<<<<<>>>>>>>>>>>>+
          Dual Peer-to-Peer Link SLI (DMA Bypass)
          Inter-GPU Transfer Latency: 4.8 microseconds`}
          </div>
        </div>

        <div className="flex gap-2.5 items-start bg-paper-container-lowest p-3.5 rounded-lg border border-outline-clay-light/50 font-sans text-xs text-brand-secondary mt-1">
          <Info className="h-5 w-5 text-brand-primary shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-ink-charcoal">PCIe topology note:</span> The reference Twin Turing setup assumes no NVLink. Tensor parallel traffic crosses PCIe, so prompt shape, cache reuse, and low concurrency matter more than pretending this is a datacenter interconnect.
          </div>
        </div>

      </motion.div>
    </div>
  );
}
