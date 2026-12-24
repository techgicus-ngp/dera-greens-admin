// import {
//   collection, doc, documentId, getDoc, getDocs, limit, orderBy, query, runTransaction, updateDoc, where,
// } from 'firebase/firestore';
// import { db } from '@/config/firebase';
// import { env } from '@/config/env';
// import { COLLECTIONS } from '@/config/constants';
// import { normalizePlot, serializePlot } from '@/models/plot';
// import { isHiddenType } from '@/utils/plot';

// const mapRef = (id) => doc(db, COLLECTIONS.maps, id);

// function toMap(snap) {
//   const d = snap.data() ?? {};
//   const rates = {};
//   for (const [k, v] of Object.entries(d.categoryRates ?? {})) rates[k] = Number(v) || 0;
//   return {
//     id: snap.id,
//     name: d.name ?? 'Unnamed Map',
//     isEnabled: d.isEnabled ?? true,
//     categoryRates: rates,
//     plots: (d.plots ?? []).map(normalizePlot),
//   };
// }

// export async function fetchMap(mapId) {
//   const snap = await getDoc(mapRef(mapId));
//   return snap.exists() ? toMap(snap) : null;
// }

// /** The configured default map, or the most recently created one. */
// export async function fetchDefaultMap() {
//   if (env.defaultMapId) {
//     const m = await fetchMap(env.defaultMapId);
//     if (m) return m;
//   }
//   const snap = await getDocs(query(collection(db, COLLECTIONS.maps), orderBy('createdDate', 'desc'), limit(1)));
//   return snap.empty ? null : toMap(snap.docs[0]);
// }

// /** Map ids this app may use: VITE_DEFAULT_MAP_ID + VITE_ALLOWED_MAP_IDS. Empty = no restriction. */
// const configuredMapIds = () => [...new Set([env.defaultMapId, ...env.allowedMapIds].filter(Boolean))];

// /** Map documents, limited to the configured ids (or every map when none are configured). */
// async function fetchMapDocs() {
//   const ids = configuredMapIds();
//   if (ids.length === 0) return (await getDocs(collection(db, COLLECTIONS.maps))).docs;
//   // Firestore `in` accepts at most 30 values per query.
//   const chunks = [];
//   for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
//   const snaps = await Promise.all(
//     chunks.map((c) => getDocs(query(collection(db, COLLECTIONS.maps), where(documentId(), 'in', c)))),
//   );
//   return snaps.flatMap((s) => s.docs);
// }

// /** Maps offered in the selector (lightweight: no plot normalisation). */
// export async function listMaps() {
//   const docs = await fetchMapDocs();
//   return docs
//     .map((d) => {
//       const x = d.data();
//       const plots = (x.plots ?? []).filter((p) => !isHiddenType(normalizePlot(p)));
//       return { id: d.id, name: x.name ?? 'Unnamed Map', isEnabled: x.isEnabled ?? true, plotCount: plots.length };
//     })
//     .sort((a, b) => a.name.localeCompare(b.name));
// }

// export const setMapEnabled = (mapId, isEnabled) => updateDoc(mapRef(mapId), { isEnabled });
// export const renameMap = (mapId, name) => updateDoc(mapRef(mapId), { name });
// export const saveCategoryRates = (mapId, categoryRates) => updateDoc(mapRef(mapId), { categoryRates });

// /**
//  * Apply plot changes atomically. The plots live in one array on the map doc, so
//  * a transaction avoids clobbering concurrent edits from another admin.
//  * `changes` = [{ srNo, plot }] where plot is the full UI plot to write.
//  * Stored objects are merged (not replaced) so unknown fields survive.
//  */
// export async function savePlots(mapId, changes) {
//   await runTransaction(db, async (tx) => {
//     const snap = await tx.get(mapRef(mapId));
//     if (!snap.exists()) throw new Error('Map not found');
//     const stored = [...(snap.data().plots ?? [])];
//     const bySr = new Map(stored.map((p, i) => [String(p.srNo ?? ''), i]));
//     for (const { srNo, plot } of changes) {
//       const i = bySr.get(String(srNo));
//       if (i === undefined) continue;
//       stored[i] = { ...stored[i], ...serializePlot(plot) };
//     }
//     tx.update(mapRef(mapId), { plots: stored });
//   });
// }

// // ── Plot lookup for the quotation form ───────────────────────────────────────
// let mapsCache = { at: 0, docs: null };
// const CACHE_MS = 5 * 60 * 1000;

