import { useEffect, useState } from "react";
import { Bytes, doc, getDocFromServer } from "firebase/firestore";
import { db } from "../firebase";
import { isUiPreview } from "../preview/mockData";

const cache = new Map();
const pending = new Map();

function loadEvidence(eventId) {
  if (cache.has(eventId)) return Promise.resolve(cache.get(eventId));
  if (pending.has(eventId)) return pending.get(eventId);
  const request = getDocFromServer(
    doc(db, "cameraEvents", eventId, "evidence", "snapshot"),
  )
    .then((snapshot) => {
      const jpeg = snapshot.data()?.jpeg;
      if (!(jpeg instanceof Bytes)) throw new Error("This photo is unavailable.");
      const src = `data:image/jpeg;base64,${jpeg.toBase64()}`;
      cache.set(eventId, { src, error: null });
      return { src, error: null };
    })
    .finally(() => pending.delete(eventId));
  pending.set(eventId, request);
  return request;
}

/** Loads cached camera evidence for one event; one Firestore read per session. */
export function useEvidenceImage(eventId) {
  const [state, setState] = useState(() => {
    const stored = eventId ? cache.get(eventId) : null;
    return stored || { src: null, error: null, loading: Boolean(eventId) };
  });

  useEffect(() => {
    if (!eventId || isUiPreview) {
      setState({ src: null, error: null, loading: false });
      return undefined;
    }
    const stored = cache.get(eventId);
    if (stored) {
      setState({ ...stored, loading: false });
      return undefined;
    }
    let active = true;
    setState({ src: null, error: null, loading: true });
    loadEvidence(eventId)
      .then((result) => {
        if (active) setState({ ...result, loading: false });
      })
      .catch((error) => {
        if (active) setState({ src: null, error, loading: false });
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  return state;
}
