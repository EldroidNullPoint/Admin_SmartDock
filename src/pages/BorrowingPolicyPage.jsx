import { useEffect, useMemo, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { POLICY_SCHEMA_DEFAULTS } from "../config/policy";
import { saveBorrowingPolicy } from "../services/adminService";
import { friendlyError } from "../services/errors";
import { useToast } from "../context/ToastContext";
import { ErrorCard, PageLoading, Spinner } from "../components/ui";

const WEEKDAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [7, "Sun"]];

export default function BorrowingPolicyPage() {
  const toast = useToast();
  const [policy, setPolicy] = useState(POLICY_SCHEMA_DEFAULTS);
  const [holidaysText, setHolidaysText] = useState("");
  const [specialHoursText, setSpecialHoursText] = useState("");
  const [reason, setReason] = useState("");
  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => onSnapshot(doc(db, "appConfig", "borrowingPolicy"), (snapshot) => {
    if (snapshot.exists()) {
      const saved = { ...POLICY_SCHEMA_DEFAULTS, ...snapshot.data() };
      setPolicy(saved);
      setHolidaysText((saved.holidays || []).join(", "));
      setSpecialHoursText((saved.specialHours || []).map((entry) => `${entry.date}, ${entry.openTime}, ${entry.borrowingCutoff}, ${entry.returnCutoff}`).join("\n"));
    } else {
      setPolicy(POLICY_SCHEMA_DEFAULTS);
      setHolidaysText("");
      setSpecialHoursText("");
    }
    setConfigured(snapshot.exists());
    setLoading(false);
  }, (listenerError) => {
    setError(listenerError);
    setLoading(false);
  }), []);

  const timezones = useMemo(() => {
    const supported = typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : [];
    return policy.timezone && !supported.includes(policy.timezone)
      ? [policy.timezone, ...supported]
      : supported;
  }, [policy.timezone]);

  const setField = (field, value) => setPolicy((current) => ({ ...current, [field]: value }));
  const toggleDay = (day) => setField("allowedDays", policy.allowedDays.includes(day)
    ? policy.allowedDays.filter((value) => value !== day)
    : [...policy.allowedDays, day].sort((a, b) => a - b));

  const save = async (event) => {
    event.preventDefault();
    const duration = Number(policy.defaultMaxDurationMinutes);
    const minimum = Number(policy.minimumBorrowMinutes);
    const maxLoans = Number(policy.maxActiveLoansPerBorrower);
    const grace = Number(policy.overdueGraceMinutes);
    if (!policy.allowedDays.length) return toast.error("Choose at least one borrowing day.");
    if (duration < 15 || duration > 480 || minimum < 0 || minimum >= duration || maxLoans < 1 || maxLoans > 10 || grace < 0 || grace > 1440) {
      return toast.error("Check the duration, minimum time, concurrent loan, and grace-period limits.");
    }
    if (reason.trim().length < 5) return toast.error("Enter a policy-change reason of at least 5 characters.");
    const holidays = holidaysText.split(",").map((value) => value.trim()).filter(Boolean);
    if (holidays.some((value) => !/^\d{4}-\d{2}-\d{2}$/.test(value))) return toast.error("Use YYYY-MM-DD for each holiday or closure date.");
    const specialHours = specialHoursText.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
      const [date, openTime, borrowingCutoff, returnCutoff] = line.split(",").map((value) => value.trim());
      return { date, openTime, borrowingCutoff, returnCutoff };
    });
    const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || "");
    if (specialHours.some((entry) => !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || !validTime(entry.openTime) || !validTime(entry.borrowingCutoff) || !validTime(entry.returnCutoff))) {
      return toast.error("Special hours need date, opening, borrowing cutoff, and return cutoff (YYYY-MM-DD, HH:MM, HH:MM, HH:MM)." );
    }
    const minutesOfDay = (value) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
    if (!validTime(policy.openTime) || !validTime(policy.borrowingCutoff) || !validTime(policy.returnCutoff)
      || minutesOfDay(policy.openTime) >= minutesOfDay(policy.borrowingCutoff)
      || minutesOfDay(policy.borrowingCutoff) > minutesOfDay(policy.returnCutoff)) {
      return toast.error("Times must be ordered: opening, borrowing cutoff, then return cutoff.");
    }
    if (specialHours.some((entry) => minutesOfDay(entry.openTime) >= minutesOfDay(entry.borrowingCutoff)
      || minutesOfDay(entry.borrowingCutoff) > minutesOfDay(entry.returnCutoff))) {
      return toast.error("Each special day must have opening before borrowing cutoff and return cutoff.");
    }
    const extensionOptions = policy.allowedExtensionMinutes.map(Number);
    if (!extensionOptions.length || extensionOptions.some((value) => value < 1 || value > 240 || !Number.isInteger(value))) {
      return toast.error("Set at least one allowed extension duration from 1 to 240 minutes.");
    }
    if (Number(policy.maxExtensionsPerLoan) < 0 || Number(policy.maxExtensionsPerLoan) > 5 || Number(policy.latestExtensionRequestMinutesBeforeDue) < 0) {
      return toast.error("Check the extension count and request-window limits.");
    }

    setBusy(true);
    try {
      await saveBorrowingPolicy({
        ...policy,
        allowedDays: [...policy.allowedDays].sort((a, b) => a - b),
        holidays,
        defaultMaxDurationMinutes: duration,
        minimumBorrowMinutes: minimum,
        maxActiveLoansPerBorrower: maxLoans,
        overdueGraceMinutes: grace,
        allowedExtensionMinutes: extensionOptions,
        specialHours,
        maxExtensionsPerLoan: Number(policy.maxExtensionsPerLoan),
        latestExtensionRequestMinutesBeforeDue: Number(policy.latestExtensionRequestMinutesBeforeDue),
      }, reason);
      setReason("");
      toast.success("Policy saved and audit record created.");
    } catch (saveError) {
      toast.error(friendlyError(saveError));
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
          <h1>Borrowing policy</h1>
          <p className="sub">Central settings for backend and tower enforcement</p>
        </div>
      </div>
      <div className="card-muted mb-16">
        Saving these values only publishes policy. The Firebase/backend and tower must read and enforce this document; the web UI alone cannot enforce borrowing hours or recalculate active loans.
      </div>
      {!configured && (
        <div className="card-error mb-16">
          <strong>No borrowing policy is configured yet.</strong>{" "}
          The values below are schema defaults. Review them and save once to create
          <span className="mono"> appConfig/borrowingPolicy</span>, which the dashboard and backend will use from then on.
        </div>
      )}
      <form className="stack" onSubmit={save}>
        <section className="stack">
          <div className="section-title">Operating schedule</div>
          <div className="field">
            <label>School timezone</label>
            <select className="select" value={policy.timezone} onChange={(event) => setField("timezone", event.target.value)}>
              {timezones.map((zone) => (
                <option key={zone} value={zone}>{zone}</option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Borrowing days</label>
            <div className="chip-row">
              {WEEKDAYS.map(([day, label]) => (
                <button type="button" key={day} className={`chip${policy.allowedDays.includes(day) ? " active" : ""}`} onClick={() => toggleDay(day)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="grid-2">
            <div className="field"><label>Opening time</label><input className="input" type="time" value={policy.openTime} onChange={(event) => setField("openTime", event.target.value)} /></div>
            <div className="field"><label>New borrowing cutoff</label><input className="input" type="time" value={policy.borrowingCutoff} onChange={(event) => setField("borrowingCutoff", event.target.value)} /></div>
            <div className="field"><label>Return cutoff</label><input className="input" type="time" value={policy.returnCutoff} onChange={(event) => setField("returnCutoff", event.target.value)} /></div>
            <div className="field"><label>Holidays / special closures</label><input className="input" value={holidaysText} onChange={(event) => setHolidaysText(event.target.value)} placeholder="2026-12-25, 2027-01-01" /><span className="field-hint">Comma-separated YYYY-MM-DD dates</span></div>
          </div>
          <div className="field">
            <label>One-day special hours</label>
            <textarea className="textarea" value={specialHoursText} onChange={(event) => setSpecialHoursText(event.target.value)} placeholder={"2026-10-12, 09:00, 15:00, 16:00\n2026-10-13, 08:00, 16:30, 17:00"} />
            <span className="field-hint">One date per line: YYYY-MM-DD, opening time, borrowing cutoff, return cutoff</span>
          </div>
          <div className="inline">
            <label className="switch"><input type="checkbox" checked={policy.borrowingEnabled} onChange={(event) => setField("borrowingEnabled", event.target.checked)} /><span>New borrowing enabled</span></label>
            <label className="switch"><input type="checkbox" checked={policy.returnsEnabled} onChange={(event) => setField("returnsEnabled", event.target.checked)} /><span>Returns enabled</span></label>
          </div>
        </section>

        <section className="stack mt-24">
          <div className="section-title">Loan limits</div>
          <div className="grid-2">
            <div className="field"><label>Maximum borrowing (minutes)</label><input className="input" type="number" min="15" max="480" value={policy.defaultMaxDurationMinutes} onChange={(event) => setField("defaultMaxDurationMinutes", event.target.value)} /></div>
            <div className="field"><label>Minimum remaining time (minutes)</label><input className="input" type="number" min="0" value={policy.minimumBorrowMinutes} onChange={(event) => setField("minimumBorrowMinutes", event.target.value)} /></div>
            <div className="field"><label>Maximum active loans per borrower</label><input className="input" type="number" min="1" max="10" value={policy.maxActiveLoansPerBorrower} onChange={(event) => setField("maxActiveLoansPerBorrower", event.target.value)} /></div>
            <div className="field"><label>Overdue grace period (minutes)</label><input className="input" type="number" min="0" max="1440" value={policy.overdueGraceMinutes} onChange={(event) => setField("overdueGraceMinutes", event.target.value)} /></div>
          </div>
        </section>

        <section className="stack mt-24">
          <div className="section-title">Extension policy</div>
          <label className="switch"><input type="checkbox" checked={policy.extensionsEnabled} onChange={(event) => setField("extensionsEnabled", event.target.checked)} /><span>Extension requests enabled</span></label>
          <div className="grid-2">
            <div className="field"><label>Allowed extension minutes</label><input className="input" value={policy.allowedExtensionMinutes.join(", ")} onChange={(event) => setField("allowedExtensionMinutes", event.target.value.split(",").map((value) => Number(value.trim())).filter((value) => Number.isFinite(value) && value > 0))} /><span className="field-hint">Comma-separated options, such as 30, 60</span></div>
            <div className="field"><label>Maximum approved extensions per loan</label><input className="input" type="number" min="0" max="5" value={policy.maxExtensionsPerLoan} onChange={(event) => setField("maxExtensionsPerLoan", event.target.value)} /></div>
            <div className="field"><label>Latest request before due (minutes)</label><input className="input" type="number" min="0" value={policy.latestExtensionRequestMinutesBeforeDue} onChange={(event) => setField("latestExtensionRequestMinutesBeforeDue", event.target.value)} /></div>
          </div>
          <label className="switch"><input type="checkbox" checked={policy.allowOverdueExtensionRequests} onChange={(event) => setField("allowOverdueExtensionRequests", event.target.checked)} /><span>Allow requests after a loan is overdue</span></label>
        </section>

        <section className="stack mt-24">
          <div className="field">
            <label htmlFor="policy-reason">Reason for policy change</label>
            <textarea id="policy-reason" className="textarea" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} required placeholder="Reason approved by the institution or project team" />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy} style={{ alignSelf: "flex-start" }}>{busy ? <Spinner sm light /> : "Save policy"}</button>
        </section>
      </form>
    </>
  );
}
