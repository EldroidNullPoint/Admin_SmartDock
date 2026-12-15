import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "../firebase";
import { isUiPreview, PREVIEW_COLLECTIONS } from "../preview/mockData";

/**
 * Live Firestore listener on a whole collection (the data set is small: one
 * document per SmartDock box, one per borrower). Sorting is done client-side,
 * exactly like the Android app, so no composite indexes are required.
 *
 * options.orderByField / options.limitTo attach a single-field order+limit
 * (used for the unbounded transactions log only).
 */
export function useCollection(name, { sort, filter, orderByField, limitTo, mapDoc } = {}) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(!isUiPreview);
  const [error, setError] = useState(null);
  const [fromCache, setFromCache] = useState(!isUiPreview);
  const [lastSyncedAt, setLastSyncedAt] = useState(() => {
    const stored = Number(localStorage.getItem(`smartdock:last-sync:${name}`));
    return Number.isFinite(stored) && stored > 0 ? stored : null;
  });

  useEffect(() => {
    if (isUiPreview) {
      let rows = (PREVIEW_COLLECTIONS[name] || []).map((d) =>
        mapDoc ? mapDoc({ ...d }) : { ...d },
      );
      if (sort) rows = rows.sort(sort);
      if (limitTo) rows = rows.slice(0, limitTo);
      setDocs(rows);
      setLoading(false);
      setError(null);
      setFromCache(false);
      setLastSyncedAt(Date.now());
      return undefined;
    }

    setLoading(true);
    setError(null);
    let ref = collection(db, name);
    if (filter) ref = query(ref, filter);
    if (orderByField) {
      ref = query(ref, orderBy(orderByField, "desc"), ...(limitTo ? [limit(limitTo)] : []));
    }
    const unsubscribe = onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        setFromCache(snap.metadata.fromCache);
        if (!snap.metadata.fromCache) {
          const syncedAt = Date.now();
          localStorage.setItem(`smartdock:last-sync:${name}`, String(syncedAt));
          setLastSyncedAt(syncedAt);
        }
        let rows = snap.docs.map((d) => {
          const data = { id: d.id, ...d.data() };
          return mapDoc ? mapDoc(data) : data;
        });
        if (sort) rows = rows.sort(sort);
        setDocs(rows);
        setLoading(false);
      },
      (err) => {
        console.error(`listener on ${name} failed`, err);
        setError(err);
        setLoading(false);
      },
    );
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, filter, orderByField, limitTo]);

  return { docs, loading, error, fromCache, lastSyncedAt };
}
