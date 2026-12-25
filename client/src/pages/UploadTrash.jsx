import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { Camera } from "@capacitor/camera";
import { Geolocation } from "@capacitor/geolocation";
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

  // On Android the system camera is launched through the Camera plugin; a plain
  // <input type="file"> there can get the app killed while the camera is open
  async function pickNative(source) {
    setError(null);
    try {
      const media =
        source === "camera"
          ? await Camera.takePhoto({ quality: 80, targetWidth: 1600, targetHeight: 1600 })
          : (await Camera.chooseFromGallery({ mediaType: 0, allowMultipleSelection: false, limit: 1 })).results[0];
      if (!media?.webPath) return;
      const blob = await (await fetch(media.webPath)).blob();
      await handleSelectedFile(new File([blob], `photo-${Date.now()}.jpg`, { type: blob.type || "image/jpeg" }));
    } catch (err) {
      console.warn("Photo selection cancelled or failed:", err);
    }
  }

  function handleFileChange(e) {
    const selected = e.target.files[0];
    if (selected) handleSelectedFile(selected);
  }

  async function handleSelectedFile(selected) {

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

  async function handleUseMyLocation() {
    setError(null);
    setLocating(true);
    try {
      const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 10000 });
      setPosition([pos.coords.latitude, pos.coords.longitude]);
      setHasGpsData(false); // device location, not photo EXIF
    } catch {
      setError("Could not get your location. Allow location access, or tap the map to drop a pin.");
    } finally {
      setLocating(false);
    }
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

          {Capacitor.isNativePlatform() ? (
            <div className={`photo-drop ${previewUrl ? "photo-drop--filled" : ""}`}>
              {previewUrl && <img src={previewUrl} alt="Preview" className="upload-preview" />}
              <button type="button" className="btn-secondary" onClick={() => pickNative("camera")}>
                Take a photo
              </button>
              <button type="button" className="btn-secondary" onClick={() => pickNative("gallery")}>
                Choose from gallery
              </button>
            </div>
          ) : (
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
          )}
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
<<<<<<< HEAD
  <div className={result.needsReview ? "alert-warning" : "alert"}>
    <strong>
      {result.needsReview
        ? "Classification requires review"
        : "Detected Waste Types"}
    </strong>

    <ul>
      {(result.wasteTypes ?? [{
        label: result.wasteType,
        confidence: result.confidence
      }]).map((item) => (
        <li key={item.label}>
          <span style={{ textTransform: "capitalize" }}>
            {item.label}
          </span>

          {Number.isFinite(item.confidence) && (
            <> — {(item.confidence * 100).toFixed(1)}%</>
          )}
        </li>
      ))}
    </ul>

    {result.wasteTypes?.length === 0 && (
      <p>No waste categories passed their thresholds.</p>
    )}

    {result.needsReview && (
      <p>
        This report has been flagged for manual review.
      </p>
    )}

    <button
      type="button"
      onClick={() => navigate("/my-reports")}
      className="link-button"
    >
      View My Reports →
    </button>
  </div>
)}
        </form>

        <MapPicker position={position} onChange={handleMapClick} interactive={true} />
=======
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
>>>>>>> origin/improve-responsive-ui
      </div>
    </div>
  );
}
