import { useMemo } from "react";
import {
  useCameraEvents,
  useIncidentReviews,
  useTransactions,
} from "./useData";
import { TXN_ALERT } from "../utils/loan";
import {
  CAMERA_EVENT_LABELS,
  INCIDENT_KIND,
  deriveIncidentCode,
  incidentKey,
  incidentOccurredAt,
} from "../utils/incidents";

/**
 * Merges append-only alert transactions with camera-service events and the
 * administrator review records. Source documents are never rewritten.
 *
 * When the tower prints an event id and the camera service records the same
 * `transactionEventId`, the two records are shown as one incident with photo
 * evidence instead of two unrelated entries.
 */
export function useIncidents(transactionLimit = 500) {
  const transactionsState = useTransactions(transactionLimit);
  const cameraState = useCameraEvents();
  const reviewsState = useIncidentReviews();

  const reviewByKey = useMemo(
    () => new Map(reviewsState.docs.map((review) => [review.id, review])),
    [reviewsState.docs],
  );

  const incidents = useMemo(() => {
    const cameraByTransaction = new Map(
      cameraState.docs
        .filter((event) => event.transactionEventId)
        .map((event) => [event.transactionEventId, event]),
    );
    const linkedCameraIds = new Set(
      cameraState.docs
        .filter((event) => event.transactionEventId)
        .map((event) => event.id),
    );

    const alerts = transactionsState.docs
      .filter((txn) => txn.type === TXN_ALERT)
      .map((txn) => {
        const key = incidentKey(INCIDENT_KIND.TRANSACTION, txn.id);
        const linkedCamera = txn.eventId ? cameraByTransaction.get(txn.eventId) : null;
        const review = reviewByKey.get(key);
        const linkedReview = linkedCamera
          ? reviewByKey.get(incidentKey(INCIDENT_KIND.CAMERA, linkedCamera.id))
          : null;
        const waitingForCamera = !linkedCamera && Date.now() - txn.timestamp < 90 * 1000;
        return {
          key,
          sourceId: txn.id,
          cameraEventId: linkedCamera?.id || "",
          kind: INCIDENT_KIND.TRANSACTION,
          archived: review?.archived === true || linkedReview?.archived === true,
          correlationId: txn.eventId || linkedCamera?.transactionEventId || txn.id,
          title: txn.equipmentName || txn.equipmentId || "Unknown equipment",
          eventType: "UNAUTHORIZED_CHANGE",
          eventLabel: "Unauthorized removal",
          code: deriveIncidentCode({
            kind: INCIDENT_KIND.TRANSACTION,
            eventType: "UNAUTHORIZED_CHANGE",
            note: txn.note,
            eventLabel: "Unauthorized removal",
            expectedBoxNumber: txn.expectedBoxNumber,
            actualBoxNumber: txn.actualBoxNumber || txn.boxNumber,
            itemId: txn.itemId,
            expectedItemId: txn.expectedItemId,
          }),
          note: txn.note,
          boxNumber: txn.boxNumber,
          equipmentId: txn.equipmentId,
          equipmentName: txn.equipmentName,
          itemId: txn.itemId || "",
          itemTagUid: txn.itemTagUid || "",
          transactionId: txn.id,
          uid: txn.uid,
          userName: txn.userName || linkedCamera?.userName || "",
          deviceId: txn.deviceId,
          occurredAt: txn.timestamp,
          photoAvailable:
            Boolean(linkedCamera?.photoAvailable) ||
            txn.imageStatus === "UPLOADED" ||
            Boolean(txn.imagePath),
          captureStatus: linkedCamera?.captureStatus || (waitingForCamera ? "PENDING" : txn.imageStatus || ""),
          captureReason: linkedCamera?.captureReason || (waitingForCamera ? "Waiting for camera evidence from the monitor." : ""),
          rfidUidMasked: txn.rfidUidMasked || "",
          expectedBoxNumber: txn.expectedBoxNumber || 0,
          actualBoxNumber: txn.actualBoxNumber || txn.boxNumber || 0,
          review,
        };
      });

    const camera = cameraState.docs
      .filter((event) => !linkedCameraIds.has(event.id))
      .map((event) => {
        const key = incidentKey(INCIDENT_KIND.CAMERA, event.id);
        const review = reviewByKey.get(key);
        return {
          key,
          sourceId: event.id,
          cameraEventId: event.id,
          kind: INCIDENT_KIND.CAMERA,
          archived: review?.archived === true,
          correlationId: event.transactionEventId || event.id,
          title: event.boxNumber ? `Box ${event.boxNumber}` : "SmartDock tower",
          eventType: event.eventType,
          eventLabel: CAMERA_EVENT_LABELS[event.eventType] || event.eventType || "Camera event",
          code: event.incidentCode || deriveIncidentCode({
            kind: INCIDENT_KIND.CAMERA,
            eventType: event.eventType,
            note: [event.action, event.reason].filter(Boolean).join(" · "),
            expectedBoxNumber: event.expectedBoxNumber,
            actualBoxNumber: event.boxNumber,
          }),
          note: [event.action, event.reason].filter(Boolean).join(" · "),
          boxNumber: event.boxNumber,
          equipmentId: "",
          equipmentName: "",
          itemId: event.itemId || "",
          transactionId: event.transactionEventId || "",
          uid: event.uid || "",
          userName: event.userName,
          deviceId: event.deviceId || "",
          occurredAt: incidentOccurredAt(event),
          photoAvailable: event.photoAvailable,
          captureStatus: event.captureStatus || "",
          captureReason: event.captureReason || "",
          rfidUidMasked: event.rfidUidMasked || "",
          expectedBoxNumber: event.expectedBoxNumber || 0,
          actualBoxNumber: event.boxNumber || 0,
          review,
        };
      });

    return [...alerts, ...camera].sort((a, b) => b.occurredAt - a.occurredAt);
  }, [transactionsState.docs, cameraState.docs, reviewByKey]);

  return {
    incidents,
    loading:
      transactionsState.loading || cameraState.loading || reviewsState.loading,
    error: transactionsState.error || cameraState.error || reviewsState.error,
    reviews: reviewsState.docs,
    hasMoreTransactions: transactionsState.docs.length >= transactionLimit,
  };
}
