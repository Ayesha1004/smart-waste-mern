import { useEffect, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";

function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function Profile() {
  const { user, setUser, role } = useAuth();
  const [form, setForm] = useState({
    fullName: "",
    address: "",
    city: "",
    state: "",
    postalCode: "",
  });
  const [status, setStatus] = useState({ loading: true, saving: false, message: null, error: false });

  useEffect(() => {
    api
      .get("/user/profile")
      .then((res) => {
        const u = res.data.user;
        setForm({
          fullName: u.fullName || "",
          address: u.address || "",
          city: u.city || "",
          state: u.state || "",
          postalCode: u.postalCode || "",
        });
      })
      .catch(() => setStatus((s) => ({ ...s, message: "Couldn't load profile", error: true })))
      .finally(() => setStatus((s) => ({ ...s, loading: false })));
  }, []);

  function handleChange(e) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setStatus((s) => ({ ...s, saving: true, message: null }));
    try {
      const res = await api.put("/user/profile", form);
      setStatus({ loading: false, saving: false, message: "Saved", error: false });
      if (setUser) setUser(res.data.user);
    } catch (err) {
      setStatus({
        loading: false,
        saving: false,
        message: err.response?.data?.message || "Couldn't save changes",
        error: true,
      });
    }
  }

  if (status.loading) return <div className="page-loading">Loading profile...</div>;

  return (
    <div className="page">
      <div className="page-header">
        <h2>Profile</h2>
        <p>Manage your account and contact details.</p>
      </div>

      <section className="profile-card">
        <div className="avatar" aria-hidden="true">{initials(form.fullName || user?.fullName)}</div>
        <div className="profile-card-body">
          <div className="profile-card-name">{form.fullName || user?.fullName}</div>
          <div className="profile-card-email">{user?.email}</div>
        </div>
        <span className={`role-tag role-tag--${role}`}>{role}</span>
      </section>

      <form onSubmit={handleSubmit} className="profile-panel">
        <div className="profile-section-label">Identity</div>
        <div className="form-group">
          <label htmlFor="fullName">Full name</label>
          <input id="fullName" name="fullName" autoComplete="name" value={form.fullName} onChange={handleChange} />
        </div>

        <div className="profile-section-label">Location</div>
        <div className="form-group">
          <label htmlFor="address">Address</label>
          <input id="address" name="address" autoComplete="street-address" value={form.address} onChange={handleChange} />
        </div>
        <div className="profile-grid">
          <div className="form-group">
            <label htmlFor="city">City</label>
            <input id="city" name="city" autoComplete="address-level2" value={form.city} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label htmlFor="state">State</label>
            <input id="state" name="state" autoComplete="address-level1" value={form.state} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label htmlFor="postalCode">Postal code</label>
            <input
              id="postalCode"
              name="postalCode"
              autoComplete="postal-code"
              inputMode="numeric"
              value={form.postalCode}
              onChange={handleChange}
            />
          </div>
        </div>

        {status.message && (
          <div className={status.error ? "alert-error" : "alert"} role="status">{status.message}</div>
        )}

        <button type="submit" disabled={status.saving}>
          {status.saving ? "Saving..." : "Save changes"}
        </button>
      </form>
    </div>
  );
}
