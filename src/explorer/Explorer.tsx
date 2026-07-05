import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode, PointerEvent as ReactPointerEvent } from "react";
import { geoPath } from "d3-geo";
import { X, ArrowCounterClockwise } from "@phosphor-icons/react";
import { fitProjection, national, divisions } from "../map/projection";
import { clusterize, type ClusterItem } from "./cluster";

interface Incident {
  id: string;
  date: string;
  dayNumber: number;
  fatalities: number;
  subEventType: string;
  eventType: string;
  admin1: string;
  admin2: string;
  admin3: string | null;
  location: string;
  lat: number;
  lng: number;
  notes: string;
  source: string;
}

/** CSV uses older romanizations; the geojson uses newer ones. Compare canonically. */
const canon = (s: string) =>
  s
    .toLowerCase()
    .replace("chattogram", "chittagong")
    .replace("barishal", "barisal")
    .replace(" division", "")
    .trim();

const MONTHS = ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function prettyDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m]} ${y}`;
}

/** The incident record, shared by the desktop side panel and the mobile sheet. */
function IncidentCardBody({ inc, onClose }: { inc: Incident; onClose: () => void }) {
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
        <p
          style={{
            fontFamily: "var(--font-display)",
            fontStyle: "italic",
            color: "var(--bone-400)",
            fontSize: 14,
          }}
        >
          {prettyDate(inc.date)}
          {inc.dayNumber > 31 ? ` · ${inc.dayNumber} July` : ""}
        </p>
        <button
          onClick={onClose}
          aria-label="Close incident details"
          style={{ color: "var(--bone-400)", padding: 4 }}
        >
          <X size={16} />
        </button>
      </div>
      <p style={{ fontSize: 16, fontWeight: 600, margin: "4px 0 2px" }}>{inc.location}</p>
      <p style={{ fontSize: 13, color: "var(--bone-400)" }}>
        {[inc.admin3, inc.admin2, inc.admin1]
          .filter((v, i, a) => v && a.indexOf(v) === i)
          .join(", ")}
      </p>
      <p style={{ margin: "12px 0 2px", fontSize: 13, color: "var(--bone-400)" }}>
        {inc.subEventType}
      </p>
      <p
        style={{
          fontSize: 22,
          fontWeight: 600,
          color: inc.fatalities > 0 ? "var(--blood-400)" : "var(--bone-100)",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {inc.fatalities > 0 ? `${inc.fatalities} killed` : "No deaths recorded"}
      </p>
      <p style={{ fontSize: 13.5, lineHeight: 1.65, color: "var(--bone-100)", marginTop: 10 }}>
        {inc.notes}
      </p>
      <p style={{ fontSize: 12, color: "var(--bone-600)", marginTop: 12 }}>Source: {inc.source}</p>
    </>
  );
}

/** Everything recorded at one location; total matches the bubble. */
function ClusterCardBody({
  data,
  onClose,
  onSelect,
}: {
  data: { list: Incident[]; deaths: number };
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start" }}>
        <div>
          <p style={{ fontSize: 15, fontWeight: 600 }}>
            {data.list.length} events at this location
          </p>
          <p
            style={{
              fontSize: 18,
              fontWeight: 600,
              color: data.deaths > 0 ? "var(--blood-400)" : "var(--bone-400)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {data.deaths > 0 ? `${data.deaths} killed in total` : "No deaths recorded"}
          </p>
          <p style={{ fontSize: 12.5, color: "var(--bone-400)", marginTop: 2 }}>
            {[data.list[0].admin2, data.list[0].admin1]
              .filter((v, i, a) => v && a.indexOf(v) === i)
              .join(", ")}
          </p>
        </div>
        <button onClick={onClose} aria-label="Close" style={{ color: "var(--bone-400)", padding: 4 }}>
          <X size={16} />
        </button>
      </div>
      <ul style={{ listStyle: "none", padding: 0, marginTop: 12 }}>
        {data.list.map((inc) => (
          <li key={inc.id} style={{ borderTop: "1px solid rgba(110,106,99,.25)" }}>
            <button
              onClick={() => onSelect(inc.id)}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                width: "100%",
                padding: "9px 2px",
                fontSize: 13,
                color: "var(--bone-100)",
                textAlign: "left",
              }}
            >
              <span>
                {prettyDate(inc.date)}
                <span style={{ color: "var(--bone-400)" }}> · {inc.subEventType}</span>
              </span>
              <span
                style={{
                  color: inc.fatalities > 0 ? "var(--blood-400)" : "var(--bone-600)",
                  fontVariantNumeric: "tabular-nums",
                  fontWeight: inc.fatalities > 0 ? 600 : 400,
                  whiteSpace: "nowrap",
                }}
              >
                {inc.fatalities > 0 ? `${inc.fatalities} killed` : "0"}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/**
 * Bottom sheet for narrow screens. A drag handle lets the reader resize it to
 * any height between a quarter and most of the viewport, so the record is never
 * trapped in a fixed-height box; the body scrolls within whatever height they pick.
 */
function MobileSheet({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const [frac, setFrac] = useState(0.52);
  const drag = useRef<{ y: number; f: number } | null>(null);

  const onPointerDown = (e: ReactPointerEvent) => {
    drag.current = { y: e.clientY, f: frac };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    if (!drag.current) return;
    const dy = drag.current.y - e.clientY;
    const next = Math.min(0.92, Math.max(0.24, drag.current.f + dy / window.innerHeight));
    setFrac(next);
  };
  const onPointerUp = (e: ReactPointerEvent) => {
    drag.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      /* pointer already released */
    }
  };

  return (
    <aside className="glass mobile-sheet" aria-label={label} style={{ height: `${frac * 100}vh` }}>
      <div
        className="sheet-handle"
        role="slider"
        aria-label="Drag to resize panel"
        aria-valuemin={24}
        aria-valuemax={92}
        aria-valuenow={Math.round(frac * 100)}
        aria-orientation="vertical"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") setFrac((f) => Math.min(0.92, f + 0.06));
          if (e.key === "ArrowDown") setFrac((f) => Math.max(0.24, f - 0.06));
        }}
      >
        <span className="sheet-grip" />
      </div>
      <div className="sheet-scroll">{children}</div>
    </aside>
  );
}

/**
 * T10: the explorer. All 628 recorded events on the map of Bangladesh:
 * fatal incidents as filled crimson dots sized by deaths, other events as
 * hollow rings. Clustered at national scale; click a division (or cluster)
 * to zoom in. Every incident opens a card; a table view carries the full
 * keyboard/screen-reader path. Deep link: #incident/<id>.
 */
export default function Explorer() {
  const [incidents, setIncidents] = useState<Incident[] | null>(null);
  const [division, setDivision] = useState<string | null>(null);
  const [fatalOnly, setFatalOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [clusterIds, setClusterIds] = useState<string[] | null>(null);
  const [showTable, setShowTable] = useState(false);
  const [showAllRows, setShowAllRows] = useState(false);
  const [sortBy, setSortBy] = useState<"date" | "fatalities" | "admin2">("date");
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [size, setSize] = useState({ w: 960, h: 620 });
  const [narrow, setNarrow] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    import("../data/incidents.json").then((m) => {
      if (alive) setIncidents((m as unknown as { incidents: Incident[] }).incidents);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      setSize({ w, h: Math.min(Math.max(w * 0.78, 460), 820) });
      setNarrow(window.matchMedia("(max-width: 720px)").matches);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w, h } = size;
  const projection = useMemo(() => fitProjection(w, h, 26), [w, h]);
  const path = useMemo(() => geoPath(projection), [projection]);

  const nationalD = useMemo(() => path(national.features[0] as never) ?? "", [path]);
  const divisionShapes = useMemo(
    () =>
      divisions.features.map((f) => ({
        name: f.properties.Division,
        d: path(f as never) ?? "",
        bounds: path.bounds(f as never),
      })),
    [path],
  );

  const points = useMemo(() => {
    if (!incidents) return [];
    return incidents
      .filter((inc) => inc.dayNumber >= 16) // the story window; pre-16 rows serve the intro only
      .map((inc) => {
        const p = projection([inc.lng, inc.lat]);
        return p ? { inc, x: p[0], y: p[1] } : null;
      })
      .filter((p): p is { inc: Incident; x: number; y: number } => p !== null);
  }, [incidents, projection]);

  // staged zoom: fit the chosen division's bbox
  const zoom = useMemo(() => {
    if (!division) return { s: 1, tx: 0, ty: 0 };
    const shape = divisionShapes.find((d) => canon(d.name) === canon(division));
    if (!shape) return { s: 1, tx: 0, ty: 0 };
    const [[x0, y0], [x1, y1]] = shape.bounds;
    const s = Math.min(w / (x1 - x0), h / (y1 - y0)) * 0.82;
    return { s, tx: w / 2 - (s * (x0 + x1)) / 2, ty: h / 2 - (s * (y0 + y1)) / 2 };
  }, [division, divisionShapes, w, h]);

  const filtered = useMemo(() => {
    let list = points;
    if (fatalOnly) list = list.filter((p) => p.inc.fatalities > 0);
    if (division) list = list.filter((p) => canon(p.inc.admin1) === canon(division));
    return list;
  }, [points, fatalOnly, division]);

  const clusters = useMemo(() => {
    const items: ClusterItem[] = filtered.map((p) => ({
      id: p.inc.id,
      x: p.x,
      y: p.y,
      fatalities: p.inc.fatalities,
    }));
    const cellPx = (division ? 13 : 27) / zoom.s;
    return clusterize(items, cellPx);
  }, [filtered, division, zoom.s]);

  const byId = useMemo(() => {
    const m = new Map<string, Incident>();
    for (const p of points) m.set(p.inc.id, p.inc);
    return m;
  }, [points]);
  const selected = selectedId ? (byId.get(selectedId) ?? null) : null;

  // deep link: #incident/<id>
  useEffect(() => {
    if (!incidents) return;
    const m = location.hash.match(/^#incident\/(.+)$/);
    if (m && byId.has(m[1])) {
      const inc = byId.get(m[1])!;
      setDivision(inc.admin1);
      setSelectedId(inc.id);
      document.getElementById("explorer")?.scrollIntoView();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidents]);

  const select = (id: string | null) => {
    setSelectedId(id);
    setClusterIds(null);
    if (id) history.replaceState(null, "", `#incident/${id}`);
    else history.replaceState(null, "", "#explorer");
  };

  const openCluster = (c: { items: ClusterItem[]; count: number }) => {
    if (c.count === 1) {
      select(c.items[0].id);
      return;
    }
    if (!division) {
      // zoom to the division where most of this cluster's dead fell
      const tally = new Map<string, number>();
      for (const it of c.items) {
        const inc = byId.get(it.id)!;
        tally.set(inc.admin1, (tally.get(inc.admin1) ?? 0) + 1 + inc.fatalities);
      }
      const top = [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (top) setDivision(top);
    } else {
      // many events share these coordinates: open the cluster's full record,
      // whose total matches the number on the bubble
      setSelectedId(null);
      setClusterIds(c.items.map((it) => it.id));
      history.replaceState(null, "", "#explorer");
    }
  };

  const clusterIncidents = useMemo(() => {
    if (!clusterIds) return null;
    const list = clusterIds
      .map((id) => byId.get(id))
      .filter((i): i is Incident => !!i)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const deaths = list.reduce((s, i) => s + i.fatalities, 0);
    return { list, deaths };
  }, [clusterIds, byId]);

  const totals = useMemo(() => {
    const deaths = filtered.reduce((s, p) => s + p.inc.fatalities, 0);
    const fatalCount = filtered.filter((p) => p.inc.fatalities > 0).length;
    return { events: filtered.length, fatalCount, deaths };
  }, [filtered]);

  // per-division tally for the side navigation (respects the fatal-only toggle)
  const divisionStats = useMemo(() => {
    const base = fatalOnly ? points.filter((p) => p.inc.fatalities > 0) : points;
    const tally = new Map<string, { deaths: number; events: number }>();
    for (const s of divisionShapes) tally.set(s.name, { deaths: 0, events: 0 });
    for (const p of base) {
      const s = divisionShapes.find((d) => canon(d.name) === canon(p.inc.admin1));
      if (!s) continue;
      const t = tally.get(s.name)!;
      t.deaths += p.inc.fatalities;
      t.events += 1;
    }
    return [...tally.entries()]
      .map(([name, v]) => ({ name, deaths: v.deaths, events: v.events }))
      .sort((a, b) => b.deaths - a.deaths);
  }, [points, divisionShapes, fatalOnly]);

  const tableRows = useMemo(() => {
    const rows = filtered.map((p) => p.inc);
    rows.sort((a, b) => {
      const va = sortBy === "date" ? a.date : sortBy === "fatalities" ? a.fatalities : a.admin2;
      const vb = sortBy === "date" ? b.date : sortBy === "fatalities" ? b.fatalities : b.admin2;
      return (va < vb ? -1 : va > vb ? 1 : 0) * sortDir;
    });
    return rows;
  }, [filtered, sortBy, sortDir]);

  const th = (key: typeof sortBy, label: string) => (
    <th style={{ padding: "8px 10px", textAlign: key === "fatalities" ? "right" : "left" }}>
      <button
        onClick={() => {
          if (sortBy === key) setSortDir(sortDir === 1 ? -1 : 1);
          else {
            setSortBy(key);
            setSortDir(key === "fatalities" ? -1 : 1);
          }
        }}
        aria-label={`Sort by ${label}`}
        style={{ color: "var(--bone-400)", fontSize: 12, fontWeight: 600 }}
      >
        {label}
        {sortBy === key ? (sortDir === 1 ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );

  // the zoom breadcrumb: shared by the desktop rail and the mobile control row
  const breadcrumb = (
    <nav aria-label="Map zoom" className="side-crumb">
      <button
        onClick={() => {
          setDivision(null);
          select(null);
        }}
        style={{
          color: division ? "var(--bone-100)" : "var(--bone-400)",
          textDecoration: division ? "underline" : "none",
        }}
      >
        Bangladesh
      </button>
      {division && (
        <>
          <span style={{ color: "var(--bone-600)" }}>›</span>
          <span style={{ color: "var(--bone-100)" }}>{division}</span>
          <button
            onClick={() => setDivision(null)}
            aria-label="Reset zoom"
            style={{ color: "var(--bone-400)", display: "inline-flex", alignItems: "center" }}
          >
            <ArrowCounterClockwise size={14} />
          </button>
        </>
      )}
    </nav>
  );

  return (
    <section
      id="explorer"
      style={{ padding: "13vh clamp(16px, 4vw, 72px) 7vh", maxWidth: 1600, margin: "0 auto" }}
    >
      <h2
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 500,
          fontSize: "clamp(28px, 3.2vw, 48px)",
          letterSpacing: "-0.01em",
          marginBottom: 10,
        }}
      >
        The record, mapped
      </h2>
      <p
        style={{
          color: "var(--bone-400)",
          fontSize: "clamp(15px, 1.15vw, 18px)",
          lineHeight: 1.6,
          maxWidth: 700,
          marginBottom: 28,
        }}
      >
        Every recorded event of the uprising, placed where it happened. Filled red marks are
        incidents in which people were killed, sized by the toll. Select a division or a cluster to
        look closer; select a mark to read the record.
      </p>

      {/* mobile keeps its simple control row above the map */}
      {narrow && (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 14,
            marginBottom: 12,
            fontSize: 13,
          }}
        >
          {breadcrumb}
          <label
            style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--bone-400)" }}
          >
            <input
              type="checkbox"
              checked={fatalOnly}
              onChange={(e) => setFatalOnly(e.target.checked)}
            />
            Fatal incidents only
          </label>
          <button
            onClick={() => setShowTable(!showTable)}
            style={{
              color: "var(--bone-100)",
              border: "1px solid var(--bone-600)",
              borderRadius: "var(--radius-pill)",
              padding: "4px 12px",
            }}
          >
            {showTable ? "Hide table" : "Table view"}
          </button>
          <p aria-live="polite" style={{ color: "var(--bone-400)", marginLeft: "auto" }}>
            {totals.events.toLocaleString("en-US")} events · {totals.fatalCount} fatal ·{" "}
            <span style={{ color: "var(--blood-400)", fontWeight: 600 }}>
              {totals.deaths.toLocaleString("en-US")} killed
            </span>
          </p>
        </div>
      )}

      <div className="explorer-grid">
        <div className="explorer-map" ref={wrapRef}>
          <svg
            width="100%"
            viewBox={`0 0 ${w} ${h}`}
            role="img"
            aria-label={`Map of Bangladesh showing ${totals.events} recorded events`}
            style={{
              display: "block",
              background: "var(--ink-900)",
              borderRadius: "var(--radius-card)",
            }}
          >
            <g
              style={{
                transform: `translate(${zoom.tx}px, ${zoom.ty}px) scale(${zoom.s})`,
                transition: "transform 700ms var(--ease-in-out)",
              }}
            >
              <path
                d={nationalD}
                fill="none"
                stroke="var(--blood-500)"
                strokeWidth={1.7 / zoom.s}
                opacity={0.85}
              />
              {divisionShapes.map((d) => (
                <path
                  key={d.name}
                  d={d.d}
                  fill="transparent"
                  stroke="var(--bone-600)"
                  strokeWidth={0.7 / zoom.s}
                  opacity={division && canon(d.name) !== canon(division) ? 0.12 : 0.3}
                  style={{ cursor: "pointer" }}
                  onClick={() => setDivision(d.name)}
                >
                  <title>{d.name} Division</title>
                </path>
              ))}
              {clusters.map((c, i) =>
                c.count === 1 ? (
                  (() => {
                    const inc = byId.get(c.items[0].id)!;
                    const fatal = inc.fatalities > 0;
                    const r = fatal ? (3 + Math.sqrt(inc.fatalities) * 2.4) / zoom.s : 2.6 / zoom.s;
                    return (
                      <g key={c.items[0].id}>
                        {/* extended hit area */}
                        <circle
                          cx={c.x}
                          cy={c.y}
                          r={Math.max(r, 14 / zoom.s)}
                          fill="transparent"
                          style={{ cursor: "pointer" }}
                          onClick={() => select(inc.id)}
                          tabIndex={0}
                          role="button"
                          aria-label={`${prettyDate(inc.date)}, ${inc.location}, ${inc.fatalities} killed`}
                          onKeyDown={(e) => e.key === "Enter" && select(inc.id)}
                        />
                        {fatal ? (
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r={r}
                            fill="var(--blood-500)"
                            opacity={selectedId === inc.id ? 1 : 0.78}
                            stroke={selectedId === inc.id ? "var(--bone-100)" : "none"}
                            strokeWidth={1.4 / zoom.s}
                            pointerEvents="none"
                          />
                        ) : (
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r={r}
                            fill="none"
                            stroke="var(--bone-400)"
                            strokeWidth={1 / zoom.s}
                            opacity={selectedId === inc.id ? 1 : 0.55}
                            pointerEvents="none"
                          />
                        )}
                      </g>
                    );
                  })()
                ) : (
                  <g
                    key={`c${i}`}
                    style={{ cursor: "pointer" }}
                    onClick={() => openCluster(c)}
                    tabIndex={0}
                    role="button"
                    aria-label={`${c.count} events, ${c.deaths} killed. Zoom in.`}
                    onKeyDown={(e) => e.key === "Enter" && openCluster(c)}
                  >
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={(11 + Math.sqrt(c.deaths) * 1.15) / zoom.s}
                      fill="var(--blood-600)"
                      opacity={0.55}
                      stroke="var(--blood-400)"
                      strokeWidth={0.8 / zoom.s}
                    />
                    <text
                      x={c.x}
                      y={c.y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="var(--bone-100)"
                      fontSize={11 / zoom.s}
                      fontFamily="var(--font-ui)"
                      pointerEvents="none"
                    >
                      {c.deaths > 0 ? c.deaths : c.count}
                    </text>
                  </g>
                ),
              )}
            </g>
          </svg>

          {/* legend */}
          <div
            style={{
              position: "absolute",
              left: 12,
              bottom: 12,
              display: "flex",
              gap: 16,
              padding: "8px 12px",
              fontSize: 12,
              color: "var(--bone-400)",
              background: "rgba(10,10,11,.6)",
              borderRadius: 8,
              pointerEvents: "none",
            }}
          >
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <svg width="12" height="12">
                <circle cx="6" cy="6" r="5" fill="var(--blood-500)" />
              </svg>
              killed, sized by toll
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <svg width="12" height="12">
                <circle cx="6" cy="6" r="4.5" fill="none" stroke="var(--bone-400)" />
              </svg>
              other recorded event
            </span>
          </div>

          {/* narrow screens: resizable bottom sheets */}
          {narrow && clusterIncidents && !selected && (
            <MobileSheet label="Events at this location">
              <ClusterCardBody
                data={clusterIncidents}
                onClose={() => setClusterIds(null)}
                onSelect={select}
              />
            </MobileSheet>
          )}
          {narrow && selected && (
            <MobileSheet label="Incident details">
              <IncidentCardBody inc={selected} onClose={() => select(null)} />
            </MobileSheet>
          )}
        </div>

        {/* desktop: the compact navigation rail, with the record docked beneath it */}
        {!narrow && (
          <aside className="explorer-side" aria-label="Map navigation">
            {division && breadcrumb}

            <div className="stat-card" aria-live="polite">
              <p className="stat-scope">{division ?? "Bangladesh"}</p>
              <div className="stat-row">
                <span className="stat-cell">
                  <span className="stat-num stat-killed">
                    {totals.deaths.toLocaleString("en-US")}
                  </span>
                  <span className="stat-lbl">Killed</span>
                </span>
                <span className="stat-cell">
                  <span className="stat-num">{totals.events.toLocaleString("en-US")}</span>
                  <span className="stat-lbl">Events</span>
                </span>
                <span className="stat-cell">
                  <span className="stat-num">{totals.fatalCount.toLocaleString("en-US")}</span>
                  <span className="stat-lbl">Fatal</span>
                </span>
              </div>
            </div>

            {/* the record opens right beside the map, directly under the totals */}
            {selected && (
              <div className="side-tooltip glass">
                <IncidentCardBody inc={selected} onClose={() => select(null)} />
              </div>
            )}
            {clusterIncidents && !selected && (
              <div className="side-tooltip glass">
                <ClusterCardBody
                  data={clusterIncidents}
                  onClose={() => setClusterIds(null)}
                  onSelect={select}
                />
              </div>
            )}

            <div>
              <p className="side-heading">Divisions</p>
              <ul className="division-list">
                {divisionStats.map((d) => {
                  const active = division != null && canon(division) === canon(d.name);
                  return (
                    <li key={d.name}>
                      <button
                        className={`division-row${active ? " is-active" : ""}`}
                        aria-pressed={active}
                        onClick={() => setDivision(active ? null : d.name)}
                      >
                        <span className="division-name">
                          <span className="division-dot" aria-hidden="true" />
                          {d.name}
                        </span>
                        <span className="division-count">{d.deaths.toLocaleString("en-US")}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="side-controls">
              <button
                className={`side-btn${fatalOnly ? " is-on" : ""}`}
                aria-pressed={fatalOnly}
                onClick={() => setFatalOnly(!fatalOnly)}
              >
                Fatal incidents only
              </button>
              <button className="side-btn" onClick={() => setShowTable(!showTable)}>
                {showTable ? "Hide table" : "Table view"}
              </button>
            </div>
          </aside>
        )}
      </div>

      {showTable && (
        <div style={{ marginTop: 18, overflowX: "auto" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 13,
              color: "var(--bone-100)",
            }}
          >
            <thead>
              <tr style={{ borderBottom: "1px solid var(--bone-600)" }}>
                {th("date", "Date")}
                {th("admin2", "District")}
                <th
                  style={{
                    padding: "8px 10px",
                    textAlign: "left",
                    color: "var(--bone-400)",
                    fontSize: 12,
                  }}
                >
                  Event
                </th>
                {th("fatalities", "Killed")}
              </tr>
            </thead>
            <tbody>
              {(showAllRows ? tableRows : tableRows.slice(0, 100)).map((inc) => (
                <tr
                  key={inc.id}
                  style={{
                    borderBottom: "1px solid rgba(110,106,99,.25)",
                    background: selectedId === inc.id ? "rgba(161,18,18,.12)" : "transparent",
                  }}
                >
                  <td style={{ padding: "7px 10px", whiteSpace: "nowrap" }}>
                    <button
                      onClick={() => {
                        setDivision(inc.admin1);
                        select(inc.id);
                      }}
                      style={{ color: "var(--bone-100)", textDecoration: "underline" }}
                    >
                      {prettyDate(inc.date)}
                    </button>
                  </td>
                  <td style={{ padding: "7px 10px" }}>{inc.admin2}</td>
                  <td style={{ padding: "7px 10px", color: "var(--bone-400)" }}>
                    {inc.subEventType}
                  </td>
                  <td
                    style={{
                      padding: "7px 10px",
                      textAlign: "right",
                      fontVariantNumeric: "tabular-nums",
                      color: inc.fatalities > 0 ? "var(--blood-400)" : "var(--bone-600)",
                      fontWeight: inc.fatalities > 0 ? 600 : 400,
                    }}
                  >
                    {inc.fatalities}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!showAllRows && tableRows.length > 100 && (
            <button
              onClick={() => setShowAllRows(true)}
              style={{
                margin: "14px 0",
                color: "var(--bone-100)",
                border: "1px solid var(--bone-600)",
                borderRadius: "var(--radius-pill)",
                padding: "6px 16px",
                fontSize: 13,
              }}
            >
              Show all {tableRows.length.toLocaleString("en-US")} events
            </button>
          )}
        </div>
      )}
    </section>
  );
}
