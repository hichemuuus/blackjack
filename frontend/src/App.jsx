import React, { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api.js";
import { cx } from "./utils.js";
import { Spinner, Toast } from "./components/ui.jsx";
import { BrandLogo } from "./components/BrandLogo";
import {
  AlertIcon,
  ChartIcon,
  FactoryIcon,
  PlayIcon,
  RefreshIcon,
  SlidersIcon,
  SparkIcon,
  WorkersIcon,
} from "./components/Icons.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Configuration from "./pages/Configuration.jsx";
import Optimization from "./pages/Optimization.jsx";
import Results from "./pages/Results.jsx";

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: ChartIcon },
  { id: "configuration", label: "Configuration", icon: SlidersIcon },
  { id: "optimization", label: "Optimization", icon: SparkIcon },
  { id: "results", label: "Results", icon: WorkersIcon },
];

const TITLES = {
  dashboard: "Production control tower",
  configuration: "Factory configuration",
  optimization: "SMA optimization",
  results: "Optimization results",
};

/** Stable fingerprint of everything that can change the optimization output. */
function fingerprint(data) {
  if (!data) return null;
  return JSON.stringify({
    orders: data.orders,
    workers: data.workers,
    machines: data.machines,
    resources: data.resources,
    weights: data.weights,
    parameters: data.parameters,
  });
}

