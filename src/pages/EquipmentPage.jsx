import { useMemo, useState } from "react";
import { useEquipment } from "../hooks/useData";
import { usePagination } from "../hooks/usePagination";
import { useLoanHelpers } from "../hooks/policyContext";
import { useToast } from "../context/ToastContext";
import { addBox, deleteBox, editBox, forceReturn } from "../services/equipmentService";
import { friendlyError } from "../services/errors";
import { formatDateTime } from "../utils/loan";
import { EQUIPMENT_STATUS, EQUIPMENT_STATUS_FILTERS, MAX_BOXES } from "../config/operations";
import EquipmentFormModal from "../components/equipment/EquipmentFormModal";
import ManualReturnModal from "../components/equipment/ManualReturnModal";
import { ConfirmDialog, EmptyState, EquipmentThumb, ErrorCard, PageLoading, Pagination, StatusPill } from "../components/ui";
import { IconBox, IconEdit, IconPlus, IconSearch, IconTrash, IconUndo } from "../components/ui/Icons";

export default function EquipmentPage() {
  const toast = useToast();
  const { docs: equipment, loading, error, now } = useEquipment();
  const { isOverdue, dueState } = useLoanHelpers();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [modal, setModal] = useState(null); // {kind:'add'} | {kind:'edit', item} | {kind:'delete', item} | {kind:'return', item}
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment.filter((e) => {
      if (q && !`${e.name} ${e.category} ${e.borrowedByName} box ${e.boxNumber} ${e.id}`.toLowerCase().includes(q)) return false;
      switch (status) {
        case EQUIPMENT_STATUS.AVAILABLE:
          return e.status === EQUIPMENT_STATUS.AVAILABLE && e.occupied !== false;
        case EQUIPMENT_STATUS.BORROWED:
          return e.status === EQUIPMENT_STATUS.BORROWED;
        case "due_soon":
          return e.status === EQUIPMENT_STATUS.BORROWED && dueState(e.dueAt, now) === "DUE_SOON";
        case "overdue":
          return isOverdue(e, now);
        case EQUIPMENT_STATUS.RESERVE:
        case EQUIPMENT_STATUS.MAINTENANCE:
        case EQUIPMENT_STATUS.MISSING:
        case EQUIPMENT_STATUS.INACTIVE:
          return e.status === status;
        default:
          return true;
      }
    });
  }, [equipment, search, status, now, isOverdue, dueState]);
  const { page, setPage, pageSize, setPageSize, totalItems, pageItems } = usePagination(rows, 10);

  const run = async (fn, successMessage) => {
    setBusy(true);
    try {
      await fn();
      toast.success(successMessage);
      setModal(null);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="eq-console">
        <div className="eq-console-bar">
          <div className="input-wrap search">
            <input className="input" placeholder="Search name, category, borrower…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <span className="eye" style={{ pointerEvents: "none" }}>
              <IconSearch />
            </span>
          </div>
          <select className="select" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
            {EQUIPMENT_STATUS_FILTERS.map(({ value, label }) => (
              <option key={value} value={value}>
                {value === "all" ? "All statuses" : label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ marginLeft: "auto" }}
            onClick={() => setModal({ kind: "add" })}
          >
            <IconPlus size={16} />
            Add item
          </button>
        </div>

        {rows.length === 0 ? (
          <div style={{ padding: 24 }}>
            <EmptyState
              icon={<IconBox size={24} />}
              title={equipment.length === 0 ? "No equipment registered" : "No boxes match these filters"}
              hint={equipment.length === 0 ? "Add the first box to start monitoring the tower." : "Try clearing the search or status filter."}
            />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table table-cards">
              <thead>
                <tr>
                  <th>Box</th>
                  <th>Item</th>
                  <th>Status</th>
                  <th>Borrower</th>
                  <th>Borrowed</th>
                  <th>Due</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((e) => {
                  const borrowed = e.status === EQUIPMENT_STATUS.BORROWED;
                  const overdue = isOverdue(e, now);
                  const isAlert = overdue || e.status === EQUIPMENT_STATUS.MISSING;
                  const ledTone = isAlert
                    ? "red"
                    : e.status === EQUIPMENT_STATUS.AVAILABLE
                      ? "green"
                      : e.status === EQUIPMENT_STATUS.MAINTENANCE
                        ? "amber"
                        : "neutral";
                  return (
                    <tr key={e.id} className={isAlert ? "eq-row-overdue" : undefined}>
                      <td>
                        <div className="eq-bay-cell">
                          <span className={`box-led box-led--${ledTone}`} aria-hidden="true" />
                          <span className="box-bay-code mono">
                            {e.boxNumber >= 1 && e.boxNumber <= MAX_BOXES
                              ? `BOX ${String(e.boxNumber).padStart(2, "0")}`
                              : "RESERVE"}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="cell-main">
                          <EquipmentThumb equipment={e} size="thumb-sm" />
                          <div>
                            <div className="title">{e.name}</div>
                            <div className="meta mono">
                              {e.category} · {e.id}
                              {e.itemId ? ` · ${e.itemId}` : ""}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Status">
                        <StatusPill equipment={e} now={now} />
                      </td>
                      <td data-label="Borrower">{borrowed ? e.borrowedByName || <span className="muted">Unknown</span> : <span className="muted">—</span>}</td>
                      <td data-label="Borrowed" className="muted">{borrowed ? formatDateTime(e.borrowedAt) : "—"}</td>
                      <td data-label="Due">
                        {borrowed ? (
                          <span className={overdue ? "danger-text bold" : "muted"}>{formatDateTime(e.dueAt)}</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td data-label="Actions">
                        <div className="actions">
                          {borrowed && (
                            <button className="btn btn-amber btn-sm" onClick={() => setModal({ kind: "return", item: e })} title="Mark as returned">
                              <IconUndo size={16} />
                              Force return
                            </button>
                          )}
                          <button className="btn btn-outline btn-sm btn-icon" onClick={() => setModal({ kind: "edit", item: e })} title="Edit" aria-label="Edit">
                            <IconEdit size={16} />
                          </button>
                          <button className="btn btn-danger btn-sm btn-icon" onClick={() => setModal({ kind: "delete", item: e })} title={borrowed ? "Return the item before deleting" : "Delete"} aria-label="Delete" disabled={borrowed}>
                            <IconTrash size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pagination page={page} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
          </div>
        )}
      </div>

      {modal?.kind === "add" && (
        <EquipmentFormModal
          existing={equipment}
          busy={busy}
          onClose={() => setModal(null)}
          onSubmit={(data) =>
            run(
              () => addBox(data),
              data.boxNumber ? `Added ${data.name} as Box ${data.boxNumber}.` : `Added ${data.name} as a reserve item.`,
            )
          }
        />
      )}
      {modal?.kind === "edit" && (
        <EquipmentFormModal initial={modal.item} existing={equipment} busy={busy} onClose={() => setModal(null)} onSubmit={(data) => run(() => editBox(modal.item.id, data), `Updated ${data.name}.`)} />
      )}
      {modal?.kind === "delete" && (
        <ConfirmDialog
          title={`Delete ${modal.item.name}?`}
          meta={`BOX ${String(modal.item.boxNumber || 0).padStart(2, "0")} · ${modal.item.id} · History kept`}
          message="Removes this bay from the tower. This cannot be undone."
          confirmLabel="Delete box"
          danger
          busy={busy}
          onClose={() => setModal(null)}
          onConfirm={() => run(() => deleteBox(modal.item), `Deleted ${modal.item.name}.`)}
        />
      )}
      {modal?.kind === "return" && (
        <ManualReturnModal
          item={modal.item}
          busy={busy}
          onClose={() => setModal(null)}
          onConfirm={(reason) => run(() => forceReturn(modal.item.id, reason), `${modal.item.name} is available again.`)}
        />
      )}
    </>
  );
}
