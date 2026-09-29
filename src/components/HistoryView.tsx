import React, { useState } from 'react';
import { 
  History as HistoryIcon, 
  Trash2, 
  RefreshCw, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  XCircle,
  FileSpreadsheet
} from 'lucide-react';
import { WakeEvent } from '../types/index.js';

interface HistoryViewProps {
  events: WakeEvent[];
  onClearHistory: () => Promise<void>;
  onRefresh: () => Promise<void>;
  loading: boolean;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  events,
  onClearHistory,
  onRefresh,
  loading,
}) => {
  const [clearing, setClearing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleClear = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setClearing(true);
    setConfirmClear(false);
    try {
      await onClearHistory();
    } finally {
      setClearing(false);
    }
  };

  const exportCsv = () => {
    if (events.length === 0) return;
    const headers = ['ID', 'Device ID', 'Device Name', 'Timestamp', 'Result', 'Response Time (ms)', 'Source IP', 'Notes'];
    const rows = events.map((e) => [
      e.id,
      e.device_id,
      `"${e.device_name.replace(/"/g, '""')}"`,
      e.timestamp,
      e.result,
      e.response_time_ms || '',
      e.source_ip,
      `"${(e.notes || '').replace(/"/g, '""')}"`,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `wol-wake-history-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Wake Event History</h1>
          <p className="text-xs text-zinc-400 mt-1">
            Audit log of all magic packet dispatches, detection times, and triggering clients.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {events.length > 0 && (
            <button
              onClick={exportCsv}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-300 bg-zinc-900 border border-zinc-800 rounded-lg hover:bg-zinc-800 transition-colors"
              title="Export events as CSV"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-zinc-400" />
              <span>Export CSV</span>
            </button>
          )}

          <button
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-300 bg-zinc-900 border border-zinc-800 rounded-lg hover:bg-zinc-800 transition-colors"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin text-emerald-400' : ''}`} />
            <span>Refresh</span>
          </button>

          {events.length > 0 && (
            <button
              onClick={handleClear}
              disabled={clearing}
              className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors border ${
                confirmClear
                  ? 'bg-rose-600 border-rose-500 text-white animate-pulse'
                  : 'bg-zinc-900 border-zinc-800 text-rose-400 hover:bg-zinc-800 hover:text-rose-300'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{confirmClear ? 'Confirm Clear All?' : 'Clear History'}</span>
            </button>
          )}
        </div>
      </div>

      {/* History Log Table */}
      <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/60 shadow-xs">
        <table className="w-full text-left text-xs text-zinc-300">
          <thead className="border-b border-zinc-800 bg-zinc-900/80 font-semibold text-zinc-400">
            <tr>
              <th className="px-4 py-3">Device</th>
              <th className="px-4 py-3">Date & Time</th>
              <th className="px-4 py-3">Result</th>
              <th className="px-4 py-3 text-right">Boot Time</th>
              <th className="px-4 py-3">Source IP</th>
              <th className="px-4 py-3">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800">
            {events.length > 0 ? (
              events.map((event) => {
                const date = new Date(event.timestamp);
                const formattedDate = date.toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                });
                const formattedTime = date.toLocaleTimeString(undefined, {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });

                const isSuccess = event.result === 'SUCCESS';
                const isTimeout = event.result === 'TIMEOUT';

                return (
                  <tr key={event.id} className="hover:bg-zinc-800/40 transition-colors">
                    <td className="px-4 py-3.5 font-semibold text-zinc-100">
                      {event.device_name}
                    </td>

                    <td className="px-4 py-3.5 text-zinc-400 font-mono">
                      <span>{formattedDate}</span> <span className="text-zinc-500">{formattedTime}</span>
                    </td>

                    <td className="px-4 py-3.5">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                        isSuccess
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : isTimeout
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                          : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                      }`}>
                        {isSuccess ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : isTimeout ? (
                          <Clock className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        <span>{event.result === 'SUCCESS' ? 'Wake successful' : event.result}</span>
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-right font-mono text-zinc-300">
                      {event.response_time_ms !== null ? (
                        <span className="text-emerald-400">
                          {Math.round(event.response_time_ms / 1000)} seconds
                        </span>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 font-mono text-zinc-400">
                      {event.source_ip}
                    </td>

                    <td className="px-4 py-3.5 text-zinc-400 max-w-xs truncate">
                      {event.notes || '—'}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-zinc-500">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <HistoryIcon className="h-6 w-6 text-zinc-600" />
                    <span>No Wake-on-LAN events recorded yet.</span>
                    <span className="text-[11px] text-zinc-600">Events will appear here when you click WAKE on any device.</span>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
