import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEquipment, useTransactions } from "../hooks/useData";
import { usePagination } from "../hooks/usePagination";
import { formatDateTime } from "../utils/loan";
import { downloadText, toCsv } from "../utils/csv";
import { EmptyState, ErrorCard, PageLoading, Pagination, TypePill } from "../components/ui";
import { IconDownload, IconHistory, IconSearch } from "../components/ui/Icons";

const TYPES = [
  ["all", "All events"],
  ["borrow", "Borrowed"],
  ["return", "Returned"],
  ["overdue", "Overdue"],
  ["alert", "Security alerts"],
];

export default function HistoryPage() {
  const [limit, setLimit] = useState(500);
  const { docs: transactions, loading, error } = useTransactions(limit);
  const { docs: equipment } = useEquipment();
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [box, setBox] = useState("all");
  const [borrower, setBorrower] = useState("all");
  const [search, setSearch] = useState("");

  const borrowers = useMemo(() => {
    const m = new Map();
    transactions.forEach((t) => t.uid && !m.has(t.uid) && m.set(t.uid, t.userName || t.uid));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [transactions]);

  const boxes = useMemo(() => {
    const m = new Map(equipment.map((e) => [e.id, `Box ${e.boxNumber} · ${e.name}`]));
    transactions.forEach((t) => t.equipmentId && !m.has(t.equipmentId) && m.set(t.equipmentId, `Box ${t.boxNumber} · ${t.equipmentName || t.equipmentId}`));
    return [...m.entries()];
  }, [equipment, transactions]);

  const statuses = useMemo(
    () => [...new Set(transactions.map((t) => t.status).filter(Boolean))].sort(),
    [transactions],
  );

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (type !== "all" && t.type !== type) return false;
      if (status !== "all" && t.status !== status) return false;
      if (box !== "all" && t.equipmentId !== box) return false;
      if (borrower !== "all" && t.uid !== borrower) return false;
      if (q && !`${t.userName} ${t.equipmentName} ${t.equipmentId} ${t.note}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [transactions, type, status, box, borrower, search]);

  const exportCsv = () => {
    const csv = toCsv(rows, [
      { key: "timestamp", label: "Timestamp (ISO)", format: (v) => (v ? new Date(v).toISOString() : "") },
      { key: "timestamp", label: "Local time", format: (v) => formatDateTime(v) },
      { key: "type", label: "Type" },
      { key: "status", label: "Status" },
      { key: "source", label: "Source" },
      { key: "userName", label: "Borrower" },
      { key: "uid", label: "Borrower UID" },
      { key: "equipmentName", label: "Equipment" },
      { key: "equipmentId", label: "Equipment ID" },
      { key: "boxNumber", label: "Box" },
      { key: "note", label: "Note" },
    ]);
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    downloadText(`smartdock-history-${stamp}.csv`, csv);
  };

  const { page, setPage, pageSize, setPageSize, totalItems, pageItems } = usePagination(rows, 15);

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="eq-console">
        <div className="eq-console-bar">
          <div className="input-wrap search">
            <input className="input" placeholder="Search borrower, item or note…" value={search} onChange={(e) => setSearch(e.target.value)} />
            <span className="eye" style={{ pointerEvents: "none" }}>
              <IconSearch />
            </span>
          </div>
          <select className="select" style={{ minWidth: 140 }} value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <select className="select" style={{ minWidth: 140 }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All statuses</option>
            {statuses.map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
          <select className="select" style={{ minWidth: 150 }} value={borrower} onChange={(e) => setBorrower(e.target.value)}>
            <option value="all">All borrowers</option>
            {borrowers.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <select className="select" style={{ minWidth: 130 }} value={box} onChange={(e) => setBox(e.target.value)}>
            <option value="all">All boxes</option>
            {boxes.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
          {(type !== "all" || status !== "all" || box !== "all" || borrower !== "all" || search) && (
            <button
              className="link-btn"
              onClick={() => {
                setType("all");
                setStatus("all");
                setBox("all");
                setBorrower("all");
                setSearch("");
              }}
            >
              Clear
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={exportCsv} disabled={rows.length === 0}>
            <IconDownload size={16} />
            Export CSV
          </button>
        </div>

        {rows.length === 0 ? (
          <div style={{ padding: 24 }}>
            <EmptyState icon={<IconHistory size={24} />} title={transactions.length === 0 ? "No events logged yet" : "No events match these filters"} hint={transactions.length === 0 ? "Borrow and return events from the app and the tower will appear here in real time." : "Try clearing or changing the filters."} />
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Event</th>
                  <th>Status</th>
                  <th>Source</th>
                  <th>Borrower</th>
                  <th>Equipment</th>
                  <th>Box</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((t) => {
                  const isAlert = t.type === "alert" || t.status === "OPEN";
                  return (
                    <tr key={t.id} className={isAlert ? "eq-row-overdue" : undefined}>
                      <td className="muted mono" style={{ whiteSpace: "nowrap" }}>{formatDateTime(t.timestamp)}</td>
                      <td>
                        <TypePill type={t.type} />
                      </td>
                      <td>
                        <span className={`box-telemetry-tag mono${t.status === "OPEN" ? " is-stale" : t.status === "COMPLETED" ? " is-fresh" : ""}`}>
                          {t.status || "—"}
                        </span>
                      </td>
                      <td className="muted mono">{t.source || "—"}</td>
                      <td>
                        {t.uid ? (
                          <Link className="bold" to={`/borrowers/${t.uid}`} style={{ color: "var(--text-primary)" }}>
                            {t.userName || t.uid}
                          </Link>
                        ) : (
                          <span className="muted">{t.type === "alert" ? "No active session" : "—"}</span>
                        )}
                      </td>
                      <td className="bold">{t.equipmentName || t.equipmentId}</td>
                      <td>
                        {t.boxNumber ? (
                          <span className="box-bay-code mono">BOX {String(t.boxNumber).padStart(2, "0")}</span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="muted">{t.note || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Pagination page={page} totalItems={totalItems} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} />
          </div>
        )}
      </div>

      {transactions.length >= limit && (
        <div className="mt-16" style={{ textAlign: "center" }}>
          <button className="btn btn-outline" onClick={() => setLimit((value) => value + 500)}>
            Load 500 more
          </button>
        </div>
      )}
    </>
  );
}
