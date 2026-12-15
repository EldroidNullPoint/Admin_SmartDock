import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { MAINTENANCE_DEFAULT_MESSAGE } from "../config/maintenance";
import { isUiPreview, PREVIEW_MAINTENANCE } from "../preview/mockData";

const INITIAL = {
  manualEnabled: false,
  enabled: false,
  scheduleActive: false,
  scheduledStartAt: 0,
  scheduledEndAt: 0,
  announcement: "",
  scheduleId: "",
  message: MAINTENANCE_DEFAULT_MESSAGE,
  updatedAt: 0,
  loading: true,
};

/** Live global maintenance state used to block borrower apps. */
export function useMaintenance() {
  const [raw, setRaw] = useState(() =>
    isUiPreview
      ? { ...INITIAL, ...PREVIEW_MAINTENANCE, loading: false, manualEnabled: PREVIEW_MAINTENANCE.enabled }
      : INITIAL,
  );
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (isUiPreview) return undefined;
    return onSnapshot(
      doc(db, "maintenance", "status"),
      (snapshot) => {
        const data = snapshot.exists() ? snapshot.data() : {};
        // Anchor schedule comparisons to the server clock when available so a
        // skewed admin browser clock cannot start/end maintenance at the wrong time.
        let offset = 0;
        const serverTs = data.serverUpdatedAt;
        if (serverTs && typeof serverTs.toMillis === "function") {
          offset = serverTs.toMillis() - Date.now();
        }
        setRaw({
          manualEnabled: data.enabled === true,
          scheduledStartAt: Number(data.scheduledStartAt) || 0,
          scheduledEndAt: Number(data.scheduledEndAt) || 0,
          announcement: data.announcement || "",
          scheduleId: data.scheduleId || "",
          message: data.message || MAINTENANCE_DEFAULT_MESSAGE,
          updatedAt: Number(data.updatedAt) || 0,
          clockOffset: offset,
          loading: false,
        });
        setNow(Date.now() + offset);
      },
      (error) => {
        console.error("maintenance listener failed", error);
        setRaw((current) => ({ ...current, loading: false }));
      },
    );
  }, []);

  useEffect(() => {
    if (!raw.scheduledStartAt) return undefined;
    const timer = setInterval(() => {
      setNow(Date.now() + (raw.clockOffset || 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [raw.scheduledStartAt, raw.clockOffset]);

  const current = now || Date.now();
  const hasSchedule =
    raw.scheduledStartAt > 0 &&
    (raw.scheduledEndAt === 0 || raw.scheduledEndAt > current);
  const scheduleActive =
    raw.scheduledStartAt > 0 &&
    current >= raw.scheduledStartAt &&
    (raw.scheduledEndAt === 0 || current < raw.scheduledEndAt);

  return {
    ...raw,
    hasSchedule,
    scheduleActive,
    enabled: raw.manualEnabled || scheduleActive,
  };
}
