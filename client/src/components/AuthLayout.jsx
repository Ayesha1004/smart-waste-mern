export default function AuthLayout({ title, text, points = [], children }) {
  return (
    <div className="auth-screen auth-screen--split">
      <aside className="auth-hero">
        <div className="auth-hero-brand">
          <span className="brand-mark">♻</span> SWMS
        </div>
        <h1>{title}</h1>
        <p>{text}</p>
        {points.length > 0 && (
          <ul className="auth-hero-points">
            {points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
      </aside>

      <div className="auth-container">{children}</div>
    </div>
  );
}
