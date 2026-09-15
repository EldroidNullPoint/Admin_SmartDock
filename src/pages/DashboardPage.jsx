import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useEquipment, useTransactions, useUsers } from "../hooks/useData";
import { useToast } from "../context/ToastContext";
import { seedEquipment } from "../services/equipmentService";
import { friendlyError } from "../services/errors";
import { dueLabel, formatDateTime, TXN_ALERT } from "../utils/loan";
import BoxCard from "../components/equipment/BoxCard";
import { EmptyState, EquipmentThumb, ErrorCard, PageLoading, Spinner, TypePill } from "../components/ui";
import { IconAlert, IconBox } from "../components/ui/Icons";

function greeting(now) {
  const h = new Date(now).getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { docs: equipment, stats, now, loading, error } = useEquipment();
  const { docs: users } = useUsers();
  const { docs: transactions } = useTransactions(200);
  const [seeding, setSeeding] = useState(false);

  const recent = useMemo(() => transactions.slice(0, 8), [transactions]);
  const alerts24h = useMemo(
    () => transactions.filter((t) => t.type === TXN_ALERT && t.timestamp >= now - 86400000).length,
    [transactions, now],
  );

  const seed = async () => {
    setSeeding(true);
    try {
      await seedEquipment();
      toast.success("Created the 10 sample SmartDock boxes.");
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setSeeding(false);
    }
  };

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{greeting(now)}, admin</h1>
          <p className="sub">Live view of the SmartDock tower — updates the moment anything changes.</p>
        </div>
        <div className="actions">
          <Link className="btn btn-outline" to="/alerts">
            <IconAlert size={18} />
            Alerts
          </Link>
          <Link className="btn btn-primary" to="/equipment">
            <IconBox size={18} />
            Manage equipment
          </Link>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-tile tone-dark">
          <span className="label">Boxes</span>
          <span className="value">{stats.total}</span>
          <span className="hint">in the tower</span>
        </div>
        <div className="stat-tile tone-green">
          <span className="label">Available</span>
          <span className="value">{stats.available}</span>
          <span className="hint">{stats.total ? `${stats.available} of ${stats.total} available` : "no boxes yet"}</span>
        </div>
        <div className="stat-tile">
          <span className="label">Borrowed</span>
          <span className="value">{stats.borrowed}</span>
          <span className="hint">{stats.dueSoon} due within the hour</span>
        </div>
        <div className={`stat-tile${stats.overdue ? " tone-red" : ""}`}>
          <span className="label">Overdue</span>
          <span className="value">{stats.overdue}</span>
          <span className="hint">{stats.escalated} past the grace period</span>
        </div>
        <div className={`stat-tile${alerts24h ? " tone-amber" : ""}`}>
          <span className="label">Alerts (24 h)</span>
          <span className="value">{alerts24h}</span>
          <span className="hint">unauthorized removals</span>
        </div>
        <div className="stat-tile">
          <span className="label">Borrowers</span>
          <span className="value">{users.length}</span>
          <span className="hint">{users.filter((u) => u.rfidCardUid).length} with an RFID card</span>
        </div>
      </div>

      <section className="mt-24">
        <div className="card-header">
          <div>
            <div className="section-title">Box status</div>
            <div className="section-sub">Every SmartDock box, ordered from the top of the tower</div>
          </div>
          <Link className="link-btn" to="/equipment">
            See all
          </Link>
        </div>
        {equipment.length === 0 ? (
          <EmptyState
            icon={<IconBox size={24} />}
            title="No equipment has been registered"
            hint="Create the 10 sample boxes from the project spec, or add boxes one by one on the Equipment page."
            action={
              <button className="btn btn-primary" onClick={seed} disabled={seeding}>
                {seeding ? <Spinner sm light /> : "Add sample equipment"}
              </button>
            }
          />
        ) : (
          <div className="box-grid">
            {equipment.map((e) => (
              <BoxCard key={e.id} equipment={e} now={now} onClick={() => navigate("/equipment")} />
            ))}
          </div>
        )}
      </section>

      <div className="grid-2 mt-24">
        <section>
          <div className="card-header">
            <div>
              <div className="section-title">Overdue loans</div>
              <div className="section-sub">Borrowers who have not returned their item in time</div>
            </div>
            <Link className="link-btn" to="/alerts">
              Handle
            </Link>
          </div>
          {stats.overdueItems.length === 0 ? (
            <div className="card-success">Nothing is overdue right now.</div>
          ) : (
            stats.overdueItems.map((e) => (
              <div key={e.id} className="row-card clickable" onClick={() => navigate("/alerts")}>
                <EquipmentThumb equipment={e} size="thumb-sm" />
                <div className="grow">
                  <div className="title">{e.name}</div>
                  <div className="meta">
                    Box {e.boxNumber} · {e.borrowedByName || "Unknown borrower"} · due {formatDateTime(e.dueAt)}
                  </div>
                </div>
                <span className="pill pill-overdue">{dueLabel(e.dueAt, now)}</span>
              </div>
            ))
          )}
        </section>

        <section>
          <div className="card-header">
            <div>
              <div className="section-title">Recent activity</div>
              <div className="section-sub">Latest borrow, return and alert events</div>
            </div>
            <Link className="link-btn" to="/history">
              See all
            </Link>
          </div>
          {recent.length === 0 ? (
            <div className="card-muted">No transactions have been logged yet.</div>
          ) : (
            recent.map((t) => (
              <div key={t.id} className="row-card">
                <div className="grow">
                  <div className="title">
                    {t.userName || (t.type === TXN_ALERT ? "Unknown person" : "—")} · {t.equipmentName || t.equipmentId}
                  </div>
                  <div className="meta">
                    Box {t.boxNumber} · {formatDateTime(t.timestamp)}
                  </div>
                </div>
                <TypePill type={t.type} />
              </div>
            ))
          )}
        </section>
      </div>
    </>
  );
}
