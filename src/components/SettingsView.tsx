import React, { useState } from 'react';
import { 
  Settings as SettingsIcon, 
  Shield, 
  Network, 
  Database, 
  Download, 
  Save, 
  Check, 
  AlertCircle, 
  Server,
  HelpCircle,
  Cpu
} from 'lucide-react';
import { AppSettings, NetworkInterfaceDetail } from '../types/index.js';
import { api } from '../services/apiClient.js';

interface SettingsViewProps {
  settings: AppSettings;
  interfaces: NetworkInterfaceDetail[];
  onSaveSettings: (newSettings: Partial<AppSettings>) => Promise<void>;
  systemInfo: any;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  interfaces,
  onSaveSettings,
  systemInfo,
}) => {
  const [formSettings, setFormSettings] = useState<AppSettings>(settings);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState<{ text: string; error: boolean } | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState(false);
  const [activeTab, setActiveTab] = useState<'network' | 'security' | 'database' | 'guide'>('network');

  const handleSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsSuccess(false);
    try {
      await onSaveSettings(formSettings);
      setSettingsSuccess(true);
      setTimeout(() => setSettingsSuccess(false), 3000);
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordMsg(null);

    if (newPassword.length < 6) {
      setPasswordMsg({ text: 'New password must be at least 6 characters long.', error: true });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordMsg({ text: 'New passwords do not match.', error: true });
      return;
    }

    try {
      await api.auth.changePassword(currentPassword, newPassword);
      setPasswordMsg({ text: 'Password changed successfully.', error: false });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPasswordMsg({ text: err.message || 'Failed to change password.', error: true });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">System Settings</h1>
        <p className="text-xs text-zinc-400 mt-1">
          Configure Raspberry Pi UDP broadcast parameters, security credentials, and Pi-hole integration.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-800 space-x-4 text-xs font-medium">
        <button
          onClick={() => setActiveTab('network')}
          className={`flex items-center gap-2 pb-3 transition-colors border-b-2 ${
            activeTab === 'network'
              ? 'border-emerald-500 text-white font-semibold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Network className="h-4 w-4" />
          <span>Network & WoL</span>
        </button>

        <button
          onClick={() => setActiveTab('security')}
          className={`flex items-center gap-2 pb-3 transition-colors border-b-2 ${
            activeTab === 'security'
              ? 'border-emerald-500 text-white font-semibold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Shield className="h-4 w-4" />
          <span>Security</span>
        </button>

        <button
          onClick={() => setActiveTab('database')}
          className={`flex items-center gap-2 pb-3 transition-colors border-b-2 ${
            activeTab === 'database'
              ? 'border-emerald-500 text-white font-semibold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Database className="h-4 w-4" />
          <span>Database & Backup</span>
        </button>

        <button
          onClick={() => setActiveTab('guide')}
          className={`flex items-center gap-2 pb-3 transition-colors border-b-2 ${
            activeTab === 'guide'
              ? 'border-emerald-500 text-white font-semibold'
              : 'border-transparent text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <HelpCircle className="h-4 w-4" />
          <span>Homelab & Pi-hole Guide</span>
        </button>
      </div>

      {/* Tab 1: Network & WoL Settings */}
      {activeTab === 'network' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSettingsSubmit} className="lg:col-span-2 space-y-5 rounded-xl border border-zinc-800 bg-zinc-900/60 p-6">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Network className="h-4 w-4 text-emerald-400" />
              <span>Broadcast & Reachability Configuration</span>
            </h2>

            {settingsSuccess && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 text-xs text-emerald-400">
                <Check className="h-4 w-4 shrink-0" />
                <span>Settings saved successfully and applied immediately.</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Default Subnet Broadcast Address
                </label>
                <input
                  type="text"
                  value={formSettings.broadcast_address}
                  onChange={(e) => setFormSettings({ ...formSettings, broadcast_address: e.target.value })}
                  className="w-full font-mono rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-hidden"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Use subnet-directed broadcast (e.g. 192.168.1.255) or 255.255.255.255.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Default WoL UDP Port
                </label>
                <input
                  type="number"
                  min={1}
                  max={65535}
                  value={formSettings.default_wol_port}
                  onChange={(e) => setFormSettings({ ...formSettings, default_wol_port: parseInt(e.target.value, 10) || 9 })}
                  className="w-full font-mono rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-hidden"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Port 9 is standard (Discard protocol). Port 7 (Echo) is also common.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Boot Detection Polling Interval (seconds)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={formSettings.polling_interval_sec}
                  onChange={(e) => setFormSettings({ ...formSettings, polling_interval_sec: parseInt(e.target.value, 10) || 3 })}
                  className="w-full font-mono rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-hidden"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  How frequently to probe target IP during wake sequence (default 3s).
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Online Detection Timeout (seconds)
                </label>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={formSettings.online_timeout_sec}
                  onChange={(e) => setFormSettings({ ...formSettings, online_timeout_sec: parseInt(e.target.value, 10) || 60 })}
                  className="w-full font-mono rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-hidden"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Max time to wait before marking wake attempt as timed out (default 60s).
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Application Title
                </label>
                <input
                  type="text"
                  value={formSettings.app_name}
                  onChange={(e) => setFormSettings({ ...formSettings, app_name: e.target.value })}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                  Log Level
                </label>
                <select
                  value={formSettings.log_level}
                  onChange={(e) => setFormSettings({ ...formSettings, log_level: e.target.value as any })}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-hidden"
                >
                  <option value="debug">Debug (Verbose packet logs)</option>
                  <option value="info">Info (Standard operations)</option>
                  <option value="warn">Warn (Only warnings & errors)</option>
                  <option value="error">Error (Only errors)</option>
                </select>
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-800 flex justify-end">
              <button
                type="submit"
                disabled={savingSettings}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                <span>{savingSettings ? 'Saving...' : 'Save Settings'}</span>
              </button>
            </div>
          </form>

          {/* Network Interfaces Inspector Card */}
          <div className="space-y-4">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
              <h3 className="text-xs font-semibold text-zinc-200 flex items-center gap-2 mb-3">
                <Server className="h-4 w-4 text-emerald-400" />
                <span>Detected Network Interfaces</span>
              </h3>
              <p className="text-[11px] text-zinc-400 mb-3">
                Raspberry Pi physical & virtual network cards:
              </p>

              <div className="space-y-2">
                {interfaces.map((iface, idx) => (
                  <div key={`${iface.name}-${iface.ip || idx}`} className="p-2.5 rounded-lg bg-zinc-800/50 border border-zinc-700/60 text-xs">
                    <div className="flex items-center justify-between font-semibold text-zinc-100">
                      <span>{iface.name}</span>
                      <span className="text-[10px] font-mono text-zinc-400">{iface.mac || 'no mac'}</span>
                    </div>
                    <div className="mt-1 text-[11px] text-zinc-400 space-y-0.5">
                      <div>IP: <span className="font-mono text-zinc-300">{iface.ip}</span></div>
                      <div>Broadcast: <span className="font-mono text-emerald-400">{iface.broadcast}</span></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {systemInfo && (
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 text-xs text-zinc-400 space-y-2">
                <div className="font-semibold text-zinc-200 flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-emerald-400" />
                  <span>Host Information</span>
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-800">
                  <span>Architecture</span>
                  <span className="font-mono text-zinc-200">{systemInfo.arch}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-800">
                  <span>Platform</span>
                  <span className="font-mono text-zinc-200">{systemInfo.platform}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-zinc-800">
                  <span>Uptime</span>
                  <span className="font-mono text-zinc-200">{Math.round(systemInfo.uptimeSeconds / 60)} minutes</span>
                </div>
                <div className="flex justify-between py-1">
                  <span>Free Memory</span>
                  <span className="font-mono text-zinc-200">{systemInfo.freeMemMb} MB / {systemInfo.totalMemMb} MB</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Security */}
      {activeTab === 'security' && (
        <div className="max-w-xl rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-5">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-400" />
            <span>Change Administrator Password</span>
          </h2>

          <p className="text-xs text-zinc-400">
            Passwords are hashed using bcrypt with individual salt rounds. Plaintext passwords are never stored.
          </p>

          {passwordMsg && (
            <div className={`flex items-start gap-2.5 rounded-lg p-3 text-xs border ${
              passwordMsg.error
                ? 'bg-rose-500/10 border-rose-500/20 text-rose-400'
                : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
            }`}>
              {passwordMsg.error ? <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /> : <Check className="h-4 w-4 shrink-0 mt-0.5" />}
              <span>{passwordMsg.text}</span>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                New Password <span className="text-zinc-500 font-normal">(min 6 characters)</span>
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-hidden"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg transition-colors shadow-sm"
              >
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tab 3: Database & Backup */}
      {activeTab === 'database' && (
        <div className="max-w-2xl rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-5">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-400" />
            <span>SQLite Database & Volume Persistence</span>
          </h2>

          <p className="text-xs text-zinc-400 leading-relaxed">
            All devices, historical wake events, and security settings are stored locally in a single SQLite database file (<code className="text-zinc-300">wol.db</code>).
            When deployed via Docker, this database resides in the mapped volume <code className="text-zinc-300">./data:/app/data</code>, surviving container updates and reboots.
          </p>

          <div className="rounded-lg bg-zinc-800/60 border border-zinc-700 p-4 space-y-3">
            <div className="text-xs font-semibold text-zinc-200">
              One-Click Database Export
            </div>
            <p className="text-[11px] text-zinc-400">
              Download the live binary SQLite database file directly to your local PC.
            </p>
            <a
              href="/api/system/backup"
              download
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-zinc-700 hover:bg-zinc-600 rounded-lg transition-colors shadow-xs"
            >
              <Download className="h-4 w-4" />
              <span>Download Backup (.db)</span>
            </a>
          </div>

          <div className="border-t border-zinc-800 pt-4 space-y-2">
            <div className="text-xs font-semibold text-zinc-200">
              Restoring from Backup (Command Line)
            </div>
            <div className="bg-zinc-950 p-3 rounded-lg font-mono text-[11px] text-zinc-300 overflow-x-auto">
              # Copy your backup into the Docker data directory:<br/>
              cp wol-manager-backup.db ./data/wol.db<br/>
              docker compose restart
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Homelab & Pi-hole Guide */}
      {activeTab === 'guide' && (
        <div className="max-w-3xl space-y-6 text-xs text-zinc-300">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
            <h3 className="text-sm font-semibold text-emerald-400 flex items-center gap-2">
              <Server className="h-4 w-4" />
              <span>Running WoL Manager Alongside Pi-hole on Raspberry Pi</span>
            </h3>

            <p className="leading-relaxed text-zinc-400">
              Pi-hole utilizes port 80 (admin web console) and port 53 (DNS server).
              WoL Manager is pre-configured to run on port <strong>8080</strong> (or any port of your choosing), completely avoiding port collisions.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="rounded-lg bg-zinc-800/60 p-3 border border-zinc-700/60">
                <div className="font-semibold text-zinc-200">Pi-hole Port Usage:</div>
                <ul className="list-disc list-inside mt-1.5 text-zinc-400 space-y-1">
                  <li>Port 53 UDP/TCP: DNS queries</li>
                  <li>Port 80 TCP: Admin GUI (lighttpd)</li>
                  <li>Port 67 UDP: DHCP (if enabled)</li>
                </ul>
              </div>

              <div className="rounded-lg bg-zinc-800/60 p-3 border border-zinc-700/60">
                <div className="font-semibold text-zinc-200">WoL Manager Port Usage:</div>
                <ul className="list-disc list-inside mt-1.5 text-zinc-400 space-y-1">
                  <li>Port 8080 TCP: Web Dashboard & API</li>
                  <li>Port 9 UDP: Magic packet broadcast</li>
                  <li>Zero conflicts with Pi-hole</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
            <h3 className="text-sm font-semibold text-emerald-400 flex items-center gap-2">
              <Network className="h-4 w-4" />
              <span>Why Docker Host Networking is Recommended for WoL</span>
            </h3>

            <p className="leading-relaxed text-zinc-400">
              In standard Docker bridge networking (<code className="text-zinc-300">docker0</code>), UDP broadcast packets (<code className="text-zinc-300">255.255.255.255</code>) are dropped by default by the Docker virtual bridge and do not egress onto your home LAN (<code className="text-zinc-300">eth0</code>).
            </p>
            <p className="leading-relaxed text-zinc-400">
              By specifying <code className="text-zinc-300 font-mono">network_mode: host</code> in your <code className="text-zinc-300 font-mono">docker-compose.yml</code>, the container shares the Raspberry Pi's native network stack, allowing raw UDP magic packets to be broadcast directly to your physical switch with 100% reliability.
            </p>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-4">
            <h3 className="text-sm font-semibold text-emerald-400 flex items-center gap-2">
              <Cpu className="h-4 w-4" />
              <span>Configuring Wake-on-LAN on a Windows 11/10 Gaming PC</span>
            </h3>

            <ol className="list-decimal list-inside space-y-2 text-zinc-300">
              <li>
                <strong>Enable in BIOS/UEFI:</strong> Enter motherboard BIOS (DEL/F2). Look for <em>Advanced &gt; APM Configuration</em> or <em>Power Management</em>. Enable <strong>"Power On By PCI-E"</strong> or <strong>"Wake on LAN"</strong>. Disable <strong>"ERP Ready" / "Deep Sleep"</strong> so the network card receives standby power.
              </li>
              <li>
                <strong>Windows Network Adapter Properties:</strong> Open <em>Device Manager &gt; Network adapters &gt; [Your Ethernet Adapter] &gt; Properties</em>.
                Under <em>Power Management</em>, check:
                <ul className="list-disc list-inside ml-4 mt-1 text-zinc-400">
                  <li>"Allow this device to wake the computer"</li>
                  <li>"Only allow a magic packet to wake the computer"</li>
                </ul>
              </li>
              <li>
                <strong>Disable Windows Fast Startup:</strong> In Windows Control Panel &gt; <em>Power Options &gt; Choose what the power buttons do</em> &gt; Click <em>"Change settings that are currently unavailable"</em> &gt; <strong>Uncheck "Turn on fast startup"</strong>. (Fast Startup puts Windows into a hybrid hibernation state that often cuts NIC power!).
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
};
