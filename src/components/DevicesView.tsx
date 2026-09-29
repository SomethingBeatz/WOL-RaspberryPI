import React, { useState } from 'react';
import { 
  Plus, 
  Trash2, 
  Edit3, 
  Power, 
  Activity, 
  Search, 
  Check, 
  Copy, 
  Server, 
  AlertCircle 
} from 'lucide-react';
import { Device } from '../types/index.js';

interface DevicesViewProps {
  devices: Device[];
  onAddDevice: () => void;
  onEditDevice: (device: Device) => void;
  onDeleteDevice: (id: number) => Promise<void>;
  onToggleEnabled: (device: Device) => Promise<void>;
  onWakeDevice: (id: number) => Promise<void>;
  onTestDevice: (id: number) => Promise<void>;
}

export const DevicesView: React.FC<DevicesViewProps> = ({
  devices,
  onAddDevice,
  onEditDevice,
  onDeleteDevice,
  onToggleEnabled,
  onWakeDevice,
  onTestDevice,
}) => {
  const [search, setSearch] = useState('');
  const [deviceToDelete, setDeviceToDelete] = useState<Device | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedMac, setCopiedMac] = useState<string | null>(null);

  const filtered = devices.filter((d) =>
    d.name.toLowerCase().includes(search.toLowerCase()) ||
    d.mac_address.toLowerCase().includes(search.toLowerCase()) ||
    d.ip_address.toLowerCase().includes(search.toLowerCase()) ||
    d.description.toLowerCase().includes(search.toLowerCase())
  );

  const handleCopyMac = (mac: string) => {
    navigator.clipboard.writeText(mac);
    setCopiedMac(mac);
    setTimeout(() => setCopiedMac(null), 2000);
  };

  const confirmDelete = async () => {
    if (!deviceToDelete) return;
    setDeleting(true);
    try {
      await onDeleteDevice(deviceToDelete.id);
      setDeviceToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Device Management</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Configure network targets, MAC addresses, and subnet broadcasts.
          </p>
        </div>

        <button
          onClick={onAddDevice}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>Add Device</span>
        </button>
      </div>

      {/* Search Input */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
        <input
          type="text"
          placeholder="Filter devices..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 pl-9 pr-4 py-2 text-xs text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-hidden"
        />
      </div>

      {/* Devices Table */}
      <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/60 shadow-xs">
        <table className="w-full text-left text-xs text-zinc-300">
          <thead className="border-b border-zinc-800 bg-zinc-900/80 font-semibold text-zinc-400">
            <tr>
              <th className="px-4 py-3">Device</th>
              <th className="px-4 py-3">MAC Address</th>
              <th className="px-4 py-3">IP Address</th>
              <th className="px-4 py-3">Broadcast:Port</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-center">Enabled</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {filtered.length > 0 ? (
              filtered.map((device) => (
                <tr key={device.id} className="hover:bg-zinc-800/40 transition-colors">
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-zinc-100">{device.name}</div>
                    <div className="text-[11px] text-zinc-500 line-clamp-1">{device.description || device.device_type}</div>
                  </td>

                  <td className="px-4 py-3.5 font-mono">
                    <button
                      onClick={() => handleCopyMac(device.mac_address)}
                      className="group flex items-center gap-1.5 text-zinc-300 hover:text-white"
                      title="Copy MAC"
                    >
                      <span>{device.mac_address}</span>
                      {copiedMac === device.mac_address ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                      )}
                    </button>
                  </td>

                  <td className="px-4 py-3.5 font-mono">
                    {device.ip_address || <span className="text-zinc-600">—</span>}
                  </td>

                  <td className="px-4 py-3.5 font-mono text-zinc-400">
                    {device.broadcast_address}:{device.wol_port}
                  </td>

                  <td className="px-4 py-3.5">
                    <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium ${
                      device.status === 'ONLINE'
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        : device.status === 'WAKING'
                        ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${
                        device.status === 'ONLINE' ? 'bg-emerald-500' : device.status === 'WAKING' ? 'bg-amber-500' : 'bg-zinc-600'
                      }`} />
                      {device.status}
                    </span>
                  </td>

                  <td className="px-4 py-3.5 text-center">
                    <button
                      onClick={() => onToggleEnabled(device)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                        device.enabled ? 'bg-emerald-600' : 'bg-zinc-700'
                      }`}
                      title={device.enabled ? 'Click to disable' : 'Click to enable'}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          device.enabled ? 'translate-x-4.5' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </td>

                  <td className="px-4 py-3.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => onWakeDevice(device.id)}
                        title="Send Wake-on-LAN magic packet"
                        className="p-1.5 rounded-md text-emerald-400 hover:text-emerald-300 hover:bg-emerald-950/40 transition-colors"
                      >
                        <Power className="h-4 w-4" />
                      </button>
                      {device.ip_address && (
                        <button
                          onClick={() => onTestDevice(device.id)}
                          title="Test connection (TCP/Ping)"
                          className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
                        >
                          <Activity className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        onClick={() => onEditDevice(device)}
                        title="Edit device"
                        className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeviceToDelete(device)}
                        title="Delete device"
                        className="p-1.5 rounded-md text-zinc-400 hover:text-rose-400 hover:bg-zinc-800 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-zinc-500">
                  No devices match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Delete Confirmation Modal */}
      {deviceToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-rose-400">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/10 border border-rose-500/20">
                <AlertCircle className="h-5 w-5" />
              </div>
              <h3 className="text-base font-semibold text-white">Delete Device?</h3>
            </div>
            <p className="mt-3 text-xs text-zinc-400">
              Are you sure you want to remove <strong className="text-white">{deviceToDelete.name}</strong> ({deviceToDelete.mac_address})?
              This action cannot be undone.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeviceToDelete(null)}
                className="px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition-colors shadow-sm disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Device'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
