import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../components/AuthLayout";
import PasswordInput from "../components/PasswordInput";

export default function Login() {
  const { login, logout } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const loggedInUser = await login(email, password);
      if (loggedInUser.role === "admin") {
        logout();
        setError("Admin accounts must sign in at the admin login page.");
        return;
      }
      navigate("/");
    } catch (err) {
      setError(err.response?.data?.message || "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Cleaner streets start with a photo."
      text="Report illegal dumping, track its status, and help your city collect waste faster."
      points={["Snap and pin the location", "AI identifies the waste type", "Follow your report to completion"]}
    >
      <form onSubmit={handleSubmit} className="auth-form">
        <div className="auth-eyebrow">Resident portal</div>
        <h2>Welcome back</h2>
        <p className="auth-sub">Sign in to report and track waste in your area.</p>

        <div className="form-group">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="password">Password</label>
          <PasswordInput
            autoComplete="current-password"
            placeholder="Your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {error && <div className="alert-error" role="alert">{error}</div>}

        <button type="submit" disabled={submitting}>
          {submitting ? "Signing in..." : "Sign in"}
        </button>

        <p className="auth-switch">
          New resident? <Link to="/register">Create an account</Link>
        </p>
        <p className="auth-switch auth-switch--admin">
          Municipal staff? <Link to="/admin/login">Admin sign in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}
