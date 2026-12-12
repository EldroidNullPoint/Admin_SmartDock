import { useEffect, useMemo, useState } from "react";
import { Modal, Spinner } from "../ui";
import { boxId } from "../../utils/validators";
import { EQUIPMENT_PLACEHOLDER_IMAGE } from "../../config/site";
import { EQUIPMENT_STATUS, EQUIPMENT_STATUS_OPTIONS } from "../../config/operations";

/** Add or edit a SmartDock box. `existing` = all equipment docs (to check numbers). */
export default function EquipmentFormModal({ initial, existing, busy, onSubmit, onClose }) {
  const editing = Boolean(initial);
  const categories = useMemo(
    () => [...new Set(existing.map((e) => e.category).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [existing],
  );
  const [name, setName] = useState(initial?.name || "");
  const [category, setCategory] = useState(initial?.category || categories[0] || "");
  const [boxNumber, setBoxNumber] = useState(initial?.boxNumber || nextFreeNumber(existing));
  const [status, setStatus] = useState(
    initial?.status === EQUIPMENT_STATUS.BORROWED
      ? EQUIPMENT_STATUS.AVAILABLE
      : initial?.status || EQUIPMENT_STATUS.AVAILABLE,
  );
  const [allowedDurationMinutes, setAllowedDurationMinutes] = useState(initial?.allowedDurationMinutes || 0);
  const [deviceId, setDeviceId] = useState(initial?.deviceId || "");
  const [itemId, setItemId] = useState(initial?.itemId || "");
  const [itemTagUid, setItemTagUid] = useState(initial?.itemTagUid || "");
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
    if (!Number.isInteger(n) || n < 1 || n > 99) e.boxNumber = "Box number must be a whole number from 1 to 99.";
    else {
      const taken = existing.find((x) => x.boxNumber === n && x.id !== initial?.id);
      if (taken) e.boxNumber = `Box ${n} is already used by "${taken.name}".`;
      else if (!editing && existing.some((x) => x.id === boxId(n))) e.boxNumber = `Document ${boxId(n)} already exists.`;
    }
    const duration = Number(allowedDurationMinutes);
    if (!Number.isFinite(duration) || duration < 0 || (duration > 0 && duration < 15) || duration > 480) {
      e.allowedDurationMinutes = "Use 0 to follow the shared policy, or 15–480 minutes.";
    }
    if ((deviceId || "").trim().length > 64) e.deviceId = "Keep the device id under 64 characters.";
    if ((itemId || "").trim().length > 64) e.itemId = "Keep the item id under 64 characters.";
    if ((itemTagUid || "").trim().length > 64) e.itemTagUid = "Keep the item tag under 64 characters.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    onSubmit({
      name: name.trim(),
      category: category.trim(),
      boxNumber: Number(boxNumber),
      status,
      allowedDurationMinutes: Number(allowedDurationMinutes) || 0,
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

  return (
    <Modal
      title={editing ? `Edit ${initial.name}` : "Add a SmartDock box"}
      subtitle={editing ? `Document id ${initial.id} stays the same.` : "The document id becomes box_NN from the box number."}
      onClose={busy ? undefined : onClose}
    >
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="eq-name">Item name</label>
          <input id="eq-name" className={`input${errors.name ? " invalid" : ""}`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Item name" autoFocus />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </div>
        <div className="field">
          <label htmlFor="eq-cat">Category</label>
          <input
            id="eq-cat"
            className={`input${errors.category ? " invalid" : ""}`}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            list="equipment-categories"
            placeholder="Category name"
          />
          <datalist id="equipment-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          {errors.category ? (
            <span className="field-error">{errors.category}</span>
          ) : (
            <span className="field-hint">Use an existing category or type a new one.</span>
          )}
        </div>
        <div className="field">
          <label htmlFor="eq-box">Box number</label>
          <input id="eq-box" className={`input${errors.boxNumber ? " invalid" : ""}`} type="number" min={1} max={99} value={boxNumber} onChange={(e) => setBoxNumber(e.target.value)} />
          {errors.boxNumber ? (
            <span className="field-error">{errors.boxNumber}</span>
          ) : (
            <span className="field-hint">Position in the tower, counted from the top.</span>
          )}
        </div>
        {initial?.status === EQUIPMENT_STATUS.BORROWED ? (
          <div className="field">
            <label>Box status</label>
            <div className="card-muted">Currently borrowed. Status is controlled by the borrow and return flow.</div>
          </div>
        ) : (
          <div className="grid-2" style={{ gap: 12, gridTemplateColumns: "1fr 1fr" }}>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="eq-status">Box status</label>
              <select id="eq-status" className="select" value={status} onChange={(e) => setStatus(e.target.value)}>
                {EQUIPMENT_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="eq-duration">Allowed duration (minutes)</label>
              <input
                id="eq-duration"
                className={`input${errors.allowedDurationMinutes ? " invalid" : ""}`}
                type="number"
                min={0}
                max={480}
                value={allowedDurationMinutes}
                onChange={(e) => setAllowedDurationMinutes(e.target.value)}
              />
              {errors.allowedDurationMinutes ? (
                <span className="field-error">{errors.allowedDurationMinutes}</span>
              ) : (
                <span className="field-hint">0 uses the shared borrowing policy.</span>
              )}
            </div>
          </div>
        )}
        <div className="field">
          <label htmlFor="eq-device">Assigned device id</label>
          <input
            id="eq-device"
            className={`input${errors.deviceId ? " invalid" : ""}`}
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            placeholder="tower-01"
          />
          {errors.deviceId ? (
            <span className="field-error">{errors.deviceId}</span>
          ) : (
            <span className="field-hint">Links this box to its ESP32 heartbeat in the devices collection.</span>
          )}
        </div>
        <div className="grid-2" style={{ gap: 12, gridTemplateColumns: "1fr 1fr" }}>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="eq-item-id">Item ID</label>
            <input
              id="eq-item-id"
              className={`input${errors.itemId ? " invalid" : ""}`}
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              placeholder="ITEM-0001"
            />
            {errors.itemId ? <span className="field-error">{errors.itemId}</span> : <span className="field-hint">Optional unique item identifier.</span>}
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="eq-item-tag">Item tag UID</label>
            <input
              id="eq-item-tag"
              className={`input mono${errors.itemTagUid ? " invalid" : ""}`}
              value={itemTagUid}
              onChange={(e) => setItemTagUid(e.target.value)}
              placeholder="Per-item RFID / QR payload"
            />
            {errors.itemTagUid ? <span className="field-error">{errors.itemTagUid}</span> : <span className="field-hint">Used when item-level identification is enabled.</span>}
          </div>
        </div>
        <div className="field">
          <label htmlFor="eq-image">Equipment photo</label>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <img
              src={preview}
              alt={name ? `${name} preview` : "Equipment photo preview"}
              style={{ width: 84, height: 84, borderRadius: 6, objectFit: "cover", flex: "0 0 auto" }}
            />
            <div style={{ minWidth: 0 }}>
              <input
                id="eq-image"
                className="input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={(event) => {
                  setImageFile(event.target.files?.[0] || null);
                  setRemoveImage(false);
                  event.target.value = "";
                }}
              />
              <span className="field-hint">Compressed before saving; maximum image size 200 KB.</span>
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
                  Use default photo
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Spinner sm light /> : editing ? "Save changes" : "Add box"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function nextFreeNumber(existing) {
  const used = new Set(existing.map((e) => e.boxNumber));
  let n = 1;
  while (used.has(n)) n++;
  return n;
}
