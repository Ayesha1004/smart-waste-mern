import { useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import MapPicker from "../components/MapPicker";

export default function UploadTrash() {
  const navigate = useNavigate();

  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [description, setDescription] = useState("");
  const [position, setPosition] = useState(null); // [lat, lng]
  const [hasGpsData, setHasGpsData] = useState(false);
  const [checkingLocation, setCheckingLocation] = useState(false);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null); // classification result shown after submit

  async function handleFileChange(e) {
    const selected = e.target.files[0];
    if (!selected) return;

    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    setResult(null);
    setError(null);
    setPosition(null);

    // Immediately check for EXIF GPS data so the pin can auto-place
    // before the user even fills in a description
    setCheckingLocation(true);
    try {
      const formData = new FormData();
      formData.append("image", selected);
      const res = await api.post("/trashreport/extract-coordinates", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (res.data.hasCoordinates) {
        setPosition([res.data.latitude, res.data.longitude]);
        setHasGpsData(true);
      } else {
        setHasGpsData(false); // no GPS in photo — user must click the map to place a pin
      }
    } catch (err) {
      console.warn("Coordinate extraction failed, falling back to manual pin:", err);
      setHasGpsData(false);
    } finally {
      setCheckingLocation(false);
    }
  }

  function handleMapClick(newPosition) {
    setPosition(newPosition);
    setHasGpsData(false); // any manual click overrides auto-detected GPS as the source of truth
  }

  function handleUseMyLocation() {
    if (!navigator.geolocation) {
      return setError("Your device does not support location. Tap the map to drop a pin instead.");
    }
    setError(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosition([pos.coords.latitude, pos.coords.longitude]);
        setHasGpsData(false); // device location, not photo EXIF
        setLocating(false);
      },
      () => {
        setError("Could not get your location. Allow location access, or tap the map to drop a pin.");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    if (!file) return setError("Please select a photo");
    if (!position) return setError("Please set a location — click the map to place a pin");

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      formData.append("description", description);
      formData.append("latitude", position[0]);
      formData.append("longitude", position[1]);
      formData.append("hasGpsData", hasGpsData);

      const res = await api.post("/trashreport/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setResult(res.data.classification);
    } catch (err) {
      setError(err.response?.data?.message || "Submission failed");
    } finally {
      setSubmitting(false);
    }
  }

  const locationStatus = checkingLocation
    ? { tone: "info", text: "Checking photo for location data..." }
    : position
      ? { tone: "ok", text: hasGpsData ? "Location detected from your photo" : "Pin placed — tap the map to adjust it" }
      : { tone: "warn", text: file ? "No location in this photo — tap the map or use your location" : "Tap the map to drop a pin" };

  return (
    <div className="page page--wide">
      <div className="page-header">
        <h2>Report trash</h2>
        <p>Add a photo, confirm where it is, and we will classify the waste for you.</p>
      </div>

      {/* The fields below attach to this form through the form attribute, so the map's own search form is not nested inside it */}
      <form id="upload-form" onSubmit={handleSubmit} />

      <div className="upload-grid">
        <section className="upload-card upload-card--photo">
          <h3><span className="step-num">1</span> Photo</h3>

          <label className={`photo-drop ${previewUrl ? "photo-drop--filled" : ""}`}>
            <input
              form="upload-form"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
            />
            {previewUrl ? (
              <>
                <img src={previewUrl} alt="Preview" className="upload-preview" />
                <span className="photo-drop-change">Change photo</span>
              </>
            ) : (
              <span className="photo-drop-empty">
                <svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                <strong>Take a photo or choose one</strong>
                <small>JPG, PNG or WebP</small>
              </span>
            )}
          </label>
        </section>

        <section className="upload-card upload-card--map">
          <h3><span className="step-num">2</span> Location</h3>
          <p className={`location-chip location-chip--${locationStatus.tone}`}>{locationStatus.text}</p>

          <button type="button" className="btn-secondary" onClick={handleUseMyLocation} disabled={locating}>
            {locating ? "Finding you..." : "Use my current location"}
          </button>

          <MapPicker position={position} onChange={handleMapClick} interactive={true} />
        </section>

        <section className="upload-card upload-card--details">
          <h3><span className="step-num">3</span> Details</h3>

          <div className="form-group">
            <label htmlFor="description">Description (optional)</label>
            <textarea
              id="description"
              form="upload-form"
              rows={3}
              placeholder="e.g. Mixed rubbish dumped next to the park gate"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {error && <div className="alert-error" role="alert">{error}</div>}

          <button type="submit" form="upload-form" disabled={submitting || !!result}>
            {submitting ? "Submitting..." : result ? "Report submitted" : "Submit report"}
          </button>

          {result && (
            <div className={`result-card ${result.needsReview ? "result-card--review" : ""}`} role="status">
              <div className="result-card-label">Detected waste type</div>
              <div className="result-card-type">{result.wasteType}</div>
              <div className="result-card-meta">Confidence {(result.confidence * 100).toFixed(1)}%</div>
              {result.needsReview && (
                <p>Low confidence — this report has been flagged for manual review.</p>
              )}
              <button type="button" onClick={() => navigate("/my-reports")} className="result-card-link">
                View my reports →
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
