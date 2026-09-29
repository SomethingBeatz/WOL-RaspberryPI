import React, { useState } from 'react';
import { 
  Plus, 
  Search, 
  Power, 
  RefreshCw, 
  CheckCircle2, 
  Radio, 
  AlertTriangle 
} from 'lucide-react';
import { Device, WakeProgressState } from '../types/index.js';
import { DeviceCard } from './DeviceCard.js';

interface DashboardViewProps {
  devices: Device[];
  activeWakes: Record<number, WakeProgressState>;
  onWake: (id: number) => Promise<void>;
  onTest: (id: number) => Promise<void>;
  onEdit: (device: Device) => void;
  onAddDevice: () => void;
  onWakeAll: () => Promise<void>;
  onRefresh: () => void;
  loading: boolean;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  devices,
  activeWakes,
  onWake,
  onTest,
  onEdit,
  onAddDevice,
  onWakeAll,
  onRefresh,
  loading,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE'>('ALL');
  const [wakingAll, setWakingAll] = useState(false);
  const [confirmWakeAll, setConfirmWakeAll] = useState(false);

  const onlineCount = devices.filter((d) => d.status === 'ONLINE').length;
  const offlineCount = devices.filter((d) => d.status === 'OFFLINE').length;
  const wakingCount = devices.filter((d) => d.status === 'WAKING' || activeWakes[d.id]?.status === 'WAKING').length;

  const filteredDevices = devices.filter((dev) => {
    const matchesSearch =
      dev.name.toLowerCase().includes(search.toLowerCase()) ||
      dev.ip_address.toLowerCase().includes(search.toLowerCase()) ||
      dev.mac_address.toLowerCase().includes(search.toLowerCase()) ||
      dev.description.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;

    if (statusFilter === 'ONLINE') return dev.status === 'ONLINE';
    if (statusFilter === 'OFFLINE') return dev.status === 'OFFLINE';
    return true;
  });

  const handleWakeAllClick = async () => {
    if (!confirmWakeAll) {
      setConfirmWakeAll(true);
      return;
    }
    setWakingAll(true);
    setConfirmWakeAll(false);
    try {
      await onWakeAll();
    } finally {
      setWakingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Metrics */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Dashboard</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Send UDP magic packets to wake computers across your local network.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Refresh button */}
          <button
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-300 bg-zinc-900 border border-zinc-800 rounded-lg hover:bg-zinc-800 transition-colors"
            title="Refresh device statuses"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          {/* Wake All button */}
          {devices.length > 0 && (
            <button
              onClick={handleWakeAllClick}
              disabled={wakingAll}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors border ${
                confirmWakeAll
                  ? 'bg-rose-600 border-rose-500 text-white animate-pulse'
                  : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              <Power className="h-3.5 w-3.5 text-amber-400" />
              <span>{confirmWakeAll ? 'Confirm Wake All?' : 'Wake All Enabled'}</span>
            </button>
          )}

          {/* Add device button */}
          <button
            onClick={onAddDevice}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
          >
            <Plus className="h-4 w-4" />
            <span>Add Device</span>
          </button>
        </div>
      </div>

      {/* Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <div className="text-xs font-medium text-zinc-400">Total Configured</div>
          <div className="mt-1 text-2xl font-bold font-mono text-zinc-100 tabular-nums">
            {devices.length}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <div className="text-xs font-medium text-emerald-400">Online</div>
          <div className="mt-1 text-2xl font-bold font-mono text-emerald-400 tabular-nums">
            {onlineCount}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <div className="text-xs font-medium text-zinc-400">Offline</div>
          <div className="mt-1 text-2xl font-bold font-mono text-zinc-300 tabular-nums">
            {offlineCount}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <div className="text-xs font-medium text-amber-400">Waking Now</div>
          <div className="mt-1 text-2xl font-bold font-mono text-amber-400 tabular-nums">
            {wakingCount}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
          <input
            type="text"
            placeholder="Search by name, IP, MAC address..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900/90 pl-9 pr-4 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-hidden"
          />
        </div>

        {/* Status segmented tabs */}
        <div className="flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              statusFilter === 'ALL'
                ? 'bg-zinc-800 text-white font-semibold shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            All ({devices.length})
          </button>
          <button
            onClick={() => setStatusFilter('ONLINE')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              statusFilter === 'ONLINE'
                ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Online ({onlineCount})
          </button>
          <button
            onClick={() => setStatusFilter('OFFLINE')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              statusFilter === 'OFFLINE'
                ? 'bg-zinc-800 text-zinc-300 font-semibold'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Offline ({offlineCount})
          </button>
        </div>
      </div>

      {/* Device Cards Grid */}
      {filteredDevices.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDevices.map((device) => {
            const wakeState = activeWakes[device.id];
            const isWaking = wakeState?.status === 'WAKING';

            return (
              <DeviceCard
                key={device.id}
                device={device}
                onWake={onWake}
                onTest={onTest}
                onEdit={onEdit}
                wakeProgress={wakeState}
                isWaking={isWaking}
              />
            );
          })}
        </div>
      ) : (
        /* Empty State */
        <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/50 p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400">
            <Radio className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-zinc-200">
            {search ? 'No matching devices found' : 'No devices configured yet'}
          </h3>
          <p className="mt-1.5 text-xs text-zinc-500 max-w-sm mx-auto">
            {search
              ? 'Try modifying your search criteria or clear the search input.'
              : 'Add your PC, server, or gaming rig to start waking it remotely from your phone or browser.'}
          </p>
          {!search && (
            <div className="mt-6">
              <button
                onClick={onAddDevice}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Add Your First Device</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
