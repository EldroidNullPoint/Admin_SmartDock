import { useEffect, useMemo, useState } from "react";
import { Modal, Spinner } from "../ui";
import { boxId } from "../../utils/validators";
import { EQUIPMENT_PLACEHOLDER_IMAGE } from "../../config/site";
import { EQUIPMENT_STATUS, EQUIPMENT_STATUS_OPTIONS, MAX_BOXES } from "../../config/operations";

/** Add or edit a SmartDock box. `existing` = all equipment docs (to check numbers). */
export default function EquipmentFormModal({ initial, existing, busy, onSubmit, onClose }) {
  const editing = Boolean(initial);
  const categories = useMemo(
    () => [...new Set(existing.map((e) => e.category).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [existing],
  );
  const [name, setName] = useState(initial?.name || "");
  const [category, setCategory] = useState(initial?.category || categories[0] || "");
  const [useCustomCategory, setUseCustomCategory] = useState(
    () => categories.length === 0 || Boolean(initial?.category && !categories.includes(initial.category)),
  );
  const [boxNumber, setBoxNumber] = useState(
    editing ? Number(initial?.boxNumber || 0) : nextFreeNumber(existing),
  );
  const initialBox = editing ? Number(initial?.boxNumber || 0) : nextFreeNumber(existing);
  const [status, setStatus] = useState(
    initial?.status === EQUIPMENT_STATUS.BORROWED
      ? EQUIPMENT_STATUS.AVAILABLE
      : initial?.status || (initialBox === 0 ? EQUIPMENT_STATUS.RESERVE : EQUIPMENT_STATUS.AVAILABLE),
  );
  const initMins = initial?.allowedDurationMinutes > 0 ? initial.allowedDurationMinutes : 60;
  const [durH, setDurH] = useState(() => pad2(Math.floor(initMins / 60)));
  const [durM, setDurM] = useState(() => pad2(initMins % 60));
  const [durS, setDurS] = useState("00");
  const nextSeq = useMemo(() => nextItemSeq(existing), [existing]);
  const deviceId =
    initial?.deviceId || (Number(boxNumber) > 0 ? existing.find((e) => e.deviceId)?.deviceId || "tower-01" : "");
  const itemId = initial?.itemId || `ITEM-${String(nextSeq).padStart(3, "0")}`;
  const itemTagUid = initial?.itemTagUid || `E2801170000002${String(nextSeq).padStart(2, "0")}`;
  const [imageFile, setImageFile] = useState(null);
  const [localPreview, setLocalPreview] = useState("");
  const [removeImage, setRemoveImage] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!imageFile) {
      setLocalPreview("");
      return undefined;
    }
    const previewUrl = URL.createObjectURL(imageFile);
    setLocalPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [imageFile]);

  const validate = () => {
    const e = {};
    if (!name.trim()) e.name = "Enter the item name.";
    else if (name.trim().length > 60) e.name = "Keep the name under 60 characters.";
    if (!category.trim()) e.category = "Enter a category.";
    else if (category.trim().length > 40) e.category = "Keep the category under 40 characters.";
    const n = Number(boxNumber);
    if (!Number.isInteger(n) || n < 0 || n > MAX_BOXES) {
      e.boxNumber = `Choose Unassigned (Reserve) or a box from 1 to ${MAX_BOXES}.`;
    } else if (n > 0) {
      const taken = existing.find((x) => x.boxNumber === n && x.id !== initial?.id);
      if (taken) e.boxNumber = `Box ${n} is already used by "${taken.name}".`;
      else if (!editing && existing.some((x) => x.id === boxId(n))) e.boxNumber = `Document ${boxId(n)} already exists.`;
    }
    const totalSeconds = Number(durH || 0) * 3600 + Number(durM || 0) * 60 + Number(durS || 0);
    if (!Number.isFinite(totalSeconds) || totalSeconds < 300) {
      e.allowedDurationMinutes = "Minimum duration is 00:05:00.";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    const totalSeconds = Number(durH || 0) * 3600 + Number(durM || 0) * 60 + Number(durS || 0);
    onSubmit({
      name: name.trim(),
      category: category.trim(),
      boxNumber: Number(boxNumber),
      status,
      allowedDurationMinutes: Math.max(5, Math.round(totalSeconds / 60)),
      deviceId: (deviceId || "").trim(),
      itemId: (itemId || "").trim(),
      itemTagUid: (itemTagUid || "").trim(),
      imageFile,
      removeImage,
    });
  };

  const preview =
    localPreview ||
    (initial?.imageData && !removeImage
      ? initial.imageData
      : initial?.imageUrl && !removeImage
        ? initial.imageUrl
        : EQUIPMENT_PLACEHOLDER_IMAGE);

  const isReserve = Number(boxNumber) === 0;
  const statusOptions = isReserve
    ? EQUIPMENT_STATUS_OPTIONS.filter((o) => o.value !== EQUIPMENT_STATUS.AVAILABLE)
    : EQUIPMENT_STATUS_OPTIONS;

  return (
    <Modal
      width={660}
      title={editing ? `Edit ${initial.name}` : isReserve ? "Add reserve item" : "Add a SmartDock box"}
      subtitle={
        editing
          ? `Document ID: ${initial.id}`
          : isReserve
            ? "Stored as Reserve — not assigned to one of the 4 physical boxes."
            : "Document ID will be assigned as box_NN."
      }
      onClose={busy ? undefined : onClose}
    >
      <form className="eq-modal-form" onSubmit={submit} noValidate>
        <div className="eq-modal-hero">
          <div className="eq-photo-panel">
            <div className="eq-photo-frame">
              <img src={preview} alt={name ? `${name} preview` : "Equipment photo preview"} />
            </div>
            <div className="eq-photo-actions">
              <label className="btn btn-outline btn-sm" htmlFor="eq-image">
                Upload photo
              </label>
              <input
                id="eq-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                hidden
                onChange={(event) => {
                  setImageFile(event.target.files?.[0] || null);
                  setRemoveImage(false);
                  event.target.value = "";
                }}
              />
              {(imageFile || initial?.imageData || initial?.imageUrl) && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={busy}
                  onClick={() => {
                    setImageFile(null);
                    setRemoveImage(Boolean(initial?.imageData || initial?.imageUrl || initial?.imagePath));
                  }}
                >
                  Reset
                </button>
              )}
            </div>
            <span className="field-hint" style={{ textAlign: "center" }}>Max 200 KB</span>
          </div>

          <div className="eq-modal-identity">
            <div className="field">
              <label htmlFor="eq-name">Item name</label>
              <input
                id="eq-name"
                className={`input${errors.name ? " invalid" : ""}`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Item name"
                autoFocus
              />
              {errors.name && <span className="field-error">{errors.name}</span>}
            </div>

            <div className="eq-modal-row-2">
              <div className="field">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <label htmlFor="eq-cat">Category</label>
                  {useCustomCategory && categories.length > 0 && (
                    <button
                      type="button"
                      className="btn-link"
                      style={{ fontSize: 11, fontWeight: 600 }}
                      onClick={() => {
                        setUseCustomCategory(false);
                        setCategory(categories[0] || "");
                      }}
                    >
                      Choose existing
                    </button>
                  )}
                </div>
                {useCustomCategory || categories.length === 0 ? (
                  <input
                    id="eq-cat"
                    className={`input${errors.category ? " invalid" : ""}`}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="New category name"
                  />
                ) : (
                  <select
                    id="eq-cat"
                    className={`select${errors.category ? " invalid" : ""}`}
                    value={category}
                    onChange={(e) => {
                      if (e.target.value === "__custom__") {
                        setUseCustomCategory(true);
                        setCategory("");
                      } else {
                        setCategory(e.target.value);
                      }
                    }}
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__custom__">+ New category…</option>
                  </select>
                )}
                {errors.category && <span className="field-error">{errors.category}</span>}
              </div>

              <div className="field">
                <label htmlFor="eq-box">Box assignment</label>
                <select
                  id="eq-box"
                  className={`select${errors.boxNumber ? " invalid" : ""}`}
                  value={boxNumber}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setBoxNumber(next);
                    if (next === 0 && status === EQUIPMENT_STATUS.AVAILABLE) {
                      setStatus(EQUIPMENT_STATUS.RESERVE);
                    } else if (next > 0 && status === EQUIPMENT_STATUS.RESERVE) {
                      setStatus(EQUIPMENT_STATUS.AVAILABLE);
                    }
                  }}
                >
                  <option value={0}>No box (Reserve)</option>
                  {Array.from({ length: MAX_BOXES }, (_, idx) => idx + 1).map((n) => {
                    const taken = existing.find((x) => x.boxNumber === n && x.id !== initial?.id);
                    return (
                      <option key={n} value={n} disabled={Boolean(taken)}>
                        {taken ? `Box ${String(n).padStart(2, "0")} — ${taken.name}` : `Box ${String(n).padStart(2, "0")}`}
                      </option>
                    );
                  })}
                </select>
                {errors.boxNumber && <span className="field-error">{errors.boxNumber}</span>}
              </div>
            </div>
          </div>
        </div>

        <div className="eq-modal-section">
          <div className="eq-modal-section-title mono">Operations</div>
          {initial?.status === EQUIPMENT_STATUS.BORROWED ? (
            <div className="card-muted">Currently borrowed. Status is controlled by the borrow and return flow.</div>
          ) : (
            <div className="eq-modal-row-2">
              <div className="field">
                <label htmlFor="eq-status">Item status</label>
                <select id="eq-status" className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
                  {statusOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {isReserve && <span className="field-hint">Unboxed items use Reserve instead of Available.</span>}
              </div>
              <div className="field">
                <label htmlFor="eq-duration-hh">Allowed duration (HH:MM:SS)</label>
                <div className={`eq-time-picker${errors.allowedDurationMinutes ? " invalid" : ""}`}>
                  <input
                    id="eq-duration-hh"
                    aria-label="Hours"
                    className="eq-time-seg mono"
                    inputMode="numeric"
                    maxLength={2}
                    value={durH}
                    onChange={(e) => setDurH(clampSegInput(e.target.value, 99))}
                    onBlur={() => setDurH((v) => pad2(Math.min(99, Number(v || 0))))}
                    onKeyDown={(e) => stepSeg(e, durH, 99, setDurH)}
                  />
                  <span className="eq-time-colon" aria-hidden="true">:</span>
                  <input
                    id="eq-duration-mm"
                    aria-label="Minutes"
                    className="eq-time-seg mono"
                    inputMode="numeric"
                    maxLength={2}
                    value={durM}
                    onChange={(e) => setDurM(clampSegInput(e.target.value, 59))}
                    onBlur={() => setDurM((v) => pad2(Math.min(59, Number(v || 0))))}
                    onKeyDown={(e) => stepSeg(e, durM, 59, setDurM)}
                  />
                  <span className="eq-time-colon" aria-hidden="true">:</span>
                  <input
                    id="eq-duration-ss"
                    aria-label="Seconds"
                    className="eq-time-seg mono"
                    inputMode="numeric"
                    maxLength={2}
                    value={durS}
                    onChange={(e) => setDurS(clampSegInput(e.target.value, 59))}
                    onBlur={() => setDurS((v) => pad2(Math.min(59, Number(v || 0))))}
                    onKeyDown={(e) => stepSeg(e, durS, 59, setDurS)}
                  />
                </div>
                {errors.allowedDurationMinutes ? (
                  <span className="field-error">{errors.allowedDurationMinutes}</span>
                ) : (
                  <span className="field-hint">Minimum 00:05:00</span>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="eq-modal-section">
          <div className="eq-modal-section-title mono">Hardware &amp; RFID · Auto-assigned</div>
          <div className="eq-modal-row-3">
            <div className="field">
              <label htmlFor="eq-device">Device ID</label>
              <input
                id="eq-device"
                className="input mono"
                value={deviceId || "Unassigned"}
                readOnly
                disabled
              />
            </div>
            <div className="field">
              <label htmlFor="eq-item-id">Item ID</label>
              <input
                id="eq-item-id"
                className="input mono"
                value={itemId}
                readOnly
                disabled
              />
            </div>
            <div className="field">
              <label htmlFor="eq-item-tag">Item tag UID</label>
              <input
                id="eq-item-tag"
                className="input mono"
                value={itemTagUid}
                readOnly
                disabled
              />
            </div>
          </div>
        </div>

        <div className="modal-actions eq-modal-footer">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Spinner sm light /> : editing ? "Save changes" : isReserve ? "Add item" : "Add box"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function nextFreeNumber(existing) {
  const used = new Set(existing.map((e) => e.boxNumber));
  let n = 1;
  while (used.has(n) && n <= MAX_BOXES) n++;
  return n <= MAX_BOXES ? n : 0;
}

function pad2(n) {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

function clampSegInput(raw, max) {
  const digits = raw.replace(/\D/g, "").slice(0, 2);
  if (!digits) return "";
  return Number(digits) > max ? pad2(max) : digits;
}

function stepSeg(e, value, max, setter) {
  if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
  e.preventDefault();
  const cur = Number(value || 0);
  const next = e.key === "ArrowUp" ? (cur >= max ? 0 : cur + 1) : cur <= 0 ? max : cur - 1;
  setter(pad2(next));
}

function nextItemSeq(existing) {
  let max = existing.length;
  for (const item of existing) {
    const match = /^ITEM-(\d+)$/i.exec(item.itemId || "");
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max + 1;
}
