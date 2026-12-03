import { useApp } from "../../context/AppContext";

/* ─── PageHeader ────────────────────────────────────────────────── */
export function PageHeader({ icon, title, subtitle }) {
  const { T } = useApp();
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {icon && <span style={{ fontSize: 20 }}>{icon}</span>}
        <div>
          <h1 style={{
            fontSize: 18, fontWeight: 600, color: T.text,
            margin: 0, lineHeight: 1.2, letterSpacing: "-0.03em",
          }}>
            {title}
          </h1>
          {subtitle && (
            <p style={{ fontSize: 12, color: T.textSub, margin: "3px 0 0", letterSpacing: "-0.01em" }}>
              {subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ─── SectionTitle ──────────────────────────────────────────────── */
export function SectionTitle({ children, style = {} }) {
  const { T } = useApp();
  return (
    <div style={{
      fontSize: 9, fontWeight: 600, letterSpacing: "0.08em",
      textTransform: "uppercase", color: T.textMuted,
      margin: "18px 0 10px", paddingBottom: 6,
      borderBottom: `1px solid ${T.border}`,
      ...style,
    }}>
      {children}
    </div>
  );
}

/* ─── Divider ───────────────────────────────────────────────────── */
export function Divider({ style = {} }) {
  const { T } = useApp();
  return (
    <div style={{ height: 1, background: T.border, margin: "16px 0", ...style }} />
  );
}

/* ─── EmptyState ────────────────────────────────────────────────── */
export function EmptyState({ icon, title, description, action, onAction }) {
  const { T } = useApp();
  return (
    <div style={{ textAlign: "center", padding: "60px 20px" }}>
      <div style={{ fontSize: 40, marginBottom: 16, opacity: 0.5 }}>{icon}</div>
      <div style={{ fontSize: 15, fontWeight: 600, color: T.text,
        marginBottom: 8, letterSpacing: "-0.02em" }}>
        {title}
      </div>
      <div style={{ fontSize: 12, color: T.textSub,
        maxWidth: 360, margin: "0 auto 20px", lineHeight: 1.6 }}>
        {description}
      </div>
      {action && (
        <button onClick={onAction} style={{
          background: T.cyan, color: "#fff", border: "none",
          borderRadius: 12, padding: "10px 22px",
          fontSize: 12, fontWeight: 600, cursor: "pointer",
          letterSpacing: "-0.01em",
        }}>
          {action}
        </button>
      )}
    </div>
  );
}