// async function allMapDocs() {
//   if (mapsCache.docs && Date.now() - mapsCache.at < CACHE_MS) return mapsCache.docs;
//   const docs = await fetchMapDocs(); // only the maps in VITE_ALLOWED_MAP_IDS / VITE_DEFAULT_MAP_ID
//   mapsCache = { at: Date.now(), docs: docs.map((d) => ({ id: d.id, data: d.data() })) };
//   return mapsCache.docs;
// }

// /**
//  * Find plots by plot number (or sr. no.) across the configured maps. The same number can
//  * exist in several projects, so every match is returned.
//  */
// export async function findPlotsByNumber(rawQuery) {
//   const q = rawQuery.trim().toLowerCase();
//   if (!q) return [];
//   const maps = await allMapDocs();
//   const hits = [];

//   for (const m of maps) {
//     for (const p of m.data.plots ?? []) {
//       if (String(p.plotNo ?? '').toLowerCase() === q) {
//         const plot = normalizePlot(p);
//         if (!isHiddenType(plot)) hits.push({ mapId: m.id, mapName: m.data.name ?? m.id, plot });
//       }
//     }
//   }
//   if (hits.length) return hits;

//   // Legacy layout: plots stored as a `plots` sub-collection.
//   const subs = await Promise.all(
//     maps.map(async (m) => {
//       const snap = await getDocs(collection(db, COLLECTIONS.maps, m.id, 'plots'));
//       return snap.docs
//         .filter((d) => {
//           const x = d.data();
//           return String(x.plotNo ?? '').toLowerCase() === q || String(x.srNo ?? '').toLowerCase() === q;
//         })
//         .map((d) => ({ mapId: m.id, mapName: m.data.name ?? m.id, plot: normalizePlot(d.data()) }));
//     }),
//   );
//   return subs.flat();
// }


import {
  collection, doc, documentId, getDoc, getDocFromServer, getDocs, limit, onSnapshot, orderBy, query, runTransaction, updateDoc, where,
} from 'firebase/firestore';
import { db } from '@/config/firebase';
import { env } from '@/config/env';
import { COLLECTIONS } from '@/config/constants';
import { normalizePlot, serializePlot } from '@/models/plot';
import { asPlotNo, isHiddenType, plotNoKey } from '@/utils/plot';

const mapRef = (id) => doc(db, COLLECTIONS.maps, id);

function toMapData(id, d = {}, prevRaw = null, prevParsed = null) {
  const rates = {};
  for (const [k, v] of Object.entries(d.categoryRates ?? {})) rates[k] = Number(v) || 0;
  const rawPlots = d.plots ?? [];
  const prevRawPlots = prevRaw?.data?.plots;
  const prevParsedPlots = prevParsed?.plots;
  const plots = rawPlots.map((p, i) =>
    prevRawPlots && prevParsedPlots && prevRawPlots[i] === p ? prevParsedPlots[i] : normalizePlot(p),
  );
  return {
    id,
    name: d.name ?? 'Unnamed Map',
    isEnabled: d.isEnabled ?? true,
    categoryRates: rates,
    plots,
  };
}

// ── In-memory caches (shared across dashboard, map selector, gallery, quotations) ──
const rawMapCache = new Map(); // mapId -> { id, data }
const parsedMapCache = new Map(); // mapId -> normalized map
const pendingMapWrites = new Map(); // mapId -> count of in-flight updateDoc calls
const emptySubcollections = new Set(); // mapIds known to have no legacy plots subcollection
let mapsCache = { at: 0, docs: null };
const CACHE_MS = 5 * 60 * 1000;

function syncMapsCacheEntry(id, data) {
  if (!mapsCache.docs) return;
  const idx = mapsCache.docs.findIndex((m) => m.id === id);
  const entry = { id, data };
  if (idx >= 0) mapsCache.docs[idx] = entry;
  else mapsCache.docs.push(entry);
}

function cacheMapData(id, data) {
  const prevRaw = rawMapCache.get(id) ?? null;
  const prevParsed = parsedMapCache.get(id) ?? null;
  const parsed = toMapData(id, data, prevRaw, prevParsed);
  rawMapCache.set(id, { id, data });
  parsedMapCache.set(id, parsed);
  syncMapsCacheEntry(id, data);
  return parsed;
}

function patchCachedMap(id, patch) {
  const raw = rawMapCache.get(id);
  if (!raw) return;
  cacheMapData(id, { ...raw.data, ...patch });
}

export function getCachedMap(mapId) {
  return parsedMapCache.get(mapId) ?? null;
}

export const getConfiguredDefaultMapId = () => env.defaultMapId || '';

