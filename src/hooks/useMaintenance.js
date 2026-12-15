import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { MAINTENANCE_DEFAULT_MESSAGE } from "../config/maintenance";
import { isUiPreview, PREVIEW_MAINTENANCE } from "../preview/mockData";

/** Live global maintenance state used to block borrower apps. */
export function useMaintenance() {
  const [state, setState] = useState(() =>
    isUiPreview
      ? PREVIEW_MAINTENANCE
      : {
          enabled: false,
          message: MAINTENANCE_DEFAULT_MESSAGE,
          loading: true,
        },
  );

  useEffect(() => {
    if (isUiPreview) return undefined;
    return onSnapshot(
      doc(db, "maintenance", "status"),
      (snapshot) => {
        const data = snapshot.exists() ? snapshot.data() : {};
        setState({
          enabled: data.enabled === true,
          message: data.message || MAINTENANCE_DEFAULT_MESSAGE,
          updatedAt: Number(data.updatedAt) || 0,
          loading: false,
        });
      },
      (error) => {
        console.error("maintenance listener failed", error);
        setState((current) => ({ ...current, loading: false }));
      },
    );
  }, []);

  return state;
}
