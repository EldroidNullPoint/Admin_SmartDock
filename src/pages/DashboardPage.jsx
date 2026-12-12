import { useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useDevices, useEquipment, useTransactions, useUsers } from "../hooks/useData";
import { useIncidents } from "../hooks/useIncidents";
import { ALERT_BADGE_WINDOW_HOURS } from "../config/policy";
import { DEVICE_OFFLINE_AFTER_MINUTES, INCIDENT_STATUS } from "../config/operations";
import { TXN_ALERT } from "../utils/loan";
import BoxCard from "../components/equipment/BoxCard";
import { EmptyState, ErrorCard, PageLoading } from "../components/ui";
import { IconBox, IconShield } from "../components/ui/Icons";
function greeting(now) {
  const h = new Date(now).getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { docs: equipment, stats, now, loading, error } = useEquipment();
  const { docs: users } = useUsers();
  const { docs: transactions } = useTransactions(200);
  const { incidents } = useIncidents();
  const { docs: devices } = useDevices();

  const alertWindowStart = now - ALERT_BADGE_WINDOW_HOURS * 60 * 60 * 1000;
  const alerts24h = useMemo(
    () => transactions.filter((t) => t.type === TXN_ALERT && t.timestamp >= alertWindowStart).length,
    [transactions, alertWindowStart],
  );
  const openIncidents = incidents.filter((incident) => {
    const status = incident.review?.status || INCIDENT_STATUS.NEW;
    return status === INCIDENT_STATUS.NEW || status === INCIDENT_STATUS.UNDER_REVIEW;
  }).length;
  const deviceWindow = DEVICE_OFFLINE_AFTER_MINUTES * 60 * 1000;
  const onlineDevices = devices.filter((device) => device.lastSeenAt && now - device.lastSeenAt <= deviceWindow).length;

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
          <Link className="btn btn-outline" to="/incidents">
            <IconShield size={18} />
            Incidents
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
          <span className="hint">{stats.dueSoon} due soon</span>
        </div>
        <div className={`stat-tile${stats.overdue ? " tone-red" : ""}`}>
          <span className="label">Overdue</span>
          <span className="value">{stats.overdue}</span>
          <span className="hint">{stats.escalated} past the grace period</span>
        </div>
        <div className={`stat-tile${openIncidents ? " tone-amber" : ""}`}>
          <span className="label">Open incidents</span>
          <span className="value">{openIncidents}</span>
          <span className="hint">{alerts24h} alert{alerts24h === 1 ? "" : "s"} in the last {ALERT_BADGE_WINDOW_HOURS} h</span>
        </div>
        <div className="stat-tile">
          <span className="label">Borrowers</span>
          <span className="value">{users.length}</span>
          <span className="hint">{users.filter((u) => u.rfidCardUid).length} with an RFID card</span>
        </div>
        <div className={`stat-tile${devices.length && onlineDevices === 0 ? " tone-red" : ""}`}>
          <span className="label">Devices online</span>
          <span className="value">{devices.length ? `${onlineDevices}/${devices.length}` : "—"}</span>
          <span className="hint">{devices.length ? "last heartbeat check" : "no heartbeat received"}</span>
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
            hint="Add boxes from the Equipment page; they will appear here as soon as they exist in Firestore."
            action={
              <Link className="btn btn-primary" to="/equipment">
                Go to Equipment
              </Link>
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

    </>
  );
}