export async function fetchMap(mapId) {
  if (parsedMapCache.has(mapId)) return parsedMapCache.get(mapId);
  const snap = await getDoc(mapRef(mapId));
  return snap.exists() ? cacheMapData(snap.id, snap.data() ?? {}) : null;
}

export async function refreshMap(mapId) {
  const snap = await getDocFromServer(mapRef(mapId));
  if (!snap.exists()) {
    rawMapCache.delete(mapId);
    parsedMapCache.delete(mapId);
    return null;
  }
  return cacheMapData(snap.id, snap.data() ?? {});
}

/** Resolve the default map id without downloading the full document if configured. */
export async function resolveDefaultMapId() {
  if (env.defaultMapId) return env.defaultMapId;
  const snap = await getDocs(query(collection(db, COLLECTIONS.maps), orderBy('createdDate', 'desc'), limit(1)));
  if (snap.empty) return null;
  const d = snap.docs[0];
  cacheMapData(d.id, d.data() ?? {});
  return d.id;
}

/** The configured default map, or the most recently created one. */
export async function fetchDefaultMap() {
  if (env.defaultMapId) {
    const m = await fetchMap(env.defaultMapId);
    if (m) return m;
  }
  const snap = await getDocs(query(collection(db, COLLECTIONS.maps), orderBy('createdDate', 'desc'), limit(1)));
  return snap.empty ? null : cacheMapData(snap.docs[0].id, snap.docs[0].data() ?? {});
}

/** Subscribe to live updates for a map (fires immediately from cache when available). */
export function subscribeMap(mapId, onData, onError) {
  if (parsedMapCache.has(mapId)) onData(parsedMapCache.get(mapId));
  return onSnapshot(
    mapRef(mapId),
    (snap) => {
      // Optimistic edits already updated caches & React state synchronously; skip local echo.
      if (snap.metadata.hasPendingWrites && (pendingMapWrites.get(mapId) ?? 0) > 0) return;
      if (!snap.exists()) {
        rawMapCache.delete(mapId);
        parsedMapCache.delete(mapId);
        onData(null);
        return;
      }
      onData(cacheMapData(snap.id, snap.data() ?? {}));
    },
    onError,
  );
}

/** Map ids this app may use: VITE_DEFAULT_MAP_ID + VITE_ALLOWED_MAP_IDS. Empty = no restriction. */
const configuredMapIds = () => [...new Set([env.defaultMapId, ...env.allowedMapIds].filter(Boolean))];

/** Map documents, limited to the configured ids (or every map when none are configured). */
async function fetchMapDocs() {
  const ids = configuredMapIds();
  if (ids.length === 0) return (await getDocs(collection(db, COLLECTIONS.maps))).docs;
  // Firestore `in` accepts at most 30 values per query.
  const chunks = [];
  for (let i = 0; i < ids.length; i += 30) chunks.push(ids.slice(i, i + 30));
  const snaps = await Promise.all(
    chunks.map((c) => getDocs(query(collection(db, COLLECTIONS.maps), where(documentId(), 'in', c)))),
  );
  return snaps.flatMap((s) => s.docs);
}

async function allMapDocs() {
  if (mapsCache.docs && Date.now() - mapsCache.at < CACHE_MS) return mapsCache.docs;
  const docs = await fetchMapDocs(); // only the maps in VITE_ALLOWED_MAP_IDS / VITE_DEFAULT_MAP_ID
  const list = docs.map((d) => {
    const data = d.data() ?? {};
    rawMapCache.set(d.id, { id: d.id, data });
    return { id: d.id, data };
  });
  mapsCache = { at: Date.now(), docs: list };
  return mapsCache.docs;
}

