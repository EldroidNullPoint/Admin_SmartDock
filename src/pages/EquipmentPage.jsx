import { useMemo, useState } from "react";
import { useEquipment } from "../hooks/useData";
import { useToast } from "../context/ToastContext";
import { addBox, deleteBox, editBox, forceReturn, seedEquipment } from "../services/equipmentService";
import { friendlyError } from "../services/errors";
import { dueLabel, dueState, formatDateTime, isOverdue } from "../utils/loan";
import { CATEGORIES } from "../utils/validators";
import EquipmentFormModal from "../components/equipment/EquipmentFormModal";
import { ConfirmDialog, EmptyState, EquipmentThumb, ErrorCard, PageLoading, Spinner, StatusPill } from "../components/ui";
import { IconBox, IconEdit, IconPlus, IconSearch, IconTrash, IconUndo } from "../components/ui/Icons";

const STATUS_FILTERS = [
  ["all", "All"],
  ["available", "Available"],
  ["borrowed", "Borrowed"],
  ["due_soon", "Due soon"],
  ["overdue", "Overdue"],
];

export default function EquipmentPage() {
  const toast = useToast();
  const { docs: equipment, loading, error, now } = useEquipment();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [modal, setModal] = useState(null); // {kind:'add'} | {kind:'edit', item} | {kind:'delete', item} | {kind:'return', item}
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipment.filter((e) => {
      if (q && !`${e.name} ${e.category} ${e.borrowedByName} box ${e.boxNumber} ${e.id}`.toLowerCase().includes(q)) return false;
      if (category !== "all" && e.category !== category) return false;
      switch (status) {
        case "available":
          return e.status !== "borrowed";
        case "borrowed":
          return e.status === "borrowed";
        case "due_soon":
          return e.status === "borrowed" && dueState(e.dueAt, now) === "DUE_SOON";
        case "overdue":
          return isOverdue(e, now);
        default:
          return true;
      }
    });
  }, [equipment, search, status, category, now]);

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
      <div className="page-head">
        <div>
          <h1>Equipment</h1>
          <p className="sub">Live status of every SmartDock box · {equipment.filter((e) => e.status !== "borrowed").length} of {equipment.length} available</p>
        </div>
        <div className="actions">
          {equipment.length === 0 && (
            <button className="btn btn-outline" onClick={() => run(seedEquipment, "Created the 10 sample boxes.")} disabled={busy}>
              {busy ? <Spinner sm /> : "Add sample equipment"}
            </button>
          )}
          <button className="btn btn-primary" onClick={() => setModal({ kind: "add" })}>
            <IconPlus size={18} />
            Add box
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="input-wrap search">
          <input className="input" placeholder="Search name, category, borrower…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <span className="eye" style={{ pointerEvents: "none" }}>
            <IconSearch />
          </span>
        </div>
        <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <div className="chip-row">
          {STATUS_FILTERS.map(([k, label]) => (
            <button key={k} className={`chip${status === k ? " active" : ""}`} onClick={() => setStatus(k)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<IconBox size={24} />}
          title={equipment.length === 0 ? "No equipment registered" : "No boxes match these filters"}
          hint={equipment.length === 0 ? "Add a box or create the sample set." : "Try clearing the search or status filter."}
        />
      ) : (
        <div className="table-wrap">
          <table className="table">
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
              {rows.map((e) => {
                const borrowed = e.status === "borrowed";
                const overdue = isOverdue(e, now);
                return (
                  <tr key={e.id}>
                    <td className="bold">{e.boxNumber}</td>
                    <td>
                      <div className="cell-main">
                        <EquipmentThumb equipment={e} size="thumb-sm" />
                        <div>
                          <div className="title">{e.name}</div>
                          <div className="meta">
                            {e.category} · <span className="mono">{e.id}</span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <StatusPill equipment={e} now={now} />
                    </td>
                    <td>{borrowed ? e.borrowedByName || <span className="muted">Unknown</span> : <span className="muted">—</span>}</td>
                    <td className="muted">{borrowed ? formatDateTime(e.borrowedAt) : "—"}</td>
                    <td>
                      {borrowed ? (
                        <div>
                          <div className={overdue ? "danger-text bold" : ""}>{dueLabel(e.dueAt, now)}</div>
                          <div className="muted small">{formatDateTime(e.dueAt)}</div>
                        </div>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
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
        </div>
      )}

      {modal?.kind === "add" && (
        <EquipmentFormModal existing={equipment} busy={busy} onClose={() => setModal(null)} onSubmit={(data) => run(() => addBox(data), `Added ${data.name} as Box ${data.boxNumber}.`)} />
      )}
      {modal?.kind === "edit" && (
        <EquipmentFormModal initial={modal.item} existing={equipment} busy={busy} onClose={() => setModal(null)} onSubmit={(data) => run(() => editBox(modal.item.id, data), `Updated ${data.name}.`)} />
      )}
      {modal?.kind === "delete" && (
        <ConfirmDialog
          title={`Delete ${modal.item.name}?`}
          message={`Box ${modal.item.boxNumber} (${modal.item.id}) will be removed from the tower. Past transactions keep their history. This cannot be undone.`}
          confirmLabel="Delete box"
          danger
          busy={busy}
          onClose={() => setModal(null)}
          onConfirm={() => run(() => deleteBox(modal.item), `Deleted ${modal.item.name}.`)}
        />
      )}
      {modal?.kind === "return" && (
        <ConfirmDialog
          title={`Mark ${modal.item.name} as returned?`}
          message={`This clears the loan held by ${modal.item.borrowedByName || "the borrower"}, logs a return in the history and notifies them. Use it when the item is physically back in Box ${modal.item.boxNumber}.`}
          confirmLabel="Mark returned"
          busy={busy}
          onClose={() => setModal(null)}
          onConfirm={() => run(() => forceReturn(modal.item.id), `${modal.item.name} is available again.`)}
        />
      )}
    </>
  );
}
