import React, { useState } from "react";
import { apiUrl, authHeaders } from "../api/config.js";
import { checkUpload, compressImage } from "../api/images.js";
import "./FishPhoto.css";

// Fish photos are public, so a plain <img> can load (and cache) them.
// NOTE (speed): thumb = true asks for the small copy (about 128 px, a few KB;
// see backend/api/thumbnails.py) instead of the full photo (often 300-500 KB).
const photoUrl = (fish, thumb = false) =>
  fish?.id && (fish.has_photo ?? fish.hasPhoto)
    ? apiUrl(`/fish-species/${fish.id}/photo/?v=${encodeURIComponent(fish.updated_at || fish.photoVersion || "")}${thumb ? "&size=thumb" : ""}`)
    : "";

const initialsOf = (fish) => String(fish?.name || "?").slice(0, 2).toUpperCase();

// Small square picture of a fish, or its initials when there is no photo.
export function FishThumb({ fish, size = 40 }) {
  // NOTE: up to 64 px the 128 px thumbnail is sharp (2x for HD screens).
  const url = photoUrl(fish, size <= 64);
  const [failed, setFailed] = useState("");
  const style = {
    width: size, height: size, flex: `0 0 ${size}px`, borderRadius: 10, overflow: "hidden",
    display: "grid", placeItems: "center", background: "#e0f2f4", color: "#0e7c86",
    fontWeight: 700, fontSize: Math.round(size * 0.34),
  };
  return (
    <span style={style} aria-hidden="true">
      {url && failed !== url
        ? <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} style={{ width: "100%", height: "100%", objectFit: "contain", background: "#ffffff" }} />
        : initialsOf(fish)}
    </span>
  );
}

// Large picture for a details window.
export function FishPicture({ fish, alt, emptyText = "No photo yet. An LGU Officer or Administrator can add one in Fish Species." }) {
  const url = photoUrl(fish);
  if (!url) return <div className="fish-picture fish-picture-empty">{emptyText}</div>;
  return (
    <figure className="fish-picture-figure">
      <div className="fish-picture">
        <img src={url} alt={alt || fish.name} />
      </div>
      {fish.photo_credit && <figcaption className="fish-credit">Photo: {fish.photo_credit}</figcaption>}
    </figure>
  );
}

/**
 * Choose a fish from a dropdown; the chosen fish's photo, name and
 * scientific name appear in a separate box on the right.
 *
 * species: [{ id, name, has_photo, updated_at, scientific_name, photo_credit }]
 * myFish:  ids of fish the vendor sells (marked with ★ and listed first by the caller)
 */
export function FishPicker({ species, value, onChange, myFish = [], disabled = false, labels = {}, id, preview = true }) {
  // A choice may stand for several spellings of one fish (fish.ids).
  const holds = (fish, v) => String(fish.id) === String(v) || (fish.ids || []).includes(String(v));
  const selected = species.find((fish) => holds(fish, value));
  if (!species.length) return <div className="locked-field">{labels.empty || "No fish species registered"}</div>;
  const select = (
    <select
      id={id}
      className="fish-picker-select"
      value={selected ? String(selected.id) : value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      aria-label={labels.group || "Fish species"}
    >
      {species.map((fish) => (
        <option key={fish.id} value={String(fish.id)}>
          {myFish.includes(String(fish.id)) || (fish.ids || []).some((x) => myFish.includes(x)) ? "★ " : ""}{fish.label || fish.name}
        </option>
      ))}
    </select>
  );
  if (!preview) return select;
  return (
    <div className="fish-picker-box">
      <div className="fish-picker">
        {select}
        {selected && <FishPreview fish={selected} myFish={myFish} labels={labels} />}
      </div>
    </div>
  );
}

// The chosen fish: its photo in one box and its name and details in another.
export function FishPreview({ fish, myFish = [], labels = {}, className = "" }) {
  if (!fish) return null;
  const url = photoUrl(fish);
  return (
    <div className={`fish-preview ${className}`}>
      <div className="fish-preview-photo">
        {url ? <img src={url} alt={fish.name} /> : <span>{labels.noPhoto || "No photo yet"}</span>}
      </div>
      <div className="fish-preview-info">
        <strong>{fish.name}</strong>
        {fish.scientific_name && <em>{fish.scientific_name}</em>}
        {myFish.includes(String(fish.id)) && <span className="badge success">{labels.yours || "Your fish"}</span>}
        {fish.photo_credit && url && <small className="fish-credit">{labels.credit || "Photo"}: {fish.photo_credit}</small>}
      </div>
    </div>
  );
}

// Upload (or replace) a species photo. Returns the updated species.
export async function uploadSpeciesPhoto(speciesId, file) {
  const ready = await compressImage(file);
  const problem = checkUpload(ready, { image: true });
  if (problem) throw new Error(problem);
  const body = new FormData();
  body.append("photo", ready);
  const response = await fetch(apiUrl(`/fish-species/${speciesId}/`), { method: "PATCH", headers: authHeaders(), body });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data && typeof data === "object" ? Object.values(data).flat().map(String).join(" ") : "";
    throw new Error(message || `Photo upload failed (HTTP ${response.status}).`);
  }
  return data;
}

