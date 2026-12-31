import React from "react";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "Erro inesperado ao renderizar este ecrã.",
    };
  }

  componentDidCatch(error, info) {
    console.error("Veltro ErrorBoundary capturou erro:", error, info?.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 32,
        background: "var(--v-bg)",
        color: "var(--v-text)",
      }}>
        <div style={{
          maxWidth: 480,
          width: "100%",
          background: "var(--v-bg-card)",
          border: "1px solid rgba(244,63,94,0.4)",
          borderRadius: 18,
          padding: 28,
          display: "flex",
          flexDirection: "column",
          gap: 14,
          boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
        }}>
          <div style={{ fontSize: 11, fontWeight: 800, color: "rgba(251, 113, 133, 1)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
            ⚠ Proteção Anti-Crash Veltro PRO
          </div>
          <div style={{ fontSize: 18, fontWeight: 800 }}>
            Ocorreu um erro inesperado neste ecrã
          </div>
          <div style={{
            fontSize: 12,
            color: "var(--v-text-sub)",
            background: "var(--v-bg)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 10,
            padding: "10px 12px",
            fontFamily: "monospace",
            wordBreak: "break-word",
          }}>
            {this.state.errorMessage}
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, errorMessage: "" });
                if (this.props.onReset) this.props.onReset();
              }}
              style={{
                flex: 1,
                padding: "10px 14px",
                borderRadius: 10,
                border: "none",
                background: "var(--v-accent)",
                color: "var(--v-bg)",
                fontWeight: 800,
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              Voltar à Visão Geral
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid rgba(255,255,255,0.14)",
                background: "transparent",
                color: "var(--v-text)",
                fontWeight: 700,
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              Recarregar
            </button>
          </div>
        </div>
      </div>
    );
  }
}
