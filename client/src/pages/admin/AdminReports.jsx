import { useEffect, useState } from "react";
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

  async function handleCorrect(reportId, newType) {
    try {
      const res = await api.put(`/admin/reports/${reportId}/correct`, { wasteType: newType });
      setReports((prev) => prev.map((r) => (r._id === reportId ? res.data.report : r)));
    } catch (err) {
      alert(err.response?.data?.message || "Failed to correct label");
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
                    alt=""
                    style={{
                      width: 48,
                      height: 48,
                      objectFit: "cover",
                      borderRadius: 4
                    }}
                  />
                </td>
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
    </div>
  );
}
