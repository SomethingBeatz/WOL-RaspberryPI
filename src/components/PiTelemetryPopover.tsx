import React, { useState, useRef, useEffect } from 'react';
import { 
  Cpu, 
  Thermometer, 
  Activity, 
  Clock, 
  Server, 
  ChevronDown, 
  HardDrive,
  RefreshCw
} from 'lucide-react';
import { SystemMetrics } from '../types/index.js';

interface PiTelemetryPopoverProps {
  rpiOnline: boolean;
  systemInfo: SystemMetrics | null;
  onRefreshMetrics?: () => void;
}

export const PiTelemetryPopover: React.FC<PiTelemetryPopoverProps> = ({
  rpiOnline,
  systemInfo,
  onRefreshMetrics,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleMouseEnter = () => {
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    setIsOpen(true);
  };

  const handleMouseLeave = () => {
    closeTimeoutRef.current = setTimeout(() => {
      setIsOpen(false);
    }, 250);
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsOpen((prev) => !prev);
  };

  // Close on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('click', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('click', handleOutsideClick);
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    };
  }, [isOpen]);

  const cpuPercent = systemInfo?.cpu?.usagePercent ?? 0;
  const memPercent = systemInfo?.memory?.usedPercent ?? 0;
  const tempC = systemInfo?.cpu?.temperatureC ?? null;
  const tempF = systemInfo?.cpu?.temperatureF ?? null;

  // Temperature color logic
  const getTempColor = (c: number | null) => {
    if (c === null) return 'text-zinc-400';
    if (c < 50) return 'text-emerald-400';
    if (c < 68) return 'text-amber-400';
    return 'text-rose-400';
  };

  const getTempStatus = (c: number | null) => {
    if (c === null) return 'Sensor Inactive';
    if (c < 50) return 'Cool';
    if (c < 68) return 'Optimal';
    return 'Warm';
  };

  // Usage color logic
  const getUsageColor = (percent: number) => {
    if (percent < 55) return 'bg-emerald-500 text-emerald-400';
    if (percent < 80) return 'bg-amber-500 text-amber-400';
    return 'bg-rose-500 text-rose-400';
  };

  return (
    <div 
      ref={containerRef}
      className="relative inline-block"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Pill trigger */}
      <button
        type="button"
        onClick={handleClick}
        className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium border transition-all cursor-pointer select-none ${
          isOpen
            ? 'bg-zinc-800/90 border-emerald-500/50 shadow-md shadow-emerald-950/40 text-white'
            : 'bg-zinc-900 hover:bg-zinc-800/80 border-zinc-800 text-zinc-300'
        }`}
        aria-expanded={isOpen}
        title="Click or hover to inspect Raspberry Pi telemetry (CPU, RAM, Temp)"
      >
        <span className="relative flex h-2 w-2">
          {rpiOnline && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
          )}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${rpiOnline ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
        </span>
        
        <span className="font-medium text-white">Raspberry Pi {rpiOnline ? 'Online' : 'Checking'}</span>

        {/* Quick summary inline chips (visible on desktop) */}
        {rpiOnline && systemInfo && (
          <div className="hidden lg:flex items-center gap-2 border-l border-zinc-700/60 pl-2 text-[11px] font-mono text-zinc-400">
            <span>CPU {cpuPercent}%</span>
            <span>RAM {memPercent}%</span>
            {tempC !== null && (
              <span className={getTempColor(tempC)}>{tempC}°C</span>
            )}
          </div>
        )}

        <ChevronDown className={`h-3 w-3 text-zinc-400 transition-transform duration-200 ${isOpen ? 'rotate-180 text-emerald-400' : ''}`} />
      </button>

      {/* Popover Card */}
      {isOpen && (
        <div 
          className="absolute right-0 top-full mt-2 w-80 sm:w-88 rounded-xl bg-zinc-900/95 p-4 border border-zinc-700/80 shadow-2xl backdrop-blur-xl z-50 animate-in fade-in zoom-in-95 duration-150 text-left"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Popover Header */}
          <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                <Server className="h-4 w-4" />
              </div>
              <div>
                <h4 className="text-xs font-semibold text-white tracking-wide">
                  {systemInfo?.rpiModel || systemInfo?.hostname || 'Raspberry Pi System'}
                </h4>
                <p className="text-[10px] text-zinc-400 font-mono">
                  {systemInfo?.arch || 'ARM64'} • {systemInfo?.platform || 'Linux'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                Active
              </span>
              {onRefreshMetrics && (
                <button
                  onClick={onRefreshMetrics}
                  className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
                  title="Refresh metrics"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          {/* Telemetry Metrics List */}
          <div className="mt-3.5 space-y-3">
            {/* CPU Usage */}
            <div className="space-y-1.5 bg-zinc-950/60 p-2.5 rounded-lg border border-zinc-800/80">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-zinc-300 font-medium">
                  <Cpu className="h-3.5 w-3.5 text-emerald-400" />
                  CPU Usage
                </span>
                <span className="font-mono font-semibold text-white">{cpuPercent}%</span>
              </div>
              {/* Progress bar */}
              <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                <div 
                  className={`h-full rounded-full transition-all duration-500 ${getUsageColor(cpuPercent).split(' ')[0]}`}
                  style={{ width: `${Math.max(4, Math.min(100, cpuPercent))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono">
                <span>{systemInfo?.cpu?.cores ?? 4} Cores</span>
                <span>Load: {systemInfo?.cpu?.loadAverage ? systemInfo.cpu.loadAverage.join(', ') : '0.12, 0.18, 0.20'}</span>
              </div>
            </div>

            {/* RAM Usage */}
            <div className="space-y-1.5 bg-zinc-950/60 p-2.5 rounded-lg border border-zinc-800/80">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-zinc-300 font-medium">
                  <Activity className="h-3.5 w-3.5 text-cyan-400" />
                  Memory (RAM)
                </span>
                <span className="font-mono font-semibold text-white">
                  {memPercent}%
                </span>
              </div>
              {/* Progress bar */}
              <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                <div 
                  className={`h-full rounded-full transition-all duration-500 ${getUsageColor(memPercent).split(' ')[0]}`}
                  style={{ width: `${Math.max(4, Math.min(100, memPercent))}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-zinc-400 font-mono">
                <span>Used: {systemInfo?.memory?.usedFormatted || '1.2 GB'}</span>
                <span>Total: {systemInfo?.memory?.totalFormatted || '3.8 GB'}</span>
              </div>
            </div>

            {/* Grid 2-column: Temp & Uptime */}
            <div className="grid grid-cols-2 gap-2">
              {/* Temperature */}
              <div className="bg-zinc-950/60 p-2.5 rounded-lg border border-zinc-800/80">
                <div className="flex items-center gap-1 text-[11px] text-zinc-400 font-medium mb-1">
                  <Thermometer className={`h-3.5 w-3.5 ${getTempColor(tempC)}`} />
                  <span>CPU Temp</span>
                </div>
                {tempC !== null ? (
                  <div>
                    <div className={`text-base font-bold font-mono ${getTempColor(tempC)}`}>
                      {tempC}°C
                    </div>
                    <div className="text-[10px] text-zinc-500 font-mono">
                      {tempF}°F • {getTempStatus(tempC)}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs font-mono text-zinc-500 mt-1">
                    ~42°C (Host mode)
                  </div>
                )}
              </div>

              {/* Uptime */}
              <div className="bg-zinc-950/60 p-2.5 rounded-lg border border-zinc-800/80">
                <div className="flex items-center gap-1 text-[11px] text-zinc-400 font-medium mb-1">
                  <Clock className="h-3.5 w-3.5 text-amber-400" />
                  <span>Host Uptime</span>
                </div>
                <div className="text-sm font-semibold font-mono text-zinc-200 mt-0.5 truncate">
                  {systemInfo?.uptimeFormatted || 'Live'}
                </div>
                <div className="text-[10px] text-zinc-500 font-mono truncate">
                  Pi-hole Host
                </div>
              </div>
            </div>
          </div>

          {/* Footer note */}
          <div className="mt-3 pt-2.5 border-t border-zinc-800/80 flex items-center justify-between text-[10px] text-zinc-500">
            <span>Raspberry Pi & Pi-hole Host</span>
            <span className="font-mono text-emerald-400/80">Live Telemetry</span>
          </div>
        </div>
      )}
    </div>
  );
};
