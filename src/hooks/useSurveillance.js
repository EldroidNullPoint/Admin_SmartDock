import { useMemo } from "react";
import { where } from "firebase/firestore";
import { useCollection } from "./useCollection";

export function useSurveillanceSegments(date) {
  const filter = useMemo(() => where("date", "==", date), [date]);
  return useCollection("surveillanceSegments", {
    filter,
    mapDoc: (d) => ({
      ...d,
      segmentId: d.segmentId || d.id,
      cameraId: d.cameraId || "",
      date: d.date || "",
      hourStart: Number(d.hourStart) || 0,
      hourEnd: Number(d.hourEnd) || 0,
      status: d.status || "MISSING",
      durationSeconds: Number(d.durationSeconds) || 0,
      fileSizeBytes: Number(d.fileSizeBytes) || 0,
      playbackUrl: d.playbackUrl || "",
      localUrl: d.localUrl || "",
      incidentCount: Number(d.incidentCount) || 0,
      invalidAttemptCount: Number(d.invalidAttemptCount) || 0,
      unauthorizedAttemptCount: Number(d.unauthorizedAttemptCount) || 0,
      physicalMovementCount: Number(d.physicalMovementCount) || 0,
      systemAlertCount: Number(d.systemAlertCount) || 0,
    }),
    sort: (a, b) => a.hourStart - b.hourStart,
  });
}