// Photo picker for the species form: shows the current photo and the chosen file.
export function FishPhotoInput({ fish, file, onChange, credit, onCreditChange }) {
  const [error, setError] = useState("");
  return (
    <div className="form-group">
      <label>Photo</label>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {fish && !file && <FishThumb fish={fish} size={56} />}
        <input
          type="file"
          accept=".jpg,.jpeg,.png"
          onChange={(event) => {
            const chosen = event.target.files?.[0] || null;
            const problem = chosen && !/\.(jpe?g|png)$/i.test(chosen.name) ? "Only JPG or PNG photos are allowed." : "";
            setError(problem);
            onChange(problem ? null : chosen);
          }}
        />
      </div>
      <small style={{ display: "block", marginTop: 4, color: error ? "#b42318" : "#667085", fontSize: 12 }}>
        {error || "A clear photo of the whole fish helps vendors recognise it. JPG or PNG; large photos are reduced automatically."}
      </small>
      {onCreditChange && (
        <input
          type="text"
          maxLength={200}
          value={credit || ""}
          onChange={(event) => onCreditChange(event.target.value)}
          placeholder="Photo credit, e.g. “Juan Dela Cruz, CC BY-SA 4.0, Wikimedia Commons” or “AquaTimbang team”"
          style={{ marginTop: 8, width: "100%" }}
        />
      )}
    </div>
  );
}

/**
 * Photo panel for the left side of the wide species form: a large square
 * preview (the chosen file, the current photo, or the fish's initials), a
 * button to choose a photo, and the photo credit.
 */
export function FishPhotoPanel({ fish, name, file, onChange, credit, onCreditChange }) {
  const [error, setError] = useState("");
  const [failed, setFailed] = useState("");
  const [preview, setPreview] = useState("");
  React.useEffect(() => {
    if (!file) { setPreview(""); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const current = photoUrl(fish);
  const shown = preview || (current && failed !== current ? current : "");
  const inputId = `fish-photo-${fish?.id || "new"}`;
  return (
    <div className="fish-photo-panel">
      <div className={`fish-photo-frame${shown ? " has-photo" : ""}`}>
        {shown
          ? (
            <a href={shown} target="_blank" rel="noopener noreferrer" title="Open the full photo">
              <img src={shown} alt={name || fish?.name || "Fish photo"} onError={() => !preview && setFailed(current)} />
            </a>
          )
          : (name || fish?.name)
            ? <span>{initialsOf({ name: name || fish?.name })}</span>
            : <span className="fish-photo-empty"><b aria-hidden="true">🐟</b>No photo yet</span>}
      </div>
      <div className="fish-photo-actions">
        <label htmlFor={inputId} className="secondary-btn fish-photo-choose">{shown ? "Change photo" : "Choose photo"}</label>
        {file && <button type="button" className="text-btn" onClick={() => { onChange(null); setError(""); }}>Undo</button>}
        <input id={inputId} type="file" accept=".jpg,.jpeg,.png" hidden
          onChange={(event) => {
            const chosen = event.target.files?.[0] || null;
            const problem = chosen && !/\.(jpe?g|png)$/i.test(chosen.name) ? "Only JPG or PNG photos are allowed." : "";
            setError(problem);
            onChange(problem ? null : chosen);
            event.target.value = "";
          }} />
      </div>
      {file && <small className="fish-photo-file">{file.name}</small>}
      <small className={`fish-photo-help${error ? " is-error" : ""}`}>
        {error || "A clear photo of the whole fish helps vendors recognise it. JPG or PNG; large photos are reduced automatically."}
      </small>
      {onCreditChange && (
        <div className="form-group" style={{ marginTop: 12, marginBottom: 0 }}>
          <label htmlFor={`${inputId}-credit`}>Photo credit <span className="optional">(optional)</span></label>
          <input id={`${inputId}-credit`} type="text" maxLength={200} value={credit || ""}
            onChange={(event) => onCreditChange(event.target.value)} placeholder="e.g. Juan Dela Cruz, CC BY-SA 4.0" />
        </div>
      )}
    </div>
  );
}

// The whole photo in its own shape (click for full size), or "No photo yet".
export function FishPhotoView({ fish }) {
  const url = photoUrl(fish);
  const [failed, setFailed] = useState("");
  const shown = url && failed !== url ? url : "";
  return (
    <div className={`fish-photo-frame${shown ? " has-photo" : ""}`}>
      {shown ? (
        <a href={shown} target="_blank" rel="noopener noreferrer" title="Open the full photo">
          <img src={shown} alt={fish?.name || "Fish photo"} onError={() => setFailed(url)} />
        </a>
      ) : (
        <span className="fish-photo-empty"><b aria-hidden="true">🐟</b>No photo yet</span>
      )}
    </div>
  );
}
