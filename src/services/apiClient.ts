import { Device, WakeEvent, AppSettings, NetworkInterfaceDetail, WakeProgressState, UserSession, SystemMetrics } from '../types/index.js';

const TOKEN_KEY = 'wol_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(endpoint, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    setStoredToken(null);
    window.dispatchEvent(new CustomEvent('auth:expired'));
    throw new Error('Session expired or unauthorized');
  }

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || data.message || `Request failed with status ${response.status}`);
  }

  return data as T;
}

// Authentication API
export const api = {
  auth: {
    getStatus: () => request<{ setupRequired: boolean; authRequired: boolean }>('/api/auth/status'),
    setup: (username: string, password: string) =>
      request<{ success: boolean; user: UserSession; token: string }>('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),
    login: (username: string, password: string) =>
      request<{ success: boolean; user: UserSession; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      }),
    getMe: () => request<{ user: UserSession }>('/api/auth/me'),
    changePassword: (currentPassword: string, newPassword: string) =>
      request<{ success: boolean; message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    logout: () => {
      setStoredToken(null);
    },
  },

  devices: {
    getAll: () => request<Device[]>('/api/devices'),
    getById: (id: number) => request<Device>(`/api/devices/${id}`),
    create: (data: Partial<Device>) =>
      request<Device>('/api/devices', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    update: (id: number, data: Partial<Device>) =>
      request<Device>(`/api/devices/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    delete: (id: number) =>
      request<{ success: boolean }>(`/api/devices/${id}`, {
        method: 'DELETE',
      }),
    wake: (id: number) =>
      request<{ success: boolean; message: string; wakeProgress?: WakeProgressState }>(`/api/devices/${id}/wake`, {
        method: 'POST',
      }),
    test: (id: number) =>
      request<{ online: boolean; latencyMs?: number; method: string; detail: string; status: string }>(
        `/api/devices/${id}/test`,
        { method: 'POST' }
      ),
    wakeAll: () =>
      request<{ success: boolean; wokenCount: number; results: any[] }>('/api/devices/wake-all', {
        method: 'POST',
      }),
    getActiveWakes: () => request<Record<number, WakeProgressState>>('/api/devices/active-wakes'),
    discoverIp: (mac: string) => request<{ mac: string; ip: string | null; found: boolean }>(`/api/devices/discover-ip?mac=${encodeURIComponent(mac)}`),
    scanNetwork: () => request<Array<{ ip: string; mac: string; iface: string }>>('/api/devices/scan-network'),
  },

  history: {
    getAll: (limit = 100) => request<WakeEvent[]>(`/api/history?limit=${limit}`),
    clear: () => request<{ success: boolean; message: string }>('/api/history', { method: 'DELETE' }),
  },

  settings: {
    get: () => request<AppSettings>('/api/settings'),
    update: (data: Partial<AppSettings>) =>
      request<AppSettings>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
  },

  system: {
    getInterfaces: () => request<NetworkInterfaceDetail[]>('/api/system/interfaces'),
    getHealth: () => request<SystemMetrics>('/api/system/health'),
    getBackupUrl: () => '/api/system/backup',
  },
};
