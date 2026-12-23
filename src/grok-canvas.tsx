import { useState, type CSSProperties, type ReactNode } from "react";
export { useState };

export type Tone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

const C = {
  text: "#1f2328",
  secondary: "#59636e",
  border: "#d1d9e0",
  subtle: "#e6eaee",
  bg: "#ffffff",
  page: "#f6f8fa",
  accent: "#2563eb",
};

export function useGrokTheme() {
  return {
    text: { primary: C.text, secondary: C.secondary, warning: "#9a6700", danger: "#cf222e", success: "#1a7f37" },
    bg: { base: C.bg },
    border: { default: C.border, subtle: C.subtle },
    fill: { accent: C.accent },
    font: { family: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", body2: { fontSize: 14 }, caption: { fontSize: 12, lineHeight: "16px" } },
    radius: { md: 8 },
  };
}

export function Page(props: { width?: string; title?: string; summary?: string; children?: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", background: C.page, color: C.text, fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif", fontSize: 14 }}>
      <div style={{ maxWidth: 1400, margin: "0 auto", padding: "24px 20px 60px", display: "flex", flexDirection: "column", gap: 16 }}>
        {props.title && <header>
          <h1 style={{ margin: 0, fontSize: 24 }}>{props.title}</h1>
          {props.summary ? <p style={{ margin: "8px 0 0", color: C.secondary, lineHeight: 1.5 }}>{props.summary}</p> : null}
        </header>}
        {props.children}
      </div>
    </div>
  );
}

export function Section(props: { heading?: string; caption?: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <section style={{ background: C.bg, border: "1px solid " + C.border, borderRadius: 10, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      {props.heading || props.actions ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            {props.heading ? <h2 style={{ margin: 0, fontSize: 18 }}>{props.heading}</h2> : null}
            {props.caption ? <p style={{ margin: "4px 0 0", color: C.secondary, fontSize: 13, lineHeight: 1.5 }}>{props.caption}</p> : null}
          </div>
          {props.actions ? <div>{props.actions}</div> : null}
        </div>
      ) : props.caption ? (
        <p style={{ margin: 0, color: C.secondary }}>{props.caption}</p>
      ) : null}
      {props.children}
    </section>
  );
}

export function Text(props: { children?: ReactNode }) {
  return <div style={{ lineHeight: 1.5 }}>{props.children}</div>;
}

export function Table(props: { columns: string[]; rows: ReactNode[][]; align?: string[] }) {
  // Keep the Hapus column visible on the right even when a wide table scrolls horizontally.
  const stickyLast = props.columns.length > 0 && props.columns[props.columns.length - 1] === "Hapus";
  const stickyStyle: CSSProperties = { position: "sticky", right: 0, zIndex: 1, boxShadow: "-4px 0 6px -4px rgba(0,0,0,0.18)" };
  return (
    <div style={{ overflowX: "auto", border: "1px solid " + C.border, borderRadius: 8 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr>
            {props.columns.map((c: string, i: number) => (
              <th key={i} style={{ textAlign: "left", padding: "8px 10px", background: "#f6f8fa", borderBottom: "1px solid " + C.border, fontWeight: 600, whiteSpace: "nowrap", ...(stickyLast && i === props.columns.length - 1 ? stickyStyle : {}) }}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {props.rows.map((row: ReactNode[], ri: number) => (
            <tr key={ri}>
              {row.map((cell: ReactNode, ci: number) => (
                <td key={ci} style={{ padding: "8px 10px", borderBottom: ri === props.rows.length - 1 ? "none" : "1px solid " + C.subtle, verticalAlign: "top", ...(stickyLast && ci === row.length - 1 ? { ...stickyStyle, background: C.bg } : {}) }}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Button(props: { label: string; onClick: () => unknown; variant?: "primary" | "quiet"; disabled?: boolean; icon?: string }) {
  const primary = props.variant === "primary";
  const quiet = props.variant === "quiet";
  const style: CSSProperties = {
    fontFamily: "inherit",
    fontSize: 14,
    padding: "7px 12px",
    borderRadius: 8,
    cursor: props.disabled ? "not-allowed" : "pointer",
    opacity: props.disabled ? 0.55 : 1,
    border: "1px solid " + (primary ? C.accent : quiet ? "transparent" : C.border),
    background: primary ? C.accent : quiet ? "transparent" : C.bg,
    color: primary ? "#fff" : quiet ? C.accent : C.text,
    whiteSpace: "nowrap",
  };
  return <button type="button" style={style} disabled={props.disabled} onClick={() => { props.onClick(); }}>{props.icon === "plus" ? "+ " : ""}{props.label}</button>;
}

export function Input(props: { type?: string; label?: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13 }}>
      {props.label ? <span style={{ color: C.secondary, fontSize: 12 }}>{props.label}</span> : null}
      <input
        type={props.type === "number" ? "number" : "text"}
        value={props.value}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
        style={{ fontFamily: "inherit", fontSize: 14, color: C.text, background: C.bg, border: "1px solid " + C.border, borderRadius: 8, padding: "8px 10px", outline: "none", width: "100%", boxSizing: "border-box" }}
      />
    </label>
  );
}

export function Segmented<T extends string>(props: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[] }) {
  return (
    <div style={{ display: "inline-flex", flexWrap: "wrap", gap: 4, padding: 4, background: "#eef1f4", borderRadius: 10 }}>
      {props.options.map((o) => {
        const active = o.value === props.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => props.onChange(o.value)}
            style={{ fontFamily: "inherit", fontSize: 14, padding: "7px 12px", borderRadius: 8, border: "none", cursor: "pointer", background: active ? C.bg : "transparent", color: active ? C.text : C.secondary, fontWeight: active ? 600 : 400, boxShadow: active ? "0 1px 2px rgba(0,0,0,0.12)" : "none" }}
          >
            {o.label}{o.count !== undefined ? " (" + o.count + ")" : ""}
          </button>
        );
      })}
    </div>
  );
}

const TONES: Record<string, { bg: string; fg: string; bd: string }> = {
  success: { bg: "#dafbe1", fg: "#1a7f37", bd: "#aceebb" },
  warning: { bg: "#fff8c5", fg: "#9a6700", bd: "#f0d97a" },
  danger: { bg: "#ffebe9", fg: "#cf222e", bd: "#ffcecb" },
  accent: { bg: "#ddf4ff", fg: "#0969da", bd: "#b6e3ff" },
  info: { bg: "#ddf4ff", fg: "#0969da", bd: "#b6e3ff" },
  neutral: { bg: "#f6f8fa", fg: "#59636e", bd: "#d1d9e0" },
};

export function Status(props: { tone?: Tone; children?: ReactNode }) {
  const t = TONES[props.tone ?? "neutral"] ?? TONES.neutral;
  return <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 999, fontSize: 12, fontWeight: 600, background: t.bg, color: t.fg, border: "1px solid " + t.bd, whiteSpace: "nowrap" }}>{props.children}</span>;
}

export function Callout(props: { tone?: Tone; children?: ReactNode }) {
  const t = TONES[props.tone ?? "neutral"] ?? TONES.neutral;
  return <div style={{ padding: "10px 12px", borderRadius: 8, background: t.bg, color: t.fg, border: "1px solid " + t.bd, fontSize: 14, lineHeight: 1.5 }}>{props.children}</div>;
}

export type { CSSProperties, ReactNode, ChangeEvent, KeyboardEvent } from "react";
