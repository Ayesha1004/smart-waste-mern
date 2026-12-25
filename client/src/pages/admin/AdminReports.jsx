import { useEffect, useState, useRef } from "react";
import api, { assetUrl } from "../../services/api";

const STATUSES = ["Pending", "InProgress", "Completed"];
const WASTE_TYPES = ["cardboard", "glass", "metal", "paper", "plastic", "trash"];
const REPORT_STATUSES = [
  "Pending",
  "InProgress",
  "Completed",
];

export default function AdminReports() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [cityInput, setCityInput] = useState(""); // what's typed; `city` below is the debounced value
  const [filters, setFilters] = useState({ city: "", status: "", wasteType: "", needsReview: false });

  const [selectedReport, setSelectedReport] = useState(null);
  const [selectedLabels, setSelectedLabels] = useState([]);
  const [saving, setSaving] = useState(false);

  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (selectedReport && !dialog.open) {
      dialog.showModal();
    } else if (!selectedReport && dialog.open) {
      dialog.close();
    }
  }, [selectedReport]);

function openReport(report) {
  setSelectedReport(report);

  setSelectedLabels(
    Array.isArray(report.wasteTypes)
      ? report.wasteTypes.map(item => item.label)
      : report.wasteType
        ? [report.wasteType]
        : []
  );
}

