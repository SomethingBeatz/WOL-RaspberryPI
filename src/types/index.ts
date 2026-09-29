export type DeviceType = 
  | 'gaming_pc' 
  | 'desktop' 
  | 'server' 
  | 'nas' 
  | 'laptop' 
  | 'media_center' 
  | 'console' 
  | 'other';

export type DeviceStatus = 'ONLINE' | 'OFFLINE' | 'UNKNOWN' | 'WAKING';

export interface Device {
  id: number;
  name: string;
  mac_address: string;
  ip_address: string;
  description: string;
  device_type: DeviceType;
  broadcast_address: string;
  wol_port: number;
  enabled: boolean;
  created_at: string;
  updated_at: string;
  last_seen: string | null;
  status: DeviceStatus;
}

export interface WakeEvent {
  id: number;
  device_id: number;
  device_name: string;
  timestamp: string;
  result: 'SUCCESS' | 'TIMEOUT' | 'FAILED';
  response_time_ms: number | null;
  source_ip: string;
  notes?: string;
}

export interface AppSettings {
  network_interface: string;
  broadcast_address: string;
  default_wol_port: number;
  polling_interval_sec: number;
  online_timeout_sec: number;
  session_timeout_hours: number;
  app_name: string;
  timezone: string;
  log_level: 'debug' | 'info' | 'warn' | 'error';
}

export interface UserSession {
  id: number;
  username: string;
  created_at: string;
  last_login: string | null;
}

export interface NetworkInterfaceDetail {
  name: string;
  ip: string;
  netmask: string;
  broadcast: string;
  mac: string;
  internal: boolean;
}

export interface NetworkInterfaceInfo extends NetworkInterfaceDetail {}

export interface WakeProgressState {
  deviceId: number;
  deviceName: string;
  startTime: number;
  elapsedSeconds: number;
  status: 'SENDING' | 'WAKING' | 'ONLINE' | 'TIMEOUT' | 'FAILED';
  message: string;
  bootDetectedSeconds?: number;
}

export interface SystemMetrics {
  status: string;
  timestamp: string;
  uptimeSeconds: number;
  uptimeFormatted: string;
  hostname: string;
  platform: string;
  arch: string;
  rpiModel: string | null;
  cpu: {
    usagePercent: number;
    cores: number;
    model: string;
    temperatureC: number | null;
    temperatureF: number | null;
    loadAverage: [number, number, number];
  };
  memory: {
    totalBytes: number;
    freeBytes: number;
    usedBytes: number;
    usedPercent: number;
    usedFormatted: string;
    totalFormatted: string;
  };
}
