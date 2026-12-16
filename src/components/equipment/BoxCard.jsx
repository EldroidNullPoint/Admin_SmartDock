import { EquipmentThumb, StatusPill } from "../ui";
import { formatDateTime } from "../../utils/loan";
import { useLoanHelpers } from "../../hooks/policyContext";
import { EQUIPMENT_STATUS } from "../../config/operations";

const IDLE_STATE_LABEL = {
  [EQUIPMENT_STATUS.AVAILABLE]: "LOCKED · IN BAY",
  [EQUIPMENT_STATUS.MAINTENANCE]: "LOCKED · MAINTENANCE",
  [EQUIPMENT_STATUS.MISSING]: "ALERT · MISSING",
  [EQUIPMENT_STATUS.INACTIVE]: "OFFLINE · INACTIVE",
};

export default function BoxCard({ equipment, now, onClick }) {
  const { isOverdue, dueLabel } = useLoanHelpers();
  const borrowed = equipment.status === EQUIPMENT_STATUS.BORROWED;
  const overdue = isOverdue(equipment, now);
  const isAlert = overdue || equipment.status === EQUIPMENT_STATUS.MISSING;
  const ledTone = isAlert
    ? "red"
    : equipment.status === EQUIPMENT_STATUS.AVAILABLE
      ? "green"
      : equipment.status === EQUIPMENT_STATUS.MAINTENANCE
        ? "amber"
        : "neutral";
  const bayCode = `BOX ${String(equipment.boxNumber || 0).padStart(2, "0")}`;

  return (
    <div className={`box-card${isAlert ? " is-overdue" : ""}`} onClick={() => onClick?.(equipment)}>
      <div className="box-card-head">
        <span className="box-bay-code mono">{bayCode}</span>
        <div className="box-meta-top">
          <span className={`box-led box-led--${ledTone}`} aria-hidden="true" />
          <StatusPill equipment={equipment} now={now} />
        </div>
      </div>

      <div className="box-card-body">
        <EquipmentThumb equipment={equipment} />
        <div className="box-card-info">
          <div className="name">{equipment.name || "Unnamed item"}</div>
          {borrowed ? (
            <>
              <div className="box-borrower">
                Borrower: <strong>{equipment.borrowedByName || "Unknown borrower"}</strong>
              </div>
              <div className={`box-due-badge mono${overdue ? " is-overdue" : ""}`}>
                {dueLabel(equipment.dueAt, now)}
              </div>
              <div className="box-micro mono">
                {overdue ? "UNLOCKED · OVERDUE" : "UNLOCKED · OUT"} · Borrowed {formatDateTime(equipment.borrowedAt)}
              </div>
            </>
          ) : (
            <>
              <div className="box-micro mono">
                {IDLE_STATE_LABEL[equipment.status] || "STATUS UNKNOWN"}
              </div>
              <div className="box-chips">
                {equipment.category && <span className="box-chip">{equipment.category}</span>}
                {equipment.itemId && <span className="box-chip mono">Tag: #{equipment.itemId}</span>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
