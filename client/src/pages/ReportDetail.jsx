import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import api, { assetUrl } from "../services/api";
import MapPicker from "../components/MapPicker";

export default function ReportDetail() {
  const { id } = useParams();
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .get(`/trashreport/${id}`)
      .then((res) => setReport(res.data.report))
      .catch((err) => setError(err.response?.data?.message || "Could not load report"))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="page-loading">Loading...</div>;
  if (error) return <div className="page"><div className="alert-error">{error}</div></div>;
  if (!report) return null;
  const labels = report.wasteTypes ?? [
  {
    label: report.wasteType,
    confidence: report.wasLabelCorrected
      ? null
      : report.aiConfidence,
  },
];

  const confidence = report.aiConfidence * 100;

  return (
    <div className="page page--wide">
      <Link to="/my-reports" className="back-link">← Back to My Reports</Link>

      <div className="page-header page-header--row detail-header">
        <div>
          <h2>{report.description || `Reported: ${report.wasteType}`}</h2>
          <p>
            {new Date(report.reportedAt).toLocaleDateString()}
            {report.city && ` · ${report.city}`}
          </p>
        </div>
        <span className={`status-badge status-badge--${report.status.toLowerCase()}`}>
          {report.status}
        </span>
<<<<<<< HEAD
        <div className="mono">
  <strong>
    {report.wasLabelCorrected
      ? "Verified Waste Types:"
      : "Predicted Waste Types:"}
  </strong>

  {labels.length === 0 ? (
    <p>No categories detected</p>
  ) : (
    <ul>
      {labels.map((item) => (
        <li key={item.label}>
          <span style={{ textTransform: "capitalize" }}>
            {item.label}
          </span>

          {!report.wasLabelCorrected &&
            Number.isFinite(item.confidence) && (
              <> — {(item.confidence * 100).toFixed(1)}%</>
            )}
        </li>
      ))}
    </ul>
  )}
</div>
        <span className="mono">Reported: {new Date(report.reportedAt).toLocaleDateString()}</span>
=======
>>>>>>> origin/improve-responsive-ui
      </div>

      {report.needsReview && (
        <div className="alert-warning">This classification requires manual verification.</div>
      )}

      <div className="detail-stats">
        <div className="detail-stat">
          <div className="detail-stat-label">Waste type</div>
          <div className="detail-stat-value detail-stat-value--cap">{report.wasteType}</div>
        </div>
        <div className="detail-stat">
          <div className="detail-stat-label">AI confidence</div>
          <div className="detail-stat-value">{confidence.toFixed(1)}%</div>
          <div className="stat-bar">
            <div
              className={`stat-bar-fill ${report.needsReview ? "stat-bar-fill--pending" : "stat-bar-fill--completed"}`}
              style={{ width: `${Math.min(confidence, 100)}%` }}
            />
          </div>
        </div>
        <div className="detail-stat">
          <div className="detail-stat-label">Reported</div>
          <div className="detail-stat-value">{new Date(report.reportedAt).toLocaleDateString()}</div>
        </div>
      </div>

      <div className="detail-grid">
        <section className="upload-card">
          <h3>Photo</h3>
          <img src={assetUrl(report.imageUrl)} alt="Reported waste" className="report-detail-image" />
        </section>

        <section className="upload-card">
          <h3>Location</h3>
          <MapPicker position={[report.latitude, report.longitude]} onChange={() => {}} interactive={false} />
          <a
            className="detail-map-link"
            href={`https://www.google.com/maps?q=${report.latitude},${report.longitude}`}
            target="_blank"
            rel="noreferrer"
          >
            Open in Google Maps ↗
          </a>
        </section>
      </div>
    </div>
  );
}
