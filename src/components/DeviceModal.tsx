import React, { useState, useEffect } from 'react';
import { X, Server, Activity, Check, AlertCircle, RefreshCw, Sparkles, Search, Wifi } from 'lucide-react';
import { Device, DeviceType, NetworkInterfaceDetail } from '../types/index.js';
import { api } from '../services/apiClient.js';

interface DeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (deviceData: Partial<Device>) => Promise<void>;
  initialDevice?: Device | null;
  interfaces: NetworkInterfaceDetail[];
}

export const DeviceModal: React.FC<DeviceModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialDevice,
  interfaces,
}) => {
  const [name, setName] = useState('');
  const [mac, setMac] = useState('');
  const [ip, setIp] = useState('');
  const [description, setDescription] = useState('');
  const [deviceType, setDeviceType] = useState<DeviceType>('desktop');
  const [broadcast, setBroadcast] = useState('255.255.255.255');
  const [port, setPort] = useState(9);
  const [enabled, setEnabled] = useState(true);

  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ online: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autoDetecting, setAutoDetecting] = useState(false);
  const [autoDetectMsg, setAutoDetectMsg] = useState<{ success: boolean; text: string } | null>(null);
  const [scanningLan, setScanningLan] = useState(false);
  const [discoveredDevices, setDiscoveredDevices] = useState<Array<{ ip: string; mac: string; iface: string }> | null>(null);

  useEffect(() => {
    if (initialDevice) {
      setName(initialDevice.name);
      setMac(initialDevice.mac_address);
      setIp(initialDevice.ip_address || '');
      setDescription(initialDevice.description || '');
      setDeviceType(initialDevice.device_type);
      setBroadcast(initialDevice.broadcast_address || '255.255.255.255');
      setPort(initialDevice.wol_port || 9);
      setEnabled(initialDevice.enabled);
    } else {
      setName('');
      setMac('');
      setIp('');
      setDescription('');
      setDeviceType('desktop');
      // If there are discovered interfaces, default to first non-internal broadcast address
      const candidate = interfaces.find((i) => !i.internal && i.broadcast !== '255.255.255.255');
      setBroadcast(candidate ? candidate.broadcast : '255.255.255.255');
      setPort(9);
      setEnabled(true);
    }
    setError(null);
    setTestResult(null);
  }, [initialDevice, isOpen, interfaces]);

  if (!isOpen) return null;

  // Format MAC address input automatically with colons
  const handleMacChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
    const parts: string[] = [];
    for (let i = 0; i < raw.length && i < 12; i += 2) {
      parts.push(raw.substring(i, i + 2));
    }
    setMac(parts.join(':'));
  };

  const isMacValid = () => {
    const clean = mac.replace(/[:\-.\s]/g, '');
    return clean.length === 12 && /^[0-9A-F]{12}$/i.test(clean);
  };

  const handleTestConnection = async () => {
    if (!ip) {
      setError('Enter an IP address first to test connectivity');
      return;
    }
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      if (initialDevice?.id) {
        const res = await api.devices.test(initialDevice.id);
        setTestResult({
          online: res.online,
          message: res.online
            ? `Online via ${res.method.toUpperCase()} (${res.latencyMs}ms)`
            : res.detail || 'Device did not respond to TCP/ping probes',
        });
      } else {
        // For new unsaved devices, prompt save
        setTestResult({
          online: false,
          message: 'Save the device to trigger probe tests from Raspberry Pi.',
        });
      }
    } catch (err: any) {
      setError(err.message || 'Connectivity probe failed');
    } finally {
      setTesting(false);
    }
  };

  const handleAutoDetectIp = async () => {
    if (!isMacValid()) {
      setError('Please enter a valid 12-character MAC address first');
      return;
    }
    setAutoDetecting(true);
    setAutoDetectMsg(null);
    setError(null);
    try {
      const res = await api.devices.discoverIp(mac);
      if (res.found && res.ip) {
        setIp(res.ip);
        setAutoDetectMsg({
          success: true,
          text: `Auto-pulled dynamic IP: ${res.ip} from Raspberry Pi ARP table!`,
        });
      } else {
        setAutoDetectMsg({
          success: false,
          text: 'MAC not in ARP cache yet (device may be asleep or off). You can leave IP blank — the Pi will auto-detect and save the dynamic IP as soon as it boots!',
        });
      }
    } catch (err: any) {
      setAutoDetectMsg({
        success: false,
        text: err.message || 'Failed to query ARP table',
      });
    } finally {
      setAutoDetecting(false);
    }
  };

  const handleScanLan = async () => {
    setScanningLan(true);
    setError(null);
    try {
      const res = await api.devices.scanNetwork();
      setDiscoveredDevices(res);
    } catch (err: any) {
      setError('Failed to scan local network: ' + (err.message || 'Unknown error'));
    } finally {
      setScanningLan(false);
    }
  };

  const handleSelectDiscovered = (d: { ip: string; mac: string }) => {
    setMac(d.mac);
    setIp(d.ip);
    setDiscoveredDevices(null);
    setAutoDetectMsg({
      success: true,
      text: `Selected ${d.ip} (${d.mac})`,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Please provide a device name');
      return;
    }

    if (!isMacValid()) {
      setError('Please enter a valid 12-character MAC address (e.g. AA:BB:CC:DD:EE:FF)');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        mac_address: mac.trim(),
        ip_address: ip.trim(),
        description: description.trim(),
        device_type: deviceType,
        broadcast_address: broadcast.trim() || '255.255.255.255',
        wol_port: Number(port) || 9,
        enabled,
      });
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save device');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
      <div 
        className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Server className="h-4 w-4" />
            </div>
            <h2 className="text-base font-semibold text-white">
              {initialDevice ? 'Edit Device' : 'Add New Device'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 p-3 text-xs text-rose-400">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Device Name */}
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1.5">
              Device Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Gaming PC, Media Server"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-hidden"
            />
          </div>

          {/* LAN Auto-Discovery Bar */}
          <div className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-800/50 border border-zinc-700/60">
            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <Wifi className="h-4 w-4 text-emerald-400" />
              <span>Need help finding MAC or IP?</span>
            </div>
            <button
              type="button"
              onClick={handleScanLan}
              disabled={scanningLan}
              className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 rounded-md transition-colors cursor-pointer"
            >
              <Search className={`h-3 w-3 ${scanningLan ? 'animate-spin' : ''}`} />
              <span>{scanningLan ? 'Scanning...' : 'Scan LAN for Devices'}</span>
            </button>
          </div>

          {/* Discovered Devices Picker */}
          {discoveredDevices && (
            <div className="rounded-xl border border-zinc-700 bg-zinc-950/90 p-3 space-y-2 animate-in fade-in duration-150">
              <div className="flex items-center justify-between text-xs text-zinc-300 pb-1.5 border-b border-zinc-800">
                <span className="font-medium">Discovered Active Devices ({discoveredDevices.length})</span>
                <button
                  type="button"
                  onClick={() => setDiscoveredDevices(null)}
                  className="text-[11px] text-zinc-500 hover:text-zinc-300"
                >
                  Dismiss
                </button>
              </div>

              {discoveredDevices.length === 0 ? (
                <p className="text-xs text-zinc-500 py-2">No active devices responded to scan yet.</p>
              ) : (
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {discoveredDevices.map((d) => (
                    <button
                      key={d.mac + d.ip}
                      type="button"
                      onClick={() => handleSelectDiscovered(d)}
                      className="w-full flex items-center justify-between p-2 rounded-lg bg-zinc-900/80 hover:bg-emerald-950/30 hover:border-emerald-500/40 border border-zinc-800 text-left transition-colors cursor-pointer group"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-emerald-400 group-hover:text-emerald-300">{d.ip}</span>
                        <span className="text-[11px] text-zinc-500">({d.iface})</span>
                      </div>
                      <span className="font-mono text-xs text-zinc-400 group-hover:text-zinc-200">{d.mac}</span>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-zinc-500 italic">Click any device to autofill MAC and dynamic IP.</p>
            </div>
          )}

          {/* MAC Address */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                MAC Address <span className="text-rose-400">*</span>
              </label>
              <span className={`text-[11px] font-mono ${isMacValid() ? 'text-emerald-400' : 'text-zinc-500'}`}>
                {isMacValid() ? '✓ Valid format' : '12 hex characters'}
              </span>
            </div>
            <input
              type="text"
              required
              placeholder="AA:BB:CC:DD:EE:FF"
              value={mac}
              onChange={handleMacChange}
              maxLength={17}
              className={`w-full font-mono rounded-lg border px-3 py-2 text-sm text-white placeholder-zinc-500 focus:outline-hidden ${
                mac && !isMacValid()
                  ? 'border-rose-500/60 bg-rose-950/10 focus:border-rose-500'
                  : 'border-zinc-700 bg-zinc-800/80 focus:border-emerald-500'
              }`}
            />
            <p className="mt-1 text-[11px] text-zinc-500">
              Unique hardware address of your PC's network card. Never changes even on dynamic DHCP.
            </p>
          </div>

          {/* IP Address & Connection Test */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                IP Address <span className="text-zinc-500 font-normal">(Dynamic DHCP / Optional)</span>
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoDetectIp}
                  disabled={autoDetecting || !isMacValid()}
                  className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  title="Query Raspberry Pi ARP cache to find the current IP address for this MAC"
                >
                  <Sparkles className={`h-3 w-3 ${autoDetecting ? 'animate-spin' : ''}`} />
                  <span>{autoDetecting ? 'Detecting...' : 'Auto-Pull IP'}</span>
                </button>

                {initialDevice?.id && (
                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={testing || !ip}
                    className="text-xs text-zinc-400 hover:text-zinc-200 flex items-center gap-1 disabled:opacity-40 cursor-pointer border-l border-zinc-700 pl-2"
                  >
                    <RefreshCw className={`h-3 w-3 ${testing ? 'animate-spin' : ''}`} />
                    <span>Test Probe</span>
                  </button>
                )}
              </div>
            </div>
            <input
              type="text"
              placeholder="e.g. 192.168.1.50 (or leave blank for auto-discovery)"
              value={ip}
              onChange={(e) => {
                setIp(e.target.value);
                setAutoDetectMsg(null);
              }}
              className="w-full font-mono rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-hidden"
            />

            {autoDetectMsg && (
              <div className={`mt-2 flex items-start gap-1.5 text-xs px-2.5 py-1.5 rounded-md ${
                autoDetectMsg.success
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
              }`}>
                {autoDetectMsg.success ? <Check className="h-3.5 w-3.5 shrink-0 mt-0.5" /> : <Activity className="h-3.5 w-3.5 shrink-0 mt-0.5" />}
                <span>{autoDetectMsg.text}</span>
              </div>
            )}

            <p className="mt-1 text-[11px] text-zinc-500">
              Leave blank or enter current IP. The Raspberry Pi automatically tracks dynamic DHCP IP changes by MAC address.
            </p>

            {testResult && (
              <div className={`mt-2 flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md ${
                testResult.online
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                  : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
              }`}>
                {testResult.online ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Activity className="h-3.5 w-3.5 shrink-0" />}
                <span>{testResult.message}</span>
              </div>
            )}
          </div>

          {/* Device Type & Description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Device Type
              </label>
              <select
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value as DeviceType)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-hidden"
              >
                <option value="gaming_pc">Gaming PC</option>
                <option value="desktop">Desktop Workstation</option>
                <option value="server">Linux / Home Server</option>
                <option value="nas">NAS Storage</option>
                <option value="laptop">Laptop / Dock</option>
                <option value="media_center">Media Center / HTPC</option>
                <option value="console">Console / Terminal</option>
                <option value="other">Other Device</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Description / Notes
              </label>
              <input
                type="text"
                placeholder="e.g. Windows 11, RTX 4090"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-sm text-white placeholder-zinc-500 focus:border-emerald-500 focus:outline-hidden"
              />
            </div>
          </div>

          {/* Broadcast Address & Port */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Broadcast Address
              </label>
              <input
                type="text"
                value={broadcast}
                onChange={(e) => setBroadcast(e.target.value)}
                placeholder="255.255.255.255 or 192.168.1.255"
                className="w-full font-mono rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-hidden"
              />
              {interfaces.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1 text-[11px] text-zinc-400">
                  <span className="text-zinc-500">Discovered:</span>
                  {interfaces.filter(i => !i.internal).map((iface, idx) => (
                    <button
                      key={`${iface.name}-${iface.ip || idx}`}
                      type="button"
                      onClick={() => setBroadcast(iface.broadcast)}
                      className="text-emerald-400 hover:underline font-mono"
                    >
                      {iface.name} ({iface.broadcast})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                WoL Port
              </label>
              <input
                type="number"
                min={1}
                max={65535}
                value={port}
                onChange={(e) => setPort(parseInt(e.target.value, 10) || 9)}
                className="w-full font-mono rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-hidden"
              />
              <span className="mt-1 block text-[11px] text-zinc-500">Standard is 9 or 7</span>
            </div>
          </div>

          {/* Enabled switch */}
          <div className="pt-2 flex items-center justify-between border-t border-zinc-800">
            <div>
              <span className="text-sm font-medium text-white">Enable Device</span>
              <p className="text-xs text-zinc-400">Include in dashboard quick actions and batch wake</p>
            </div>
            <button
              type="button"
              onClick={() => setEnabled(!enabled)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                enabled ? 'bg-emerald-600' : 'bg-zinc-700'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  enabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Modal Footer */}
          <div className="pt-4 flex items-center justify-end gap-3 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm disabled:opacity-50"
            >
              {saving ? 'Saving...' : initialDevice ? 'Update Device' : 'Add Device'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