/** Maps offered in the selector (reuses in-memory cache; no plot normalisation). */
export async function listMaps() {
  const docs = await allMapDocs();
  return docs
    .map((m) => {
      const x = m.data;
      const plots = (x.plots ?? []).filter((p) => !isHiddenType(p));
      return { id: m.id, name: x.name ?? 'Unnamed Map', isEnabled: x.isEnabled ?? true, plotCount: plots.length };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function writePatch(mapId, patch) {
  patchCachedMap(mapId, patch);
  const count = (pendingMapWrites.get(mapId) ?? 0) + 1;
  pendingMapWrites.set(mapId, count);
  try {
    await updateDoc(mapRef(mapId), patch);
  } catch (e) {
    if ((pendingMapWrites.get(mapId) ?? 1) <= 1) {
      await refreshMap(mapId).catch(() => {});
    }
    throw e;
  } finally {
    const next = (pendingMapWrites.get(mapId) ?? 1) - 1;
    if (next <= 0) pendingMapWrites.delete(mapId);
    else pendingMapWrites.set(mapId, next);
  }
}

export const setMapEnabled = (mapId, isEnabled) => writePatch(mapId, { isEnabled });
export const renameMap = (mapId, name) => writePatch(mapId, { name });
export const saveCategoryRates = (mapId, categoryRates) => writePatch(mapId, { categoryRates });

function applyPlotChanges(rawPlots, changes) {
  const stored = [...(rawPlots ?? [])];
  const bySr = new Map(stored.map((p, i) => [String(p.srNo ?? ''), i]));
  for (const { srNo, plot } of changes) {
    const i = bySr.get(String(srNo));
    if (i === undefined) continue;
    stored[i] = { ...stored[i], ...serializePlot(plot) };
  }
  return stored;
}

/**
 * Apply plot changes without a redundant full-document `tx.get` round-trip when
 * the map is already cached/subscribed locally. Unknown fields (corners/center)
 * survive via merging against the cached raw objects.
 */
export async function savePlots(mapId, changes) {
  const cached = rawMapCache.get(mapId);
  if (cached) {
    const stored = applyPlotChanges(cached.data.plots, changes);
    await writePatch(mapId, { plots: stored });
    return;
  }

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(mapRef(mapId));
    if (!snap.exists()) throw new Error('Map not found');
    const data = snap.data() ?? {};
    const stored = applyPlotChanges(data.plots, changes);
    tx.update(mapRef(mapId), { plots: stored });
    cacheMapData(mapId, { ...data, plots: stored });
  });
}

/** Update category rates and affected plots in a single Firestore write. */
export async function saveCategoryRatesAndPlots(mapId, categoryRates, changes) {
  if (!changes.length) return saveCategoryRates(mapId, categoryRates);
  const cached = rawMapCache.get(mapId);
  if (cached) {
    const stored = applyPlotChanges(cached.data.plots, changes);
    await writePatch(mapId, { categoryRates, plots: stored });
    return;
  }

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(mapRef(mapId));
    if (!snap.exists()) throw new Error('Map not found');
    const data = snap.data() ?? {};
    const stored = applyPlotChanges(data.plots, changes);
    tx.update(mapRef(mapId), { categoryRates, plots: stored });
    cacheMapData(mapId, { ...data, categoryRates, plots: stored });
  });
}

// ── Plot lookup for the quotation form ───────────────────────────────────────
/**
 * Find plots by plot number (or sr. no.) across the configured maps. The same number can
 * exist in several projects, so every match is returned. Besides the hits it reports which
 * maps were searched, so "not found" can say what was actually looked at.
 */
export async function searchPlots(rawQuery) {
  const key = plotNoKey(rawQuery);
  const maps = await allMapDocs();
  const searched = maps.map((m) => ({ id: m.id, name: m.data.name ?? m.id, plotCount: (m.data.plots ?? []).length }));
  const missingIds = configuredMapIds().filter((id) => !maps.some((m) => m.id === id));
  if (!key) return { hits: [], searched, missingIds };

  const hit = (m, raw) => ({ mapId: m.id, mapName: m.data.name ?? m.id, plot: { ...normalizePlot(raw), plotNo: asPlotNo(raw.plotNo) } });
  const hits = [];
  for (const m of maps) {
    for (const p of m.data.plots ?? []) {
      if (plotNoKey(p.plotNo) === key && !isHiddenType(p)) hits.push(hit(m, p));
    }
  }
  if (hits.length) return { hits, searched, missingIds };

  // Legacy layout: plots stored as a `plots` sub-collection (skip maps known to have none).
  const candidates = maps.filter((m) => !(m.data.plots?.length) && !emptySubcollections.has(m.id));
  if (!candidates.length) return { hits: [], searched, missingIds };

  const subs = await Promise.all(
    candidates.map(async (m) => {
      const snap = await getDocs(collection(db, COLLECTIONS.maps, m.id, 'plots'));
      if (snap.empty) emptySubcollections.add(m.id);
      return snap.docs
        .map((d) => d.data())
        .filter((x) => plotNoKey(x.plotNo) === key || plotNoKey(x.srNo) === key)
        .filter((x) => !isHiddenType(x))
        .map((x) => hit(m, x));
    }),
  );
  return { hits: subs.flat(), searched, missingIds };
}

export const findPlotsByNumber = async (rawQuery) => (await searchPlots(rawQuery)).hits;