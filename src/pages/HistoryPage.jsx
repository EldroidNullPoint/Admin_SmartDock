import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useEquipment, useTransactions } from "../hooks/useData";
import { formatDateTime } from "../utils/loan";
import { downloadText, toCsv } from "../utils/csv";
import { EmptyState, ErrorCard, PageLoading, TypePill } from "../components/ui";
import { IconDownload, IconHistory, IconSearch } from "../components/ui/Icons";

const TYPES = [
  ["all", "All events"],
  ["borrow", "Borrowed"],
  ["return", "Returned"],
  ["overdue", "Overdue"],
  ["alert", "Alerts"],
];

const startOfDay = (s) => (s ? new Date(`${s}T00:00:00`).getTime() : 0);
const endOfDay = (s) => (s ? new Date(`${s}T23:59:59.999`).getTime() : Infinity);

export default function HistoryPage() {
  const { docs: transactions, loading, error } = useTransactions();
  const { docs: equipment } = useEquipment();
  const [type, setType] = useState("all");
  const [box, setBox] = useState("all");
  const [borrower, setBorrower] = useState("all");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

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

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const lo = startOfDay(from);
    const hi = endOfDay(to);
    return transactions.filter((t) => {
      if (type !== "all" && t.type !== type) return false;
      if (box !== "all" && t.equipmentId !== box) return false;
      if (borrower !== "all" && t.uid !== borrower) return false;
      if (t.timestamp < lo || t.timestamp > hi) return false;
      if (q && !`${t.userName} ${t.equipmentName} ${t.equipmentId} ${t.note}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [transactions, type, box, borrower, search, from, to]);

  const exportCsv = () => {
    const csv = toCsv(rows, [
      { key: "timestamp", label: "Timestamp (ISO)", format: (v) => (v ? new Date(v).toISOString() : "") },
      { key: "timestamp", label: "Local time", format: (v) => formatDateTime(v) },
      { key: "type", label: "Type" },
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

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Borrowing history</h1>
          <p className="sub">Every borrow, return, overdue and alert event · newest first · {rows.length} of {transactions.length} shown</p>
        </div>
        <div className="actions">
          <button className="btn btn-primary" onClick={exportCsv} disabled={rows.length === 0}>
            <IconDownload size={18} />
            Export CSV
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="input-wrap search">
          <input className="input" placeholder="Search borrower, item or note…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <span className="eye" style={{ pointerEvents: "none" }}>
            <IconSearch />
          </span>
        </div>
        <select className="select" value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
        <select className="select" value={borrower} onChange={(e) => setBorrower(e.target.value)}>
          <option value="all">All borrowers</option>
          {borrowers.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select className="select" value={box} onChange={(e) => setBox(e.target.value)}>
          <option value="all">All boxes</option>
          {boxes.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        {(type !== "all" || box !== "all" || borrower !== "all" || from || to || search) && (
          <button
            className="link-btn"
            onClick={() => {
              setType("all");
              setBox("all");
              setBorrower("all");
              setFrom("");
              setTo("");
              setSearch("");
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<IconHistory size={24} />} title={transactions.length === 0 ? "No events logged yet" : "No events match these filters"} hint={transactions.length === 0 ? "Borrow and return events from the app and the tower will appear here in real time." : "Try widening the date range or clearing filters."} />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Event</th>
                <th>Borrower</th>
                <th>Equipment</th>
                <th>Box</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTime(t.timestamp)}</td>
                  <td>
                    <TypePill type={t.type} />
                  </td>
                  <td>
                    {t.uid ? (
                      <Link to={`/borrowers/${t.uid}`} style={{ color: "var(--text-primary)" }}>
                        {t.userName || t.uid}
                      </Link>
                    ) : (
                      <span className="muted">{t.type === "alert" ? "No active session" : "—"}</span>
                    )}
                  </td>
                  <td className="bold">{t.equipmentName || t.equipmentId}</td>
                  <td>{t.boxNumber || "—"}</td>
                  <td className="muted">{t.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
