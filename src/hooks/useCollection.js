import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "../firebase";

/**
 * Live Firestore listener on a whole collection (the data set is small: one
 * document per SmartDock box, one per borrower). Sorting is done client-side,
 * exactly like the Android app, so no composite indexes are required.
 *
 * options.orderByField / options.limitTo attach a single-field order+limit
 * (used for the unbounded transactions log only).
 */
export function useCollection(name, { sort, orderByField, limitTo, mapDoc } = {}) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    let ref = collection(db, name);
    if (orderByField) {
      ref = query(ref, orderBy(orderByField, "desc"), ...(limitTo ? [limit(limitTo)] : []));
    }
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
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
  }, [name, orderByField, limitTo]);

  return { docs, loading, error };
}
