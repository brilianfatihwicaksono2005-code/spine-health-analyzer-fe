import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LuClock,
  LuLoaderCircle,
  LuRefreshCw,
  LuTrash2,
  LuTriangleAlert,
} from 'react-icons/lu';
import ResultCard from '../components/ResultCard';
import {
  clearPredictionHistory,
  deletePredictionHistoryItem,
  getPredictionHistory,
} from '../services/api';
import type { PredictionHistoryItem, PredictResponse } from '../types/spine';

const PARAM_COLUMNS: Array<{
  key: keyof Pick<
    PredictionHistoryItem,
    | 'pelvic_incidence'
    | 'pelvic_tilt'
    | 'lumbar_lordosis_angle'
    | 'sacral_slope'
    | 'pelvic_radius'
    | 'degree_spondylolisthesis'
  >;
  short: string;
}> = [
  { key: 'pelvic_incidence', short: 'PI' },
  { key: 'pelvic_tilt', short: 'PT' },
  { key: 'lumbar_lordosis_angle', short: 'LLA' },
  { key: 'sacral_slope', short: 'SS' },
  { key: 'pelvic_radius', short: 'PR' },
  { key: 'degree_spondylolisthesis', short: 'DS' },
];

function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function getDiagnosisBadgeClass(prediction: string): string {
  const normalized = prediction.toLowerCase();
  if (normalized === 'normal') {
    return 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]';
  }
  if (normalized === 'hernia') {
    return 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]';
  }
  return 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]';
}

function getTopConfidence(probabilities: Record<string, number>): number {
  const values = Object.values(probabilities);
  if (values.length === 0) return 0;
  return Math.max(...values) * 100;
}

