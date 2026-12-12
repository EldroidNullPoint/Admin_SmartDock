import { collection, doc, runTransaction } from "firebase/firestore";
import { auth, db } from "../firebase";
import { MAINTENANCE_DEFAULT_MESSAGE } from "../config/maintenance";

/** Enables/disables maintenance mode and writes an audit entry. */
export async function setMaintenanceMode(enabled, message = MAINTENANCE_DEFAULT_MESSAGE) {
  const now = Date.now();
  const actor = {
    uid: auth.currentUser?.uid || "",
    email: auth.currentUser?.email || "",
  };
  const maintenanceRef = doc(db, "maintenance", "status");
  await runTransaction(db, async (tx) => {
    const existing = await tx.get(maintenanceRef);
    const previous = existing.exists() ? existing.data() : {};
    tx.set(maintenanceRef, {
      enabled: Boolean(enabled),
      message: (message || MAINTENANCE_DEFAULT_MESSAGE).trim(),
      updatedAt: now,
      updatedBy: actor.uid,
      updatedByEmail: actor.email,
    });
    tx.set(doc(collection(db, "adminActions")), {
      action: "maintenance_toggled",
      actorUid: actor.uid,
      actorEmail: actor.email,
      targetType: "maintenance",
      targetId: "status",
      reason: enabled ? "Maintenance mode enabled." : "Maintenance mode disabled.",
      previousState: { enabled: previous.enabled === true },
      resultingState: { enabled: Boolean(enabled) },
      timestamp: now,
    });
  });
}
