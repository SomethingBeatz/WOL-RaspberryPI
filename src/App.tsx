import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Navbar } from './components/Navbar.js';
import { DashboardView } from './components/DashboardView.js';
import { DevicesView } from './components/DevicesView.js';
import { HistoryView } from './components/HistoryView.js';
import { SettingsView } from './components/SettingsView.js';
import { DeviceModal } from './components/DeviceModal.js';
import { SetupView } from './components/SetupView.js';
import { LoginView } from './components/LoginView.js';
import { api, getStoredToken } from './services/apiClient.js';
import { 
  Device, 
  WakeEvent, 
  AppSettings, 
  NetworkInterfaceDetail, 
  WakeProgressState, 
  UserSession,
  SystemMetrics 
} from './types/index.js';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export default function App() {
  // Authentication & App State
  const [authChecked, setAuthChecked] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [user, setUser] = useState<UserSession | null>(null);

  // Main UI Tab
  const [currentTab, setCurrentTab] = useState<'dashboard' | 'devices' | 'history' | 'settings'>('dashboard');

  // Data states
  const [devices, setDevices] = useState<Device[]>([]);
  const [history, setHistory] = useState<WakeEvent[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [interfaces, setInterfaces] = useState<NetworkInterfaceDetail[]>([]);
  const [systemInfo, setSystemInfo] = useState<SystemMetrics | null>(null);
  const [activeWakes, setActiveWakes] = useState<Record<number, WakeProgressState>>({});
  const [rpiOnline, setRpiOnline] = useState(true);

  // Loading & Modals
  const [loadingDevices, setLoadingDevices] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);

  // Notification Toast
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ message, type });
    toastTimeoutRef.current = setTimeout(() => {
      setToast(null);
    }, 4500);
  };

  // Check auth & setup status on mount
  useEffect(() => {
    const initAuth = async () => {
      try {
        const status = await api.auth.getStatus();
        if (status.setupRequired) {
          setSetupRequired(true);
          setAuthChecked(true);
          return;
        }

        const token = getStoredToken();
        if (token) {
          try {
            const meRes = await api.auth.getMe();
            setUser(meRes.user);
          } catch {
            setUser(null);
          }
        }
      } catch {
        // If server is unreachable
        setRpiOnline(false);
      } finally {
        setAuthChecked(true);
      }
    };

    initAuth();

    const handleAuthExpired = () => {
      setUser(null);
      showToast('Session expired. Please sign in again.', 'error');
    };
    window.addEventListener('auth:expired', handleAuthExpired);
    return () => window.removeEventListener('auth:expired', handleAuthExpired);
  }, []);

  // Fetch initial data once authenticated
  const loadAllData = useCallback(async () => {
    if (!user) return;
    setLoadingDevices(true);
    try {
      const [devs, st, ifaces, sys, hist, wakes] = await Promise.all([
        api.devices.getAll().catch(() => []),
        api.settings.get().catch(() => null),
        api.system.getInterfaces().catch(() => []),
        api.system.getHealth().catch(() => null),
        api.history.getAll(50).catch(() => []),
        api.devices.getActiveWakes().catch(() => ({})),
      ]);

      setDevices(devs);
      if (st) setSettings(st);
      setInterfaces(ifaces);
      setSystemInfo(sys);
      setHistory(hist);
      setActiveWakes(wakes);
      setRpiOnline(true);
    } catch {
      setRpiOnline(false);
    } finally {
      setLoadingDevices(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadAllData();
    }
  }, [user, loadAllData]);

  // Polling loop for devices and active waking status
  useEffect(() => {
    if (!user) return;

    // Check if any device is actively waking
    const hasActiveWake = Object.values(activeWakes).some((w) => w.status === 'WAKING') ||
      devices.some((d) => d.status === 'WAKING');

    const intervalMs = hasActiveWake ? 2000 : 15000;

    const timer = setInterval(async () => {
      try {
        const [devs, wakes] = await Promise.all([
          api.devices.getAll(),
          api.devices.getActiveWakes(),
        ]);
        setDevices(devs);
        setActiveWakes(wakes);
        setRpiOnline(true);
      } catch {
        setRpiOnline(false);
      }
    }, intervalMs);

    return () => clearInterval(timer);
  }, [user, activeWakes, devices]);

  // Live Raspberry Pi telemetry polling (CPU, RAM, Temp, Uptime)
  const fetchTelemetry = useCallback(async () => {
    try {
      const metrics = await api.system.getHealth();
      setSystemInfo(metrics);
      setRpiOnline(true);
    } catch {
      setRpiOnline(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchTelemetry();
    const interval = setInterval(fetchTelemetry, 4000);
    return () => clearInterval(interval);
  }, [user, fetchTelemetry]);

  // Wake single device
  const handleWake = async (id: number) => {
    try {
      const target = devices.find((d) => d.id === id);
      const res = await api.devices.wake(id);

      // Optimistically update device status
      setDevices((prev) =>
        prev.map((d) => (d.id === id ? { ...d, status: 'WAKING' } : d))
      );

      if (res.wakeProgress) {
        setActiveWakes((prev) => ({ ...prev, [id]: res.wakeProgress! }));
      }

      showToast(res.message || `Magic packet sent to ${target?.name}`);

      // Refresh history log shortly after
      setTimeout(async () => {
        try {
          const freshHistory = await api.history.getAll(50);
          setHistory(freshHistory);
        } catch {}
      }, 2000);
    } catch (err: any) {
      showToast(err.message || 'Failed to send Wake-on-LAN packet', 'error');
    }
  };

  // Test single device connection
  const handleTest = async (id: number) => {
    try {
      const target = devices.find((d) => d.id === id);
      const res = await api.devices.test(id);

      // Update in local state
      setDevices((prev) =>
        prev.map((d) => (d.id === id ? { ...d, status: res.status as any } : d))
      );

      if (res.online) {
        showToast(`${target?.name} is ONLINE (${res.method.toUpperCase()}, ${res.latencyMs}ms)`);
      } else {
        showToast(`${target?.name} is OFFLINE (${res.detail})`, 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Connectivity test failed', 'error');
    }
  };

  // Wake all enabled devices
  const handleWakeAll = async () => {
    try {
      const res = await api.devices.wakeAll();
      showToast(`Magic packets sent to ${res.wokenCount} enabled devices!`);

      // Refresh devices
      const freshDevs = await api.devices.getAll();
      setDevices(freshDevs);
    } catch (err: any) {
      showToast(err.message || 'Failed to wake all devices', 'error');
    }
  };

  // Save (Create or Edit) Device
  const handleSaveDevice = async (deviceData: Partial<Device>) => {
    if (editingDevice) {
      const updated = await api.devices.update(editingDevice.id, deviceData);
      setDevices((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      showToast(`Updated "${updated.name}" successfully`);
    } else {
      const created = await api.devices.create(deviceData);
      setDevices((prev) => [...prev, created]);
      showToast(`Added "${created.name}" successfully`);
    }
  };

  // Delete device
  const handleDeleteDevice = async (id: number) => {
    const target = devices.find((d) => d.id === id);
    await api.devices.delete(id);
    setDevices((prev) => prev.filter((d) => d.id !== id));
    showToast(`Deleted "${target?.name || 'Device'}"`);
  };

  // Toggle enabled/disabled
  const handleToggleEnabled = async (device: Device) => {
    const updated = await api.devices.update(device.id, { enabled: !device.enabled });
    setDevices((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    showToast(`${updated.name} ${updated.enabled ? 'enabled' : 'disabled'}`);
  };

  // Clear history
  const handleClearHistory = async () => {
    await api.history.clear();
    setHistory([]);
    showToast('Wake event history cleared');
  };

  // Refresh history
  const handleRefreshHistory = async () => {
    setLoadingHistory(true);
    try {
      const fresh = await api.history.getAll(100);
      setHistory(fresh);
      showToast('History refreshed');
    } finally {
      setLoadingHistory(false);
    }
  };

  // Save settings
  const handleSaveSettings = async (newSettings: Partial<AppSettings>) => {
    const updated = await api.settings.update(newSettings);
    setSettings(updated);
  };

  const handleLogout = () => {
    api.auth.logout();
    setUser(null);
    showToast('Signed out successfully');
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-sm">
        Initializing WoL Manager...
      </div>
    );
  }

  if (setupRequired) {
    return (
      <SetupView
        onSetupSuccess={(newUser) => {
          setSetupRequired(false);
          setUser(newUser);
        }}
      />
    );
  }

  if (!user) {
    return <LoginView onLoginSuccess={(loggedInUser) => setUser(loggedInUser)} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100 selection:bg-emerald-500/30 selection:text-white">
      {/* Top Navbar */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        user={user}
        onLogout={handleLogout}
        rpiOnline={rpiOnline}
        systemInfo={systemInfo}
        onRefreshMetrics={fetchTelemetry}
      />

      {/* Main Content Area */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
        {currentTab === 'dashboard' && (
          <DashboardView
            devices={devices}
            activeWakes={activeWakes}
            onWake={handleWake}
            onTest={handleTest}
            onEdit={(dev) => {
              setEditingDevice(dev);
              setModalOpen(true);
            }}
            onAddDevice={() => {
              setEditingDevice(null);
              setModalOpen(true);
            }}
            onWakeAll={handleWakeAll}
            onRefresh={loadAllData}
            loading={loadingDevices}
          />
        )}

        {currentTab === 'devices' && (
          <DevicesView
            devices={devices}
            onAddDevice={() => {
              setEditingDevice(null);
              setModalOpen(true);
            }}
            onEditDevice={(dev) => {
              setEditingDevice(dev);
              setModalOpen(true);
            }}
            onDeleteDevice={handleDeleteDevice}
            onToggleEnabled={handleToggleEnabled}
            onWakeDevice={handleWake}
            onTestDevice={handleTest}
          />
        )}

        {currentTab === 'history' && (
          <HistoryView
            events={history}
            onClearHistory={handleClearHistory}
            onRefresh={handleRefreshHistory}
            loading={loadingHistory}
          />
        )}

        {currentTab === 'settings' && settings && (
          <SettingsView
            settings={settings}
            interfaces={interfaces}
            onSaveSettings={handleSaveSettings}
            systemInfo={systemInfo}
          />
        )}
      </main>

      {/* Add / Edit Device Modal */}
      <DeviceModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingDevice(null);
        }}
        onSave={handleSaveDevice}
        initialDevice={editingDevice}
        interfaces={interfaces}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-xs text-white shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-2">
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
          )}
          <span className="font-medium">{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="ml-2 text-zinc-500 hover:text-zinc-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Quiet Homelab Footer */}
      <footer className="border-t border-zinc-800/60 bg-zinc-950 py-4 text-center text-xs text-zinc-500">
        <div className="mx-auto max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Wake-on-LAN Manager · Self-Hosted on Raspberry Pi</span>
          <span className="font-mono text-[11px] text-zinc-600">Local UDP Magic Packet Dispatcher</span>
        </div>
      </footer>
    </div>
  );
}
