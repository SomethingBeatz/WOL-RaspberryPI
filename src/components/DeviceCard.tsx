import React, { useState } from 'react';
import { 
  Gamepad2, 
  Monitor, 
  Server as ServerIcon, 
  HardDrive, 
  Laptop, 
  Tv, 
  Terminal, 
  Box,
  Copy, 
  Check, 
  Activity, 
  Edit3, 
  Power,
  RefreshCw,
  Clock
} from 'lucide-react';
import { Device, DeviceType, WakeProgressState } from '../types/index.js';

interface DeviceCardProps {
  device: Device;
  onWake: (id: number) => Promise<void>;
  onTest: (id: number) => Promise<void>;
  onEdit: (device: Device) => void;
  wakeProgress?: WakeProgressState | null;
  isWaking: boolean;
}

const deviceIcons: Record<DeviceType, React.ComponentType<{ className?: string }>> = {
  gaming_pc: Gamepad2,
  desktop: Monitor,
  server: ServerIcon,
  nas: HardDrive,
  laptop: Laptop,
  media_center: Tv,
  console: Terminal,
  other: Box,
};

function formatLastSeen(iso: string | null): string {
  if (!iso) return 'Never seen';
  try {
    const diffMs = Date.now() - new Date(iso).getTime();
    const diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 45) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  } catch {
    return 'Unknown';
  }
}

export const DeviceCard: React.FC<DeviceCardProps> = ({
  device,
  onWake,
  onTest,
  onEdit,
  wakeProgress,
  isWaking,
}) => {
  const [copiedMac, setCopiedMac] = useState(false);
  const [testing, setTesting] = useState(false);

  const Icon = deviceIcons[device.device_type] || Box;

  const handleCopyMac = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(device.mac_address);
    setCopiedMac(true);
    setTimeout(() => setCopiedMac(false), 2000);
  };

  const handleTest = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setTesting(true);
    try {
      await onTest(device.id);
    } finally {
      setTesting(false);
    }
  };

  const isOnline = device.status === 'ONLINE';
  const isOffline = device.status === 'OFFLINE';
  const isWakeActive = isWaking || device.status === 'WAKING';

  return (
    <div className={`relative flex flex-col justify-between rounded-xl border p-5 transition-all ${
      isWakeActive
        ? 'border-amber-500/40 bg-amber-950/10 shadow-lg shadow-amber-950/20'
        : isOnline
        ? 'border-emerald-500/30 bg-zinc-900/90 shadow-sm'
        : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700'
    }`}>
      {/* Top Section: Icon, Name & Controls */}
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className={`flex h-11 w-11 items-center justify-center rounded-lg border ${
              isWakeActive
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                : isOnline
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                : 'border-zinc-800 bg-zinc-800 text-zinc-400'
            }`}>
              <Icon className="h-6 w-6" />
            </div>

            <div>
              <h3 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
                <span>{device.name}</span>
                {!device.enabled && (
                  <span className="text-[11px] font-normal text-zinc-500 bg-zinc-800/80 px-1.5 py-0.5 rounded">
                    Disabled
                  </span>
                )}
              </h3>
              {device.description && (
                <p className="text-xs text-zinc-400 line-clamp-1 mt-0.5">{device.description}</p>
              )}
            </div>
          </div>

          <button
            onClick={() => onEdit(device)}
            title="Edit device settings"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
          >
            <Edit3 className="h-4 w-4" />
          </button>
        </div>

        {/* Status Indicator Bar */}
        <div className="mt-4 flex items-center justify-between border-t border-b border-zinc-800/80 py-2.5">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              {isWakeActive ? (
                <>
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75"></span>
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-500"></span>
                </>
              ) : isOnline ? (
                <>
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50"></span>
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500"></span>
                </>
              ) : (
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-zinc-600"></span>
              )}
            </span>

            <span className={`text-xs font-semibold tracking-wider ${
              isWakeActive
                ? 'text-amber-400'
                : isOnline
                ? 'text-emerald-400'
                : 'text-zinc-400'
            }`}>
              {isWakeActive
                ? `WAKING${wakeProgress?.elapsedSeconds ? ` (${wakeProgress.elapsedSeconds}s)` : '...'}`
                : isOnline
                ? 'ONLINE'
                : isOffline
                ? 'OFFLINE'
                : 'UNKNOWN'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-mono">
            <Clock className="h-3 w-3 text-zinc-500" />
            <span>{formatLastSeen(device.last_seen)}</span>
          </div>
        </div>

        {/* Network Metadata */}
        <div className="mt-3 space-y-1.5 text-xs text-zinc-400">
          <div className="flex items-center justify-between">
            <span className="text-zinc-500">IP Address</span>
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-zinc-300">{device.ip_address || '—'}</span>
              {device.ip_address && (
                <button
                  onClick={handleTest}
                  disabled={testing}
                  title="Test IP connectivity (TCP / Ping / ARP)"
                  className="text-zinc-500 hover:text-zinc-300 p-0.5 rounded transition-colors"
                >
                  <RefreshCw className={`h-3 w-3 ${testing ? 'animate-spin text-emerald-400' : ''}`} />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-zinc-500">MAC Address</span>
            <button
              onClick={handleCopyMac}
              className="group flex items-center gap-1 font-mono text-zinc-300 hover:text-white transition-colors"
              title="Click to copy MAC address"
            >
              <span>{device.mac_address}</span>
              {copiedMac ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between text-[11px] text-zinc-500">
            <span>Broadcast / Port</span>
            <span className="font-mono">{device.broadcast_address}:{device.wol_port}</span>
          </div>
        </div>
      </div>

      {/* Boot progress notification banner */}
      {wakeProgress?.bootDetectedSeconds !== undefined && (
        <div className="mt-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 text-xs text-emerald-400 flex items-center justify-between">
          <span className="font-medium">Boot detected!</span>
          <span className="font-mono text-emerald-300">+{wakeProgress.bootDetectedSeconds}s</span>
        </div>
      )}

      {wakeProgress?.status === 'TIMEOUT' && (
        <div className="mt-3 rounded-lg bg-rose-500/10 border border-rose-500/20 px-3 py-1.5 text-xs text-rose-400">
          <span>No response within timeout</span>
        </div>
      )}

      {/* Primary Action Button: Large [ WAKE ] Button */}
      <div className="mt-5">
        <button
          onClick={() => onWake(device.id)}
          disabled={!device.enabled || isWakeActive}
          className={`w-full h-12 flex items-center justify-center gap-2 rounded-xl text-sm font-semibold tracking-wide transition-all shadow-md ${
            !device.enabled
              ? 'bg-zinc-800/50 text-zinc-500 cursor-not-allowed border border-zinc-800'
              : isWakeActive
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 cursor-wait animate-pulse'
              : isOnline
              ? 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700 active:scale-[0.98] border border-zinc-700'
              : 'bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white active:scale-[0.98] shadow-emerald-950/40'
          }`}
        >
          {isWakeActive ? (
            <>
              <RefreshCw className="h-4 w-4 animate-spin text-amber-400" />
              <span>WAKING...</span>
            </>
          ) : (
            <>
              <Power className="h-4 w-4" />
              <span>{isOnline ? 'SEND MAGIC PACKET' : 'WAKE'}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
