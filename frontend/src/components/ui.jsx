import React, { useEffect } from "react";
import { XIcon } from "./Icons.jsx";
import { cx } from "../utils.js";

export function StatCard({ icon, label, value, hint, accent = "blue", className }) {
  return (
    <div className={cx("stat-card", `accent-${accent}`, className)}>
      <div className="stat-icon">{icon}</div>
      <div className="stat-body">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {hint ? <div className="stat-hint">{hint}</div> : null}
      </div>
    </div>
  );
}

export function Badge({ children, tone = "slate", dot = false, className }) {
  return (
    <span className={cx("badge", `badge-${tone}`, className)}>
      {dot ? <span className="badge-dot" /> : null}
      {children}
    </span>
  );
}

export function ProgressBar({
  value,
  max = 100,
  tone = "blue",
  height = 7,
  label,
  sublabel,
  striped = false,
}) {
  const safeMax = max > 0 ? max : 1;
  const raw = (Number(value) / safeMax) * 100;
  const width = Math.max(0, Math.min(100, raw));
  const over = raw > 100.5;
  return (
    <div className="progress-wrap">
      {label || sublabel ? (
        <div className="progress-meta">
          <span>{label}</span>
          <span className={over ? "text-danger" : ""}>{sublabel}</span>
        </div>
      ) : null}
      <div className={cx("progress-track", `progress-${tone}`, over && "progress-over")} style={{ height }}>
        <div
          className={cx("progress-fill", striped && "striped")}
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

export function Section({ title, subtitle, actions, children, className, id }) {
  return (
    <section className={cx("section", className)} id={id}>
      <div className="section-head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {actions ? <div className="section-actions">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function Modal({ open, title, subtitle, onClose, children, footer, wide = false }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    document.body.classList.add("modal-open");
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.classList.remove("modal-open");
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && onClose?.()}>
      <div className={cx("modal", wide && "modal-wide")} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog">
            <XIcon />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-footer">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Spinner({ size = 18, className }) {
  return <span className={cx("spinner", className)} style={{ width: size, height: size }} />;
}

export function EmptyState({ icon, title, text, action }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}

export function Toast({ toast, onClose }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => onClose?.(), toast.duration || 4200);
    return () => window.clearTimeout(timer);
  }, [toast, onClose]);

  if (!toast) return null;
  return (
    <div className={cx("toast", `toast-${toast.tone || "success"}`)} role="status">
      <div className="toast-mark">{toast.tone === "error" ? "!" : "✓"}</div>
      <div className="toast-content">
        <strong>{toast.title}</strong>
        {toast.message ? <span>{toast.message}</span> : null}
      </div>
      <button className="toast-close" onClick={onClose} aria-label="Dismiss notification">
        <XIcon size={14} />
      </button>
    </div>
  );
}

export function Field({ label, hint, children, className }) {
  return (
    <label className={cx("field", className)}>
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Tabs({ tabs, active, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={active === tab.id}
          className={cx("tab", active === tab.id && "active")}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
          {tab.count !== undefined ? <span className="tab-count">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function KeyValue({ label, value, tone, className }) {
  return (
    <div className={cx("key-value", className)}>
      <span className="key-value-label">{label}</span>
      <span className={cx("key-value-value", tone && `text-${tone}`)}>{value}</span>
    </div>
  );
}
