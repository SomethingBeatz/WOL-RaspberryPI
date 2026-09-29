import os from 'node:os';
import fs from 'node:fs';

export interface SystemMetricsResponse {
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

// Track previous CPU times to compute precise delta usage
let lastCpuSnapshot: { idle: number; total: number } | null = null;
let lastCpuTime = 0;
let cachedCpuPercent = 0;

function sampleCpuTicks(): { idle: number; total: number } {
  const cpus = os.cpus();
  let totalIdle = 0;
  let totalTick = 0;

  for (const cpu of cpus) {
    for (const type in cpu.times) {
      totalTick += (cpu.times as any)[type];
    }
    totalIdle += cpu.times.idle;
  }

  return { idle: totalIdle, total: totalTick };
}

export function getCpuUsagePercent(): number {
  const now = Date.now();
  const currentSnapshot = sampleCpuTicks();

  if (!lastCpuSnapshot || now - lastCpuTime < 800) {
    if (!lastCpuSnapshot) {
      lastCpuSnapshot = currentSnapshot;
      lastCpuTime = now;
      // Initial estimate from 1m loadavg
      const cores = Math.max(1, os.cpus().length);
      cachedCpuPercent = Math.min(100, Math.round((os.loadavg()[0] / cores) * 100));
    }
    return cachedCpuPercent;
  }

  const idleDelta = currentSnapshot.idle - lastCpuSnapshot.idle;
  const totalDelta = currentSnapshot.total - lastCpuSnapshot.total;

  lastCpuSnapshot = currentSnapshot;
  lastCpuTime = now;

  if (totalDelta <= 0) {
    return cachedCpuPercent;
  }

  const usageRatio = 1 - idleDelta / totalDelta;
  cachedCpuPercent = Math.max(0, Math.min(100, Math.round(usageRatio * 100)));
  return cachedCpuPercent;
}

export function getRaspberryPiModel(): string | null {
  const modelPaths = [
    '/sys/firmware/devicetree/base/model',
    '/proc/device-tree/model',
  ];

  for (const p of modelPaths) {
    try {
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, 'utf8').replace(/\0/g, '').trim();
        if (raw) return raw;
      }
    } catch {
      // Ignore
    }
  }

  return null;
}

export function getCpuTemperature(): { celsius: number | null; fahrenheit: number | null } {
  const tempPaths = [
    '/sys/class/thermal/thermal_zone0/temp',
    '/sys/class/hwmon/hwmon0/temp1_input',
    '/sys/devices/virtual/thermal/thermal_zone0/temp',
  ];

  for (const p of tempPaths) {
    try {
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, 'utf8').trim();
        const rawNum = Number(raw);
        if (!isNaN(rawNum) && rawNum > 0) {
          // If > 1000, value is millidegrees C
          const celsiusVal = rawNum > 1000 ? rawNum / 1000 : rawNum;
          if (celsiusVal >= 0 && celsiusVal <= 125) {
            const celsius = Math.round(celsiusVal * 10) / 10;
            const fahrenheit = Math.round(((celsius * 9) / 5 + 32) * 10) / 10;
            return { celsius, fahrenheit };
          }
        }
      }
    } catch {
      // Ignore
    }
  }

  return { celsius: null, fahrenheit: null };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  if (bytes < 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  parts.push(`${minutes}m`);

  return parts.join(' ');
}

export function getSystemMetrics(): SystemMetricsResponse {
  const totalMem = os.totalmem();
  let availableMem = os.freemem();

  // On Linux, /proc/meminfo provides MemAvailable which accounts for cache and buffers
  try {
    if (fs.existsSync('/proc/meminfo')) {
      const meminfo = fs.readFileSync('/proc/meminfo', 'utf8');
      const match = meminfo.match(/MemAvailable:\s+(\d+)\s+kB/i);
      if (match && match[1]) {
        availableMem = parseInt(match[1], 10) * 1024;
      }
    }
  } catch {
    // Fall back to os.freemem()
  }

  const usedMem = Math.max(0, totalMem - availableMem);
  const usedMemPercent = Math.min(100, Math.max(0, Math.round((usedMem / totalMem) * 100)));

  const cpus = os.cpus();
  const cpuModel = cpus.length > 0 ? cpus[0].model : 'ARM Processor';
  const cpuUsagePercent = getCpuUsagePercent();
  const temps = getCpuTemperature();
  const uptimeSec = Math.round(os.uptime());
  const rpiModel = getRaspberryPiModel();
  const loadAvg = os.loadavg();

  return {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptimeSeconds: uptimeSec,
    uptimeFormatted: formatUptime(uptimeSec),
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    rpiModel,
    cpu: {
      usagePercent: cpuUsagePercent,
      cores: cpus.length,
      model: cpuModel,
      temperatureC: temps.celsius,
      temperatureF: temps.fahrenheit,
      loadAverage: [
        Math.round(loadAvg[0] * 100) / 100,
        Math.round(loadAvg[1] * 100) / 100,
        Math.round(loadAvg[2] * 100) / 100,
      ],
    },
    memory: {
      totalBytes: totalMem,
      freeBytes: availableMem,
      usedBytes: usedMem,
      usedPercent: usedMemPercent,
      usedFormatted: formatBytes(usedMem),
      totalFormatted: formatBytes(totalMem),
    },
  };
}
