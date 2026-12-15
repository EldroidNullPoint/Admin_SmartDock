import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useUserReports } from "../hooks/useData";
import {
  REPORT_CATEGORIES,
  REPORT_STATUS_OPTIONS,
  reportCategoryLabel,
  saveReportReview,
} from "../services/reportService";
import { EmptyState, ErrorCard, Modal, PageLoading } from "../components/ui";
import { useToast } from "../context/ToastContext";
import { formatDateTime } from "../utils/loan";

const localDate = (ms) => {
  const d = new Date(ms);
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
};

const STATUS_CLASS = {
  NEW: "pill-overdue",
  UNDER_REVIEW: "pill-due-soon",
  RESOLVED: "pill-available",
  DISMISSED: "pill-neutral",
};

export default function ReportsPage() {
  const { docs: reports, loading, error } = useUserReports();
  const toast = useToast();
  const navigate = useNavigate();
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState("NEW");
  const [adminNotes, setAdminNotes] = useState("");
  const [resolution, setResolution] = useState("");
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (categoryFilter !== "all" && r.category !== categoryFilter) return false;
      if (q && !`${r.userName} ${r.email} ${r.description} ${r.uid}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [reports, statusFilter, categoryFilter, search]);

  const openReview = (report) => {
    setSelected(report);
    setStatus(report.status || "NEW");
    setAdminNotes(report.adminNotes || "");
    setResolution(report.resolution || "");
  };

  const submitReview = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await saveReportReview({ report: selected, status, adminNotes, resolution });
      toast.success("Report review saved.");
      setSelected(null);
    } catch (err) {
      toast.error(err?.message || "Could not save the report review.");
    } finally {
      setBusy(false);
    }
  };

  const openFootage = (report) => {
    const ms = Number(report.occurredAt) || Date.now();
    const d = new Date(ms);
    const hour = d.getHours();
    const hourStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, 0, 0, 0).getTime();
    const t = Math.max(0, Math.round((ms - hourStart) / 1000));
    navigate(`/surveillance?date=${localDate(ms)}&hour=${hour}&t=${t}`);
  };

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Borrower reports</h1>
          <p className="sub">
            Reports submitted from the borrower app. Review the details and open the surveillance footage around the reported time.
          </p>
        </div>
      </div>

      <div className="toolbar">
        <input
          className="input"
          placeholder="Search reporter, email or description…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All statuses</option>
          {REPORT_STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>{s.label}</option>
          ))}
        </select>
        <select className="input" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
          <option value="all">All categories</option>
          {Object.entries(REPORT_CATEGORIES).map(([code, label]) => (
            <option key={code} value={code}>{label}</option>
          ))}
        </select>
      </div>

      {rows.length === 0 ? (
        <EmptyState title="No reports found" hint="Borrower reports submitted from the app will appear here." />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Reported at</th>
                <th>Borrower</th>
                <th>Category</th>
                <th>What happened</th>
                <th>Box</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="muted" style={{ whiteSpace: "nowrap" }}>{formatDateTime(r.occurredAt)}</td>
                  <td>
                    {r.uid ? (
                      <Link to={`/borrowers/${r.uid}`} style={{ color: "var(--text-primary)" }}>
                        {r.userName || r.email || r.uid}
                      </Link>
                    ) : "—"}
                  </td>
                  <td>{reportCategoryLabel(r.category)}</td>
                  <td className="muted" style={{ maxWidth: 320 }}>{r.description}</td>
                  <td>{r.boxNumber || "—"}</td>
                  <td><span className={`pill ${STATUS_CLASS[r.status] || "pill-neutral"}`}>{r.status.replaceAll("_", " ")}</span></td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <button className="btn btn-outline btn-sm" onClick={() => openFootage(r)}>Footage</button>{" "}
                    <button className="btn btn-primary btn-sm" onClick={() => openReview(r)}>Review</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <Modal title="Review report" subtitle={`${reportCategoryLabel(selected.category)} · ${formatDateTime(selected.occurredAt)}`} width={760} onClose={busy ? undefined : () => setSelected(null)}>
          <div className="grid-2" style={{ gap: 12, gridTemplateColumns: "1fr 1fr" }}>
            <div><div className="muted">Reporter</div><div>{selected.userName || "—"}</div></div>
            <div><div className="muted">Email</div><div>{selected.email || "—"}</div></div>
            <div><div className="muted">Reported time</div><div>{formatDateTime(selected.occurredAt)}</div></div>
            <div><div className="muted">Submitted</div><div>{formatDateTime(selected.createdAt)}</div></div>
            <div><div className="muted">Affected box</div><div>{selected.boxNumber || "—"}</div></div>
            <div><div className="muted">Current status</div><div>{selected.status}</div></div>
          </div>

          <div className="card-muted mt-16">
            <div className="muted">What the borrower reported</div>
            <p style={{ marginTop: 6, whiteSpace: "pre-wrap" }}>{selected.description}</p>
          </div>

          <div className="mt-16">
            <button className="btn btn-outline btn-sm" onClick={() => openFootage(selected)}>
              View surveillance at reported time
            </button>
          </div>

          <div className="mt-16">
            <label className="muted" htmlFor="report-status">Resolution status</label>
            <select id="report-status" className="input" value={status} onChange={(e) => setStatus(e.target.value)} disabled={busy}>
              {REPORT_STATUS_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>

          <div className="mt-12">
            <label className="muted" htmlFor="report-notes">Administrator notes</label>
            <textarea id="report-notes" className="input" rows={3} value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} disabled={busy} />
          </div>
          <div className="mt-12">
            <label className="muted" htmlFor="report-resolution">Resolution</label>
            <textarea id="report-resolution" className="input" rows={2} value={resolution} onChange={(e) => setResolution(e.target.value)} disabled={busy} />
          </div>

          <div className="inline mt-16" style={{ justifyContent: "flex-end" }}>
            <button className="btn btn-outline" onClick={() => setSelected(null)} disabled={busy}>Cancel</button>
            <button className="btn btn-primary" onClick={submitReview} disabled={busy}>{busy ? "Saving…" : "Save review"}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