function toggleLabel(label) {
  setSelectedLabels(prev =>
    prev.includes(label)
      ? prev.filter(item => item !== label)
      : [...prev, label]
  );
}

  // Debounce only the free-text field; selects/checkbox apply immediately
  useEffect(() => {
    const t = setTimeout(() => {
      const city = cityInput.trim();
      setFilters((prev) => (prev.city === city ? prev : { ...prev, city }));
    }, 300);
    return () => clearTimeout(t);
  }, [cityInput]);

  // Fetch whenever the applied filters change. The `cancelled` flag drops
  // responses from superseded requests (and from an unmounted component).
  useEffect(() => {
    let cancelled = false;
    async function loadReports() {
      setLoading(true);
      try {
        const params = {};
        if (filters.city) params.city = filters.city;
        if (filters.status) params.status = filters.status;
        if (filters.wasteType) params.wasteType = filters.wasteType;
        if (filters.needsReview) params.needsReview = "true";
        const res = await api.get("/admin/reports", { params });
        if (cancelled) return;
        setReports(res.data.reports);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err.response?.data?.message || "Failed to load reports");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadReports();
    return () => {
      cancelled = true;
    };
  }, [filters]);

  function updateFilter(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function clearFilters() {
    setCityInput("");
    setFilters({ city: "", status: "", wasteType: "", needsReview: false });
  }

  const hasFilters = filters.city || filters.status || filters.wasteType || filters.needsReview;

  async function handleCorrect() {
  if (!selectedReport || selectedLabels.length === 0) {
    return;
  }

  setSaving(true);

  try {
    const reportId = selectedReport._id;

    const res = await api.put(
      `/admin/reports/${reportId}/correct`,
      {
        wasteTypes: selectedLabels
      }
    );

    setReports(prev =>
      prev.map(r =>
        r._id === reportId
          ? {
              ...r,
              ...res.data.report,
              userId: r.userId
            }
          : r
      ).filter(r =>
        (!filters.needsReview || r.needsReview) &&
        (
          !filters.wasteType ||
          r.wasteType === filters.wasteType ||
          r.wasteTypes?.some(
            item => item.label === filters.wasteType
          )
        )
      )
    );

    setSelectedReport(null);

  } catch (err) {
    alert(
      err.response?.data?.message ||
      "Failed to correct labels"
    );
  } finally {
    setSaving(false);
  }
}

  async function handleStatusChange(reportId, newStatus) {
  try {
    const res = await api.put(
      `/admin/reports/${reportId}/status`,
      { status: newStatus }
    );

    setReports((prev) =>
      prev.map((r) =>
        r._id === reportId
          ? { ...r, status: res.data.report.status }
          : r
      )
    );
  } catch (err) {
    alert(
      err.response?.data?.message ||
      "Failed to update report status"
    );
  }
}

  async function handleDelete(reportId) {
    if (!window.confirm("Delete this report permanently?")) return;
    try {
      await api.delete(`/admin/reports/${reportId}`);
      setReports((prev) => prev.filter((r) => r._id !== reportId));
    } catch (err) {
      alert(err.response?.data?.message || "Failed to delete report");
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <h2>Manage Reports</h2>
        <p>{reports.length} report{reports.length !== 1 ? "s" : ""}{hasFilters ? " matching filters" : ""}</p>
      </div>

      <div className="route-filter-bar">
        <input
          type="text"
          placeholder="Filter by city"
          value={cityInput}
          onChange={(e) => setCityInput(e.target.value)}
        />
        <select value={filters.status} onChange={(e) => updateFilter("status", e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={filters.wasteType} onChange={(e) => updateFilter("wasteType", e.target.value)}>
          <option value="">All waste types</option>
          {WASTE_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <label style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
          <input
            type="checkbox"
            checked={filters.needsReview}
            onChange={(e) => updateFilter("needsReview", e.target.checked)}
          />
          Flagged only
        </label>
        {hasFilters && (
          <button onClick={clearFilters}>Clear</button>
        )}
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <p className="page-loading">Loading...</p>
      ) : (
        <table className="admin-table">
          <thead>
            <tr>
              <th></th>
              <th>Reporter</th>
              <th>City</th>
              <th>Waste Type</th>
              <th>Confidence</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={r._id}>
                <td className="cell-thumb">
                  <img
                    src={assetUrl(r.imageUrl)}
                    alt="Reported waste"
                    title="Click to enlarge image"
                    style={{
                      width: 48,
                      height: 48,
                      objectFit: "cover",
                      borderRadius: 4,
                      cursor: "zoom-in"
                    }}
                    onClick={() => openReport(r)}
                  />
                </td>
<<<<<<< HEAD
                <td className="mono">{r.userId?.fullName || "Unknown"}</td>
                <td className="mono">{r.city}</td>
                <td>
                  <div style={{ textTransform: "capitalize" }}>
                  {Array.isArray(r.wasteTypes)
                    ? r.wasteTypes.length > 0
                      ? r.wasteTypes.map(item => item.label).join(", ")
                      : "No categories detected"
                    : r.wasteType}
                </div>

                <button
                  type="button"
                  onClick={() => openReport(r)}
                  style={{ marginTop: "6px" }}
                >
                  View / Verify
                </button>
                  {r.needsReview && <span className="needs-review-tag"> · flagged</span>}
                  {r.wasLabelCorrected && <span className="hint-success"> · corrected</span>}
                </td>
                <td className="mono">
                  {r.wasLabelCorrected
                    ? "Verified"
                    : r.wasteTypes?.length === 0
                      ? "Needs review"
                      : Number.isFinite(r.aiConfidence)
                        ? `${(r.aiConfidence * 100).toFixed(0)}%`
                        : "—"}
                </td>
                <td>
                <select
                  value={r.status}
                  onChange={(e) =>
                    handleStatusChange(r._id, e.target.value)
                  }
                  className="role-pill-select"
                >
                  {REPORT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status === "InProgress" ? "In Progress" : status}
                    </option>
                  ))}
                </select>
              </td>
                <td>
=======
                <td data-label="Reporter" className="mono">{r.userId?.fullName || "Unknown"}</td>
                <td data-label="City" className="mono">{r.city}</td>
                <td data-label="Waste type">
                  <select
                    value={r.wasteType}
                    onChange={(e) => handleCorrect(r._id, e.target.value)}
                    className="role-pill-select"
                  >
                    {WASTE_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                  {r.needsReview && <span className="needs-review-tag"> · flagged</span>}
                  {r.wasLabelCorrected && <span className="hint-success"> · corrected</span>}
                </td>
                <td data-label="Confidence" className="mono">{(r.aiConfidence * 100).toFixed(0)}%</td>
                <td data-label="Status">
  <select
    value={r.status}
    onChange={(e) =>
      handleStatusChange(r._id, e.target.value)
    }
    className="role-pill-select"
  >
    {REPORT_STATUSES.map((status) => (
      <option key={status} value={status}>
        {status === "InProgress" ? "In Progress" : status}
      </option>
    ))}
  </select>
</td>
                <td className="cell-actions">
>>>>>>> origin/improve-responsive-ui
                  <button onClick={() => handleDelete(r._id)} className="btn-danger">Delete</button>
                </td>
              </tr>
            ))}
            {reports.length === 0 && (
              <tr>
                <td colSpan={7} className="admin-table-empty">{hasFilters ? "No reports match these filters." : "No reports yet."}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="inspect-report-title"
        onClose={() => setSelectedReport(null)}
        onCancel={(e) => {
          if (saving) e.preventDefault();
        }}
        style={{
          width: "min(900px, 95vw)",
          maxHeight: "90vh",
          overflowY: "auto",
          padding: "24px",
          border: "none",
          borderRadius: "12px",
          boxSizing: "border-box",
        }}
      >
        {selectedReport && (
          <>
            <h2 id="inspect-report-title">Inspect Waste Report</h2>

            <img
              src={assetUrl(selectedReport.imageUrl)}
              alt="Full-size reported waste"
              style={{
                width: "100%",
                maxHeight: "55vh",
                objectFit: "contain",
                borderRadius: "8px",
              }}
            />

            <a
              href={assetUrl(selectedReport.imageUrl)}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open original image
            </a>

            <h3>Verify Waste Categories</h3>
            <p>Select all materials visible in the image.</p>

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
              gap: "12px",
            }}>
              {WASTE_TYPES.map(type => {
                const prediction = selectedReport.wasteTypes?.find(
                  item => item.label === type
                );
                const confidence = prediction?.confidence ??
                  (!Array.isArray(selectedReport.wasteTypes) &&
                    selectedReport.wasteType === type
                    ? selectedReport.aiConfidence
                    : null);

                return (
                  <label
                    key={type}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      textTransform: "capitalize",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedLabels.includes(type)}
                      disabled={saving}
                      onChange={() => toggleLabel(type)}
                    />
                    {type}
                    {!selectedReport.wasLabelCorrected &&
                      Number.isFinite(confidence) &&
                      ` (${(confidence * 100).toFixed(1)}%)`}
                  </label>
                );
              })}
            </div>

            {selectedLabels.length === 0 && (
              <p className="hint-text">
                Select at least one category to confirm, or close to leave
                this report unchanged.
              </p>
            )}

            <div style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              marginTop: "20px",
            }}>
              <button
                type="button"
                onClick={handleCorrect}
                disabled={saving || selectedLabels.length === 0}
              >
                {saving ? "Saving..." : "Confirm Categories"}
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => setSelectedReport(null)}
              >
                Close
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}

