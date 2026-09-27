import { useEffect, useState } from "react";
import { Modal, Spinner } from "../ui";
import { CATEGORIES, boxId } from "../../utils/validators";
import { imageFor } from "../../utils/equipmentImages";

/** Add or edit a SmartDock box. `existing` = all equipment docs (to check numbers). */
export default function EquipmentFormModal({ initial, existing, busy, onSubmit, onClose }) {
  const editing = Boolean(initial);
  const [name, setName] = useState(initial?.name || "");
  const [category, setCategory] = useState(initial?.category || CATEGORIES[0]);
  const [boxNumber, setBoxNumber] = useState(initial?.boxNumber || nextFreeNumber(existing));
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
    if (!CATEGORIES.includes(category)) e.category = "Choose a category.";
    const n = Number(boxNumber);
    if (!Number.isInteger(n) || n < 1 || n > 99) e.boxNumber = "Box number must be a whole number from 1 to 99.";
    else {
      const taken = existing.find((x) => x.boxNumber === n && x.id !== initial?.id);
      if (taken) e.boxNumber = `Box ${n} is already used by "${taken.name}".`;
      else if (!editing && existing.some((x) => x.id === boxId(n))) e.boxNumber = `Document ${boxId(n)} already exists.`;
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    onSubmit({ name: name.trim(), category, boxNumber: Number(boxNumber), imageFile, removeImage });
  };

  const preview = localPreview || (initial?.imageData && !removeImage ? initial.imageData : initial?.imageUrl && !removeImage ? initial.imageUrl : imageFor(name, category));

  return (
    <Modal
      title={editing ? `Edit ${initial.name}` : "Add a SmartDock box"}
      subtitle={editing ? `Document id ${initial.id} stays the same.` : "The document id becomes box_NN from the box number."}
      onClose={busy ? undefined : onClose}
    >
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="eq-name">Item name</label>
          <input id="eq-name" className={`input${errors.name ? " invalid" : ""}`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Epson LCD Projector" autoFocus />
          {errors.name && <span className="field-error">{errors.name}</span>}
        </div>
        <div className="field">
          <label htmlFor="eq-cat">Category</label>
          <select id="eq-cat" className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          {errors.category && <span className="field-error">{errors.category}</span>}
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
