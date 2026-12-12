import { useMemo, useState } from "react";
import { useIncidents } from "../hooks/useIncidents";
import { severityForCode } from "../utils/incidents";
import { INCIDENT_SEVERITY, INCIDENT_STATUS } from "../config/operations";
import { EmptyState, ErrorCard, PageLoading } from "../components/ui";
import { IconClock, IconShield } from "../components/ui/Icons";

const localDate = (date = new Date()) => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const pad = (value) => String(value).padStart(2, "0");
const isInvalidRfid = (code) => /RFID|UNREGISTERED|DISABLED|ACCOUNT|FLAGGED/.test(code || "");
const isMovement = (code) => /REMOVAL|PLACEMENT|WRONG_BOX|ITEM_SWITCHING/.test(code || "");

function hourLabel(hour) {
  return `${pad(hour)}:00–${pad(hour)}:59`;
}

export default function SecurityStatsPage() {
  const { incidents, loading, error } = useIncidents();
  const [date, setDate] = useState(() => localDate());

  const dayIncidents = useMemo(() => {
    const start = new Date(`${date}T00:00:00`).getTime();
    const end = new Date(`${date}T23:59:59.999`).getTime();
    return incidents.filter((incident) => incident.occurredAt >= start && incident.occurredAt <= end);
  }, [incidents, date]);

  const summary = useMemo(() => {
    const result = {
      total: dayIncidents.length,
      open: 0,
      highCritical: 0,
      invalidRfid: 0,
      movements: 0,
      system: 0,
    };
    dayIncidents.forEach((incident) => {
      const status = incident.review?.status || INCIDENT_STATUS.NEW;
      const severity = severityForCode(incident.code);
      if (!incident.archived && (status === INCIDENT_STATUS.NEW || status === INCIDENT_STATUS.UNDER_REVIEW || status === INCIDENT_STATUS.ESCALATED)) {
        result.open += 1;
      }
      if (severity === INCIDENT_SEVERITY.HIGH || severity === INCIDENT_SEVERITY.CRITICAL) result.highCritical += 1;
      if (isInvalidRfid(incident.code)) result.invalidRfid += 1;
      if (isMovement(incident.code)) result.movements += 1;
      if (severity === INCIDENT_SEVERITY.SYSTEM) result.system += 1;
    });
    return result;
  }, [dayIncidents]);

  const hourly = useMemo(() => {
    const buckets = HOURS.map((hour) => ({
      hour,
      incidents: 0,
      highCritical: 0,
      invalidRfid: 0,
      movements: 0,
      system: 0,
    }));
    dayIncidents.forEach((incident) => {
      const hour = new Date(incident.occurredAt).getHours();
      const bucket = buckets[hour];
      bucket.incidents += 1;
      const severity = severityForCode(incident.code);
      if (severity === INCIDENT_SEVERITY.HIGH || severity === INCIDENT_SEVERITY.CRITICAL) bucket.highCritical += 1;
      if (isInvalidRfid(incident.code)) bucket.invalidRfid += 1;
      if (isMovement(incident.code)) bucket.movements += 1;
      if (severity === INCIDENT_SEVERITY.SYSTEM) bucket.system += 1;
    });
    return buckets;
  }, [dayIncidents]);

  if (loading) return <PageLoading />;
  if (error) return <ErrorCard error={error} />;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Security statistics</h1>
          <p className="sub">
            Hourly security counts for {date} · video playback and 24-hour segments are not implemented yet
          </p>
        </div>
        <div className="actions">
          <input className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Statistics date" />
        </div>
      </div>

      <div className="card-muted mb-16">
        Counts are derived from stored incidents. One physical attempt should normally produce one incident; linked tower and
        camera signals are merged by <span className="mono">correlationId</span>. Video segments and playback will be added in
        Phase S3.
      </div>

      <div className="stat-grid">
        <div className="stat-tile tone-dark">
          <span className="label">Incidents</span>
          <span className="value">{summary.total}</span>
          <span className="hint">{summary.open} still open</span>
        </div>
        <div className={`stat-tile${summary.highCritical ? " tone-red" : ""}`}>
          <span className="label">High / critical</span>
          <span className="value">{summary.highCritical}</span>
          <span className="hint">require review</span>
        </div>
        <div className="stat-tile">
          <span className="label">Invalid RFID</span>
          <span className="value">{summary.invalidRfid}</span>
          <span className="hint">card/account denials</span>
        </div>
        <div className="stat-tile">
          <span className="label">Unauthorized movements</span>
          <span className="value">{summary.movements}</span>
          <span className="hint">removal / placement</span>
        </div>
        <div className="stat-tile">
          <span className="label">System alerts</span>
          <span className="value">{summary.system}</span>
          <span className="hint">not borrower misconduct</span>
        </div>
      </div>

      <section className="mt-24">
        <div className="card-header">
          <div>
            <div className="section-title">Hourly timeline</div>
            <div className="section-sub">Local time · {dayIncidents.length} incident{dayIncidents.length === 1 ? "" : "s"} on this date</div>
          </div>
        </div>
        {dayIncidents.length === 0 ? (
          <EmptyState
            icon={<IconShield size={24} />}
            title="No security incidents on this date"
            hint="Pick another date or trigger a denied RFID scan / unauthorized box change."
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Hour</th>
                  <th>Incidents</th>
                  <th>High / critical</th>
                  <th>Invalid RFID</th>
                  <th>Unauthorized movements</th>
                  <th>System</th>
                  <th>Recording</th>
                </tr>
              </thead>
              <tbody>
                {hourly.map((bucket) => (
                  <tr key={bucket.hour}>
                    <td className="bold"><IconClock size={14} /> {hourLabel(bucket.hour)}</td>
                    <td>{bucket.incidents}</td>
                    <td className={bucket.highCritical ? "danger-text bold" : "muted"}>{bucket.highCritical}</td>
                    <td>{bucket.invalidRfid}</td>
                    <td>{bucket.movements}</td>
                    <td>{bucket.system}</td>
                    <td className="muted">
                      {bucket.incidents === 0 ? "No incidents" : "No video segment"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
