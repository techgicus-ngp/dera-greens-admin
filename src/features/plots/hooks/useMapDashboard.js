import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '@/context/ToastContext';
import {
  getCachedMap, getConfiguredDefaultMapId, renameMap, resolveDefaultMapId, saveCategoryRatesAndPlots, savePlots,
  setMapEnabled, subscribeMap,
} from '@/services/mapService';
import { errorMessage } from '@/utils/format';
import { isHiddenType, isPriceLocked } from '@/utils/plot';

const plural = (n, w) => `${n} ${w}${n !== 1 ? 's' : ''}`;

/**
 * All server-facing state for the layout dashboard: live-subscribed map, and
 * optimistic mutations (single edit, bulk edit, rates, enable / rename).
 */
export function useMapDashboard(mapId) {
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const knownId = mapId || getConfiguredDefaultMapId();
  const [map, setMap] = useState(() => (knownId ? getCachedMap(knownId) : null));
  const [loading, setLoading] = useState(() => !(knownId && getCachedMap(knownId)));
  const [pendingWrites, setPendingWrites] = useState(0);
  const mapRef = useRef(null);
  mapRef.current = map;

  // ── Load / Live Subscription ───────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    let unsub = null;

    const cached = knownId ? getCachedMap(knownId) : null;
    if (cached) {
      setMap(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    const startSubscription = (targetId) => {
      if (!alive) return;
      if (!targetId) {
        setMap(null);
        setLoading(false);
        toastRef.current.error('Map not found');
        return;
      }

      unsub = subscribeMap(
        targetId,
        (m) => {
          if (!alive) return;
          setMap(m);
          setLoading(false);
          if (!m) toastRef.current.error('Map not found');
        },
        (e) => {
          if (!alive) return;
          setLoading(false);
          toastRef.current.error(`Error loading map: ${errorMessage(e)}`);
        },
      );
    };

    if (knownId) {
      startSubscription(knownId);
    } else {
      resolveDefaultMapId()
        .then(startSubscription)
        .catch((e) => {
          if (!alive) return;
          setLoading(false);
          toastRef.current.error(`Error loading map: ${errorMessage(e)}`);
        });
    }

    return () => {
      alive = false;
      unsub?.();
    };
  }, [knownId]);

  const patchMap = useCallback((patch) => setMap((m) => (m ? { ...m, ...patch } : m)), []);

  /**
   * Apply an optimistic state update immediately and sync to Firestore in the
   * background. On error, mapService refreshes from server to roll back state.
   */
  const runOptimistic = useCallback((applyLocal, writeRemote, okMessage) => {
    const current = mapRef.current;
    if (!current) return false;
    applyLocal(current);
    setPendingWrites((n) => n + 1);
    writeRemote(current)
      .then((msg) => toastRef.current.success(msg ?? okMessage))
      .catch((e) => toastRef.current.error(`Error: ${errorMessage(e)}`))
      .finally(() => setPendingWrites((n) => Math.max(0, n - 1)));
    return true;
  }, []);

  const applyPlotPatches = useCallback((changes) => {
    const bySr = new Map(changes.map((c) => [String(c.srNo), c.plot]));
    setMap((cur) => (cur ? { ...cur, plots: cur.plots.map((p) => bySr.get(String(p.srNo)) ?? p) } : cur));
  }, []);

  // ── Map-level actions ──────────────────────────────────────────────────────
  const toggleEnabled = () => {
    const m = mapRef.current;
    if (!m) return false;
    const next = !m.isEnabled;
    return runOptimistic(
      () => patchMap({ isEnabled: next }),
      () => setMapEnabled(m.id, next).then(() => `Map "${m.name}" ${next ? 'enabled' : 'disabled'}`),
    );
  };

  const rename = (name) =>
    runOptimistic(
      () => patchMap({ name }),
      (m) => renameMap(m.id, name).then(() => `Map renamed to "${name}"`),
    );

  // ── Plot actions ───────────────────────────────────────────────────────────
  const updatePlot = (updated, matchSrNo = updated.srNo) => {
    const changes = [{ srNo: matchSrNo, plot: updated }];
    return runOptimistic(
      () => applyPlotPatches(changes),
      (m) => savePlots(m.id, changes),
      'Plot updated successfully',
    );
  };

  const bulkUpdate = (srNos, makePatch, message) => {
    const current = mapRef.current;
    if (!current) return false;
    const changes = [];
    for (const p of current.plots) {
      if (!srNos.has(p.srNo)) continue;
      changes.push({ srNo: p.srNo, plot: { ...p, ...makePatch(p, current) } });
    }
    if (!changes.length) return true;
    return runOptimistic(
      () => applyPlotPatches(changes),
      (m) => savePlots(m.id, changes),
      message(changes.length),
    );
  };

  const bulkStatus = (srNos, status) =>
    bulkUpdate(srNos, () => ({ status }), (n) => `${plural(n, 'plot')} marked ${status}`);

  /** Price follows the category rate unless the plot's price is already locked. */
  const bulkCategory = (srNos, category) =>
    bulkUpdate(
      srNos,
      (p, m) => {
        const rate = m.categoryRates[category] ?? 0;
        return {
          category,
          price: rate > 0 && !isPriceLocked(p.status) ? Math.round(rate * p.areaSqFt) : p.price,
        };
      },
      (n) => `${plural(n, 'plot')} set to ${category}`,
    );

  /** mode: 'rate' (category rate) | 'sqft' (₹ per ft²) | 'total' (fixed price). */
  const bulkPrice = (srNos, mode, value) =>
    bulkUpdate(
      srNos,
      (p, m) => {
        if (mode === 'rate') {
          const r = m.categoryRates[p.category] ?? 0;
          return { price: r > 0 ? Math.round(r * p.areaSqFt) : p.price };
        }
        return { price: mode === 'sqft' ? Math.round(value * p.areaSqFt) : value };
      },
      (n) => `Price updated on ${plural(n, 'plot')}`,
    );

  /** Save category rates; optionally write them onto every unlocked plot in one write. */
  const saveRates = (rates, apply) => {
    const current = mapRef.current;
    if (!current) return false;
    const changes = [];
    if (apply) {
      for (const p of current.plots) {
        const r = rates[p.category] ?? 0;
        if (!isHiddenType(p) && !isPriceLocked(p.status) && r > 0) {
          changes.push({ srNo: p.srNo, plot: { ...p, price: Math.round(r * p.areaSqFt) } });
        }
      }
    }
    const okMessage = apply
      ? `Rates saved · price updated on ${plural(changes.length, 'plot')} (Token / Part Payment / Agreement / Sold skipped)`
      : 'Category rates saved';

    return runOptimistic(
      () => {
        if (changes.length) {
          const bySr = new Map(changes.map((c) => [String(c.srNo), c.plot]));
          setMap((cur) =>
            cur
              ? { ...cur, categoryRates: rates, plots: cur.plots.map((p) => bySr.get(String(p.srNo)) ?? p) }
              : cur,
          );
        } else {
          patchMap({ categoryRates: rates });
        }
      },
      (m) => saveCategoryRatesAndPlots(m.id, rates, changes),
      okMessage,
    );
  };

  return {
    map,
    loading,
    busy: pendingWrites > 0,
    toggleEnabled,
    rename,
    updatePlot,
    bulkStatus,
    bulkCategory,
    bulkPrice,
    saveRates,
  };
}
