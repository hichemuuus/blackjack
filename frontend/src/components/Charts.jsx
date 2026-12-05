import React, { useMemo, useState } from "react";
import { money, num } from "../utils.js";

export function ConvergenceChart({ history }) {
  const [hover, setHover] = useState(null);
  const width = 940;
  const height = 320;
  const pad = { left: 72, right: 22, top: 22, bottom: 42 };

  const chart = useMemo(() => {
    if (!history || history.length === 0) return null;
    const values = history.flatMap((point) => [Number(point.best), Number(point.mean)]);
    let min = Math.min(...values);
    let max = Math.max(...values);
    if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
    if (Math.abs(max - min) < 1e-6) {
      min -= 1;
      max += 1;
    }
    const padding = (max - min) * 0.09;
    min -= padding;
    max += padding;
    const innerW = width - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;
    const n = history.length;
    const x = (index) => pad.left + (n <= 1 ? innerW / 2 : (index / (n - 1)) * innerW);
    const y = (value) => pad.top + ((max - value) / (max - min)) * innerH;
    const bestPath = history
      .map((point, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(2)} ${y(point.best).toFixed(2)}`)
      .join(" ");
    const meanPath = history
      .map((point, index) => `${index === 0 ? "M" : "L"} ${x(index).toFixed(2)} ${y(point.mean).toFixed(2)}`)
      .join(" ");
    const areaPath = `${bestPath} L ${x(n - 1).toFixed(2)} ${(pad.top + innerH).toFixed(2)} L ${x(0).toFixed(2)} ${(pad.top + innerH).toFixed(2)} Z`;
    const yTicks = Array.from({ length: 5 }, (_, index) => {
      const value = min + ((max - min) * index) / 4;
      return { value, y: y(value) };
    });
    const xStep = Math.max(1, Math.floor((n - 1) / 6));
    const xTicks = [];
    for (let index = 0; index < n; index += xStep) xTicks.push(index);
    if (xTicks[xTicks.length - 1] !== n - 1) xTicks.push(n - 1);
    return { min, max, x, y, bestPath, meanPath, areaPath, yTicks, xTicks, n, innerW, innerH };
  }, [history]);

  if (!chart) return <div className="chart-empty">No convergence data.</div>;

  const onMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * width;
    const index = Math.round(
      ((px - pad.left) / chart.innerW) * (chart.n - 1),
    );
    if (index >= 0 && index < chart.n) setHover(index);
    else setHover(null);
  };

  const point = hover !== null ? history[hover] : null;

  return (
    <div className="chart-shell">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="chart-svg"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        role="img"
        aria-label="SMA convergence chart"
      >
        <defs>
          <linearGradient id="bestArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {chart.yTicks.map((tick, index) => (
          <g key={index}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={tick.y}
              y2={tick.y}
              className="chart-grid"
            />
            <text x={pad.left - 12} y={tick.y + 4} textAnchor="end" className="chart-axis">
              {money(tick.value, 0)}
            </text>
          </g>
        ))}
        {chart.xTicks.map((index) => (
          <text
            key={index}
            x={chart.x(index)}
            y={height - pad.bottom + 22}
            textAnchor="middle"
            className="chart-axis"
          >
            {history[index].iteration}
          </text>
        ))}
        <text
          x={pad.left + chart.innerW / 2}
          y={height - 8}
          textAnchor="middle"
          className="chart-axis-title"
        >
          SMA iteration
        </text>
        <path d={chart.areaPath} fill="url(#bestArea)" />
        <path d={chart.meanPath} className="chart-mean" />
        <path d={chart.bestPath} className="chart-best" />
        {hover !== null ? (
          <g>
            <line
              x1={chart.x(hover)}
              x2={chart.x(hover)}
              y1={pad.top}
              y2={height - pad.bottom}
              className="chart-cursor"
            />
            <circle cx={chart.x(hover)} cy={chart.y(history[hover].best)} r="4.5" className="chart-point" />
            <g
              transform={`translate(${Math.min(chart.x(hover) + 12, width - pad.right - 190)}, ${Math.max(pad.top + 8, chart.y(history[hover].best) - 56)})`}
            >
              <rect width="182" height="48" rx="8" className="chart-tooltip-bg" />
              <text x="12" y="18" className="chart-tooltip-title">
                Iteration {history[hover].iteration}
              </text>
              <text x="12" y="35" className="chart-tooltip-text">
                Best {money(history[hover].best, 0)}
              </text>
              <text x="103" y="35" className="chart-tooltip-muted">
                Mean {money(history[hover].mean, 0)}
              </text>
            </g>
          </g>
        ) : null}
      </svg>
      <div className="chart-legend">
        <span><i className="legend-swatch legend-best" /> Best objective</span>
        <span><i className="legend-swatch legend-mean" /> Population mean</span>
        {point ? (
          <span className="chart-readout">
            Iteration {point.iteration} · best {money(point.best, 2)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function DailyLoadChart({ days }) {
  const width = 940;
  const height = 270;
  const pad = { left: 58, right: 20, top: 20, bottom: 40 };
  if (!days || days.length === 0) return <div className="chart-empty">No daily load data.</div>;

  const regularTotal = Math.max(
    ...days.map((day) => Math.max(day.scheduled_hours, day.regular_capacity_hours)),
    1,
  );
  const max = regularTotal * 1.12;
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const group = innerW / days.length;
  const barW = Math.min(42, group * 0.46);
  const y = (value) => pad.top + ((max - value) / max) * innerH;
  const capacity = days[0]?.regular_capacity_hours || 0;

  return (
    <div className="chart-shell">
      <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Daily scheduled hours">
        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
          const value = max * fraction;
          return (
            <g key={fraction}>
              <line x1={pad.left} x2={width - pad.right} y1={y(value)} y2={y(value)} className="chart-grid" />
              <text x={pad.left - 10} y={y(value) + 4} textAnchor="end" className="chart-axis">
                {num(value, 0)}h
              </text>
            </g>
          );
        })}
        {capacity > 0 ? (
          <g>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y(capacity)}
              y2={y(capacity)}
              className="chart-capacity-line"
            />
            <text x={width - pad.right} y={y(capacity) - 6} textAnchor="end" className="chart-capacity-label">
              regular daily capacity
            </text>
          </g>
        ) : null}
        {days.map((day, index) => {
          const x = pad.left + index * group + group / 2;
          const scheduled = Number(day.scheduled_hours);
          const regular = Math.min(scheduled, capacity || scheduled);
          const overtime = Math.max(0, scheduled - (capacity || scheduled));
          return (
            <g key={day.day}>
              <rect
                x={x - barW / 2}
                y={y(regular)}
                width={barW}
                height={Math.max(1, pad.top + innerH - y(regular))}
                rx="4"
                className="chart-bar-regular"
              />
              {overtime > 0 ? (
                <rect
                  x={x - barW / 2}
                  y={y(regular + overtime)}
                  width={barW}
                  height={Math.max(1, y(regular) - y(regular + overtime))}
                  rx="4"
                  className="chart-bar-overtime"
                />
              ) : null}
              <text x={x} y={height - pad.bottom + 20} textAnchor="middle" className="chart-axis">
                Day {day.day}
              </text>
              <text x={x} y={y(scheduled) - 6} textAnchor="middle" className="chart-bar-label">
                {num(scheduled, 0)}h
              </text>
            </g>
          );
        })}
      </svg>
      <div className="chart-legend">
        <span><i className="legend-swatch legend-regular" /> Scheduled regular hours</span>
        <span><i className="legend-swatch legend-overtime" /> Above regular capacity</span>
        <span className="chart-readout">Peak day load {num(Math.max(...days.map((d) => d.scheduled_hours)), 1)} h</span>
      </div>
    </div>
  );
}

export function MiniBars({ values, max, label = "Daily hours" }) {
  const peak = max || Math.max(...values, 1);
  return (
    <div className="mini-bars" title={label}>
      {values.map((value, index) => (
        <span
          key={index}
          className="mini-bar"
          style={{ height: `${Math.max(2, (value / peak) * 100)}%` }}
          title={`Day ${index + 1}: ${num(value, 1)} h`}
        />
      ))}
    </div>
  );
}
