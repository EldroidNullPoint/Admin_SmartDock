import { EquipmentThumb, StatusPill } from "../ui";
import { formatDateTime } from "../../utils/loan";
import { useLoanHelpers } from "../../hooks/policyContext";
import { EQUIPMENT_STATUS } from "../../config/operations";

const IDLE_COPY = {
  [EQUIPMENT_STATUS.AVAILABLE]: "In its box — ready to borrow",
  [EQUIPMENT_STATUS.MAINTENANCE]: "In maintenance — not borrowable",
  [EQUIPMENT_STATUS.MISSING]: "Reported missing — check the tower",
  [EQUIPMENT_STATUS.INACTIVE]: "Inactive — not in service",
};

export default function BoxCard({ equipment, now, onClick }) {
  const { isOverdue, dueLabel } = useLoanHelpers();
  const borrowed = equipment.status === EQUIPMENT_STATUS.BORROWED;
  const overdue = isOverdue(equipment, now);
  return (
    <div className={`box-card${overdue ? " is-overdue" : ""}`} onClick={() => onClick?.(equipment)}>
      <div className="top">
        <EquipmentThumb equipment={equipment} />
        <StatusPill equipment={equipment} now={now} />
      </div>
      <div>
        <div className="box-no">Box {equipment.boxNumber}</div>
        <div className="name">{equipment.name || "Unnamed item"}</div>
        <div className="cat">{equipment.category || "Uncategorised"}</div>
      </div>
      <div className="holder">
        {borrowed ? (
          <>
            <span>
              With <strong>{equipment.borrowedByName || "Unknown borrower"}</strong>
            </span>
            <span className={overdue ? "danger-text bold" : ""}>{dueLabel(equipment.dueAt, now)}</span>
            <span>Borrowed {formatDateTime(equipment.borrowedAt)}</span>
          </>
        ) : (
          <span>{equipment.occupied === false ? "Box is empty — item is out" : (IDLE_COPY[equipment.status] || "Status unknown")}</span>
        )}
      </div>
    </div>
  );
}
