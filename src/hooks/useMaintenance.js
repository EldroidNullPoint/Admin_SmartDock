import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { MAINTENANCE_DEFAULT_MESSAGE } from "../config/maintenance";

/** Live global maintenance state used to block borrower apps. */
export function useMaintenance() {
  const [state, setState] = useState({
    enabled: false,
    message: MAINTENANCE_DEFAULT_MESSAGE,
    loading: true,
  });

  useEffect(
    () =>
      onSnapshot(
        doc(db, "maintenance", "status"),
        (snapshot) => {
          const data = snapshot.exists() ? snapshot.data() : {};
          setState({
            enabled: data.enabled === true,
            message: data.message || MAINTENANCE_DEFAULT_MESSAGE,
            loading: false,
          });
        },
        (error) => {
          console.error("maintenance listener failed", error);
          setState((current) => ({ ...current, loading: false }));
        },
      ),
    [],
  );

  return state;
}
