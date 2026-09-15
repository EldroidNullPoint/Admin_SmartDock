import { EquipmentThumb, StatusPill } from "../ui";
import { dueLabel, formatDateTime, isOverdue } from "../../utils/loan";

export default function BoxCard({ equipment, now, onClick }) {
  const borrowed = equipment.status === "borrowed";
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
          <span>In its box — ready to borrow</span>
        )}
      </div>
    </div>
  );
}