function readRoute() {
  const hash = window.location.hash.replace(/^#\/?/, "");
  return NAV.some((item) => item.id === hash) ? hash : "dashboard";
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [data, setData] = useState(null);
  const [results, setResults] = useState(null);
  const [resultsFingerprint, setResultsFingerprint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [apiOnline, setApiOnline] = useState(null);

  const notify = useCallback((next) => {
    setToast({ ...next, id: Date.now() });
  }, []);

  const loadFactory = useCallback(async () => {
    const next = await api.getData();
    setData(next);
    setApiOnline(true);
    return next;
  }, []);

  const loadResults = useCallback(async (factory) => {
    try {
      const stored = await api.getResults();
      setResults(stored);
      setResultsFingerprint(fingerprint(factory));
    } catch (error) {
      if (error.status !== 404) throw error;
      setResults(null);
      setResultsFingerprint(null);
    }
  }, []);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const factory = await loadFactory();
      await loadResults(factory);
    } catch (error) {
      setLoadError(error.message);
      setApiOnline(false);
    } finally {
      setLoading(false);
    }
  }, [loadFactory, loadResults]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const onHashChange = () => setRoute(readRoute());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    document.title = `BLACKJACK · ${TITLES[route] || "Production Optimizer"}`;
  }, [route]);

  const navigate = useCallback((next) => {
    setSidebarOpen(false);
    window.location.hash = `#/${next}`;
    setRoute(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const refresh = useCallback(async () => {
    try {
      const factory = await loadFactory();
      return factory;
    } catch (error) {
      notify({ tone: "error", title: "Could not refresh factory data", message: error.message });
      throw error;
    }
  }, [loadFactory, notify]);

  const runOptimization = useCallback(
    async (params) => {
      if (busy) return;
      setBusy(true);
      const started = performance.now();
      try {
        const result = await api.optimize(params);
        setResults(result);
        setResultsFingerprint(fingerprint(data));
        const seconds = ((performance.now() - started) / 1000).toFixed(1);
        notify({
          tone: "success",
          title: "Optimization complete",
          message: `${result.totals.produced_units} units produced · objective ${result.objective.total.toFixed(
            0,
          )} · ${seconds}s`,
        });
        navigate("results");
      } catch (error) {
        notify({ tone: "error", title: "Optimization failed", message: error.message });
      } finally {
        setBusy(false);
      }
    },
    [busy, data, navigate, notify],
  );

  const saveWeights = useCallback(
    async (weights) => {
      const payload = Object.fromEntries(
        Object.entries(weights).map(([key, value]) => [key, Number(value)]),
      );
      await api.updateWeights(payload);
      const factory = await api.getData();
      setData(factory);
      return factory;
    },
    [],
  );

  const resetFactory = useCallback(async () => {
    if (!window.confirm("Restore the original sample factory? This clears the latest result.")) return;
    try {
      await api.reset();
      const factory = await loadFactory();
      setResults(null);
      setResultsFingerprint(null);
      notify({ tone: "success", title: "Sample factory restored" });
      return factory;
    } catch (error) {
      notify({ tone: "error", title: "Reset failed", message: error.message });
    }
  }, [loadFactory, notify]);

  const stale = useMemo(
    () => Boolean(results) && fingerprint(data) !== resultsFingerprint,
    [data, results, resultsFingerprint],
  );

  const ActiveIcon = NAV.find((item) => item.id === route)?.icon || FactoryIcon;

  if (loading) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <div className="boot-logo" aria-hidden="true">
            <BrandLogo variant="symbol" theme="dark" size={30} label={null} />
          </div>
          <h1>BLACKJACK</h1>
          <p>Connecting to the production optimizer…</p>
          <div className="boot-progress"><span /></div>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="boot-screen">
        <div className="boot-card error">
          <div className="boot-logo"><AlertIcon size={28} /></div>
          <h1>Backend unreachable</h1>
          <p>{loadError}</p>
          <div className="boot-hint">
            Start the API with <code>cd backend &amp;&amp; .venv/bin/uvicorn app.main:app --port 8000</code>
          </div>
          <button className="button primary" onClick={bootstrap}>
            <RefreshIcon size={16} /> Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={cx("app-shell", sidebarOpen && "sidebar-open")}>
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <BrandLogo variant="symbol" theme="dark" size={20} label={null} />
          </div>
          <div className="brand-copy">
            <strong>BLACKJACK</strong>
            <span>Production optimizer</span>
          </div>
          <button className="sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close navigation">
            ×
          </button>
        </div>

        <nav className="nav">
          {NAV.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={cx("nav-item", route === item.id && "active")}
                onClick={() => navigate(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                {item.id === "results" && results ? <span className="nav-dot" /> : null}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-section">
          <span className="sidebar-label">Factory</span>
          <div className="sidebar-fact"><span>Orders</span><strong>{data.orders.length}</strong></div>
          <div className="sidebar-fact"><span>Workers</span><strong>{data.workers.length}</strong></div>
          <div className="sidebar-fact"><span>Machines</span><strong>{data.machines.length}</strong></div>
          <div className="sidebar-fact"><span>Resources</span><strong>{data.resources.length}</strong></div>
          <div className="sidebar-fact"><span>Horizon</span><strong>{data.parameters.horizon_days} d</strong></div>
        </div>

        <div className="sidebar-footer">
          <div className={cx("api-status", apiOnline ? "online" : "offline")}>
            <span className="status-dot" />
            <span>{apiOnline ? "API connected" : "API offline"}</span>
          </div>
          <button className="button ghost small full" onClick={resetFactory}>
            <RefreshIcon size={14} /> Reset sample data
          </button>
          <p className="sidebar-note">SMA · 7-term objective · 6 hard constraints</p>
        </div>
      </aside>

      {sidebarOpen ? <div className="sidebar-scrim" onClick={() => setSidebarOpen(false)} /> : null}

      <div className="main">
        <header className="topbar">
          <button className="hamburger" onClick={() => setSidebarOpen(true)} aria-label="Open navigation">
            <span /><span /><span />
          </button>
          <BrandLogo variant="primary" theme="dark" size={13} className="topbar-brand" />
          <span className="topbar-sep">/</span>
          <div className="topbar-title">
            <ActiveIcon size={16} />
            <span>{TITLES[route]}</span>
          </div>
          <div className="topbar-actions">
            {stale ? (
              <button className="stale-pill" onClick={() => navigate("optimization")}>
                <AlertIcon size={14} /> Data changed · re-run
              </button>
            ) : null}
            <button
              className="button primary small"
              onClick={() => navigate("optimization")}
              disabled={busy}
            >
              {busy ? <Spinner size={14} /> : <PlayIcon size={14} />}
              {busy ? "Running…" : "Optimize"}
            </button>
          </div>
        </header>

        <main className="content">
          {route === "dashboard" ? (
            <Dashboard data={data} results={results} onNavigate={navigate} stale={stale} />
          ) : null}
          {route === "configuration" ? (
            <Configuration data={data} refresh={refresh} notify={notify} />
          ) : null}
          {route === "optimization" ? (
            <Optimization
              data={data}
              results={results}
              busy={busy}
              stale={stale}
              onRun={runOptimization}
              onSaveWeights={saveWeights}
              onNavigate={navigate}
              notify={notify}
            />
          ) : null}
          {route === "results" ? (
            <Results results={results} data={data} onNavigate={navigate} stale={stale} notify={notify} />
          ) : null}
        </main>

        <footer className="app-footer">
          <span>BLACKJACK · Clothing production scheduling · Slime Mould Algorithm</span>
          <span>
            {results
              ? `Last run ${new Date(results.generated_at).toLocaleString("en-GB")}`
              : "No run yet"}
          </span>
        </footer>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