export default function HistoryPage() {
  const [items, setItems] = useState<PredictionHistoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [diagnosisFilter, setDiagnosisFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [clearing, setClearing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const handleRefresh = useCallback(() => {
    setLoading(true);
    setError(null);
    setRefreshTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchHistory() {
      try {
        const response = await getPredictionHistory(100, 0);
        if (cancelled) return;
        setItems(response.items);
        setTotal(response.total);
        setSelectedId((current) => {
          if (current !== null && response.items.some((item) => item.id === current)) {
            return current;
          }
          return response.items[0]?.id ?? null;
        });
      } catch (caughtError) {
        if (cancelled) return;
        setError(
          caughtError instanceof Error ? caughtError.message : 'Failed to load prediction history.',
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchHistory();
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  const filteredItems = useMemo(
    () =>
      items.filter((item) => {
        if (diagnosisFilter !== 'all' && item.prediction !== diagnosisFilter) return false;
        if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
        return true;
      }),
    [items, diagnosisFilter, sourceFilter],
  );

  const selectedItem = useMemo(
    () => filteredItems.find((item) => item.id === selectedId) ?? filteredItems[0] ?? null,
    [filteredItems, selectedId],
  );

  const selectedResult: PredictResponse | null = selectedItem
    ? {
        prediction: selectedItem.prediction,
        probabilities: selectedItem.probabilities,
        clinical_flags: selectedItem.clinical_flags,
        history_id: selectedItem.id,
        created_at: selectedItem.created_at,
      }
    : null;

  const handleDelete = async (id: number) => {
    setBusyId(id);
    setError(null);
    try {
      await deletePredictionHistoryItem(id);
      setItems((current) => current.filter((item) => item.id !== id));
      setTotal((current) => Math.max(0, current - 1));
      if (selectedId === id) setSelectedId(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Failed to delete item.');
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAll = async () => {
    if (items.length === 0) return;
    if (!window.confirm('Hapus semua riwayat prediksi dari database?')) return;
    setClearing(true);
    setError(null);
    try {
      await clearPredictionHistory();
      setItems([]);
      setTotal(0);
      setSelectedId(null);
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Failed to clear history.');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[#1E293B]">
            Prediction History
          </h1>
          <p className="mt-0.5 text-xs text-[#64748B]">
            Saved results from Run Prediction along with timestamps and input parameters.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#1E293B] transition hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <LuRefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleClearAll()}
            disabled={clearing || items.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#FECACA] bg-white px-3 text-xs font-medium text-[#B91C1C] transition hover:bg-[#FEF2F2] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <LuTrash2 className="h-3.5 w-3.5" />
            Clear All
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[8px] border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#991B1B]"
        >
          <LuTriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
          <div>
            <p className="font-semibold text-[#991B1B]">Failed to load history</p>
            <p className="mt-0.5 text-[#B91C1C]">{error}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1fr_340px]">
        <section className="overflow-hidden rounded-[8px] border border-[#E2E8F0] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] p-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by diagnosis"
                value={diagnosisFilter}
                onChange={(e) => setDiagnosisFilter(e.target.value)}
                className="h-8 rounded-[6px] border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#1E293B] focus:border-[#0F5C7A] focus:outline-none focus:ring-1 focus:ring-[#0F5C7A]"
              >
                <option value="all">All diagnoses</option>
                <option value="Normal">Normal</option>
                <option value="Hernia">Hernia</option>
                <option value="Spondylolisthesis">Spondylolisthesis</option>
              </select>

              <select
                aria-label="Filter by source"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="h-8 rounded-[6px] border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#1E293B] focus:border-[#0F5C7A] focus:outline-none focus:ring-1 focus:ring-[#0F5C7A]"
              >
                <option value="all">All sources</option>
                <option value="manual">Parameter Entry</option>
                <option value="xray">Radiographic Analysis</option>
              </select>
            </div>

            <span className="font-mono-numbers text-[11px] text-[#64748B]">
              {filteredItems.length} of {total} saved
            </span>
          </div>

          {loading ? (
            <div className="flex items-center gap-3 p-6 text-xs text-[#64748B]">
              <LuLoaderCircle className="h-4 w-4 animate-spin text-[#0F5C7A]" />
              Loading saved prediction history...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <LuClock className="h-6 w-6 text-[#94A3B8]" />
              <p className="mt-2 text-xs font-semibold text-[#1E293B]">
                Belum ada riwayat prediksi
              </p>
              <p className="mt-1 max-w-sm text-[11px] text-[#64748B]">
                Klik tombol Run Prediction di halaman Radiographic Analysis atau Parameter Entry untuk menyimpan hasil ke database.
              </p>
            </div>
          ) : (
            <div className="max-h-[560px] overflow-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <tr>
                    <th className="px-3.5 py-2.5">Waktu</th>
                    <th className="px-3.5 py-2.5">Sumber</th>
                    <th className="px-3.5 py-2.5">Diagnosis</th>
                    <th className="px-3.5 py-2.5">Confidence</th>
                    {PARAM_COLUMNS.map((col) => (
                      <th key={col.key} className="px-2.5 py-2.5">{col.short}</th>
                    ))}
                    <th className="px-3 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredItems.map((item) => {
                    const isSelected = selectedItem?.id === item.id;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedId(item.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#F0F6F9]' : 'hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <td className="whitespace-nowrap px-3.5 py-2.5 font-mono-numbers text-[11px] text-[#475569]">
                          {formatDateTime(item.created_at)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span className="inline-flex rounded-[4px] border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-medium uppercase text-[#475569]">
                            {item.source === 'xray' ? 'X-Ray' : 'Manual'}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`inline-flex rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${getDiagnosisBadgeClass(
                              item.prediction,
                            )}`}
                          >
                            {item.prediction}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 font-mono-numbers font-medium text-[#1E293B]">
                          {getTopConfidence(item.probabilities).toFixed(1)}%
                        </td>
                        {PARAM_COLUMNS.map((col) => (
                          <td
                            key={col.key}
                            className="px-2.5 py-2.5 font-mono-numbers text-[#1E293B]"
                          >
                            {item[col.key].toFixed(1)}
                          </td>
                        ))}
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDelete(item.id);
                            }}
                            disabled={busyId === item.id}
                            aria-label={`Delete history item ${item.id}`}
                            className="inline-flex rounded-[4px] p-1 text-[#94A3B8] transition hover:bg-[#FEF2F2] hover:text-[#B91C1C] disabled:opacity-40"
                          >
                            <LuTrash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="space-y-3 lg:sticky lg:top-6">
          {selectedItem && (
            <div className="rounded-[8px] border border-[#E2E8F0] bg-white px-4 py-2.5 text-[11px] text-[#64748B]">
              <span className="font-semibold text-[#1E293B]">Record #{selectedItem.id}</span>
              {' · '}
              <span className="font-mono-numbers">{formatDateTime(selectedItem.created_at)}</span>
            </div>
          )}
          <ResultCard data={selectedResult} loading={false} error={null} />
        </div>
      </div>
    </div>
  );
}
