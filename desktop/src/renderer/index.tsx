import React, {
  useEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
} from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { reviewIntent } from "./intent-review";
import { CharacterCreator } from "./CharacterCreator";
import { HomebrewRulesSelector, HomebrewRestChoices, SourceImportReview } from "./HomebrewControls";
import { selectionFrom, sameSelection, restActors, restPlanOptions } from "./homebrew-ui-state";

type Row = Record<string, any>;
type Result = {
  ok: boolean;
  data?: any;
  error?: { code: string; message: string };
};
declare global {
  interface Window {
    game: {
      invoke: (method: string, args?: Row) => Promise<Result>;
      onEvent: (callback: (event: Row) => void) => () => void;
    };
  }
}
const tabs = [
  ["character", "Character", "person"],
  ["inventory", "Inventory", "bag"],
  ["magic", "Spells & features", "spark"],
  ["actions", "Actions", "sword"],
  ["atlas", "Atlas", "compass"],
  ["journal", "Notes & journal", "book"],
  ["scene", "Scene map", "map"],
] as const;
const rows = (value: any): Row[] =>
  Array.isArray(value)
    ? value
    : value && typeof value === "object"
      ? Object.entries(value).map(([id, v]) =>
          typeof v === "object" && v !== null
            ? { id, ...v }
            : { id, name: id, value: v },
        )
      : [];
const label = (value: any, fallback = "Unknown"): string =>
  value === null || value === undefined || value === ""
    ? fallback
    : typeof value === "object"
      ? value.name || value.label || value.title || fallback
      : String(value);
const signed = (value: any) =>
  typeof value === "number" ? `${value >= 0 ? "+" : ""}${value}` : "—";
const number = (value: any) =>
  typeof value === "number" ? String(value) : "—";
const words = (v: any) =>
  String(v ?? "")
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (x) => x.toUpperCase());
const makeId = () => crypto.randomUUID();
const unsavedNoteDrafts = new Map<string, Row>();
function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, React.ReactNode> = {
    compass: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m16 8-3 5-5 3 3-5 5-3Z" />
      </>
    ),
    person: (
      <>
        <circle cx="12" cy="7" r="3" />
        <path d="M5 21v-3a7 7 0 0 1 14 0v3M8 21v-4m8 4v-4" />
      </>
    ),
    bag: (
      <>
        <path d="M5 8h14l1 12H4L5 8Z" />
        <path d="M8 8V6a4 4 0 0 1 8 0v2m-7 7h6" />
      </>
    ),
    spark: (
      <>
        <path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z" />
      </>
    ),
    sword: (
      <>
        <path d="m5 19 14-14 1-3-3 1L3 17m1-5 8 8m-9 1 3-3m1-4 3 3" />
      </>
    ),
    book: (
      <>
        <path d="M12 5v16m0-16C9 2 4 3 2 4v15c3-2 7-1 10 2 3-3 7-4 10-2V4c-2-1-7-2-10 1Z" />
      </>
    ),
    map: (
      <>
        <path d="m2 5 6-3 8 3 6-3v17l-6 3-8-3-6 3V5Zm6-3v17m8-14v17" />
      </>
    ),
    send: (
      <>
        <path d="m3 3 18 9-18 9 4-9-4-9Zm4 9h14" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    search: (
      <>
        <circle cx="10" cy="10" r="6" />
        <path d="m15 15 6 6" />
      </>
    ),
    settings: (
      <>
        <path d="M4 7h16M4 17h16" />
        <circle cx="9" cy="7" r="3" />
        <circle cx="16" cy="17" r="3" />
      </>
    ),
    arrow: <path d="m9 5 7 7-7 7" />,
    plus: <path d="M12 5v14M5 12h14" />,
    download: (
      <>
        <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
      </>
    ),
    folder: <path d="M2 5h7l2 3h11v12H2V5Z" />,
    refresh: (
      <>
        <path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5" />
      </>
    ),
    dice: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <path d="M7 7h.01M17 7h.01M12 12h.01M7 17h.01M17 17h.01" />
      </>
    ),
    shield: <path d="m12 2 8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5l8-3Z" />,
    heart: <path d="M12 21 3 12a6 6 0 0 1 9-8 6 6 0 0 1 9 8l-9 9Z" />,
    moon: <path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z" />,
    link: (
      <>
        <path d="m9 15 6-6m-8 3-2 2a4 4 0 0 0 5 6l4-4m3-4 2-2a4 4 0 0 0-5-6l-4 4" />
      </>
    ),
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.compass}
    </svg>
  );
}
function Empty({
  title,
  children,
  icon = "book",
}: {
  title: string;
  children?: React.ReactNode;
  icon?: string;
}) {
  return (
    <div className="empty">
      <Icon name={icon} size={32} />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function Stat({
  name,
  value,
  icon,
}: {
  name: string;
  value: any;
  icon?: string;
}) {
  return (
    <div className="stat">
      {icon && <Icon name={icon} size={17} />}
      <strong>{value ?? "—"}</strong>
      <span>{name}</span>
    </div>
  );
}
function Search({
  value,
  onChange,
  placeholder = "Search",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="search">
      <Icon name="search" size={17} />
      <input
        type="search"
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}
function DetailRows({ data }: { data: Row }) {
  return (
    <dl className="details">
      {Object.entries(data)
        .filter(([, v]) => v !== undefined && v !== null && v !== "")
        .map(([k, v]) => (
          <React.Fragment key={k}>
            <dt>{k}</dt>
            <dd>
              {Array.isArray(v)
                ? v.map((x) => label(x)).join(", ")
                : typeof v === "boolean"
                  ? v
                    ? "Yes"
                    : "No"
                  : label(v)}
            </dd>
          </React.Fragment>
        ))}
    </dl>
  );
}
function App() {
  const [boot, setBoot] = useState<Row | null>(null),
    [view, setView] = useState<Row | null>(null),
    [tab, setTab] = useState("character"),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [settings, setSettings] = useState(false),
    [creating, setCreating] = useState(false),
    [busy, setBusy] = useState(false),
    [stream, setStream] = useState(""),
    [draft, setDraft] = useState(""),
    [chatSearch, setChatSearch] = useState(""),
    [searchResults, setSearchResults] = useState<Row[] | null>(null),
    [searching, setSearching] = useState(false),
    [detail, setDetail] = useState<Row | null>(null),
    [intent, setIntent] = useState<Row | null>(null),
    [split, setSplit] = useState(53);
  const viewRef = useRef<Row | null>(null),
    busyRef = useRef(false),
    chatEnd = useRef<HTMLDivElement>(null),
    drag = useRef(false),
    main = useRef<HTMLDivElement>(null),
    lastCampaign = useRef<string | null>(null);
  const api = useCallback(async (method: string, args: Row = {}) => {
    if (!window.game)
      throw Error(
        "The desktop connection is unavailable. Launch this page through Solo DnD World.",
      );
    const r = await window.game.invoke(method, args);
    if (!r?.ok)
      throw Error(r?.error?.message || "The operation could not be completed.");
    return r.data;
  }, []);
  const acceptView = useCallback((data: Row) => {
    const v = data?.view || data;
    if (v?.id && v?.character) {
      setView(v);
      viewRef.current = v;
    }
  }, []);
  const refresh = useCallback(async () => {
    const data = await api("bootstrap");
    setBoot(data);
    if (data.view) acceptView(data.view);
    else {
      setView(null);
      viewRef.current = null;
    }
    return data;
  }, [api, acceptView]);
  useEffect(() => {
    refresh()
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    if (!window.game) return;
    return window.game.onEvent((e) => {
      if (e.campaignId && e.campaignId !== viewRef.current?.id) return;
      if (e.type === "delta") setStream((s) => s + (e.text ?? e.delta ?? ""));
      if (e.type === "view") acceptView(e.view || e.data);
      if (e.type === "status")
        setBoot((b) =>
          b
            ? { ...b, connection: e.connection || e.status || b.connection }
            : b,
        );
    });
  }, [refresh, acceptView]);
  useEffect(() => {
    if (view?.id !== lastCampaign.current) {
      lastCampaign.current = view?.id || null;
      setDraft("");
      setStream("");
      setChatSearch("");
      setDetail(null);
      setIntent(null);
    }
  }, [view?.id]);
  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [view?.transcript?.length, stream]);
  useEffect(() => {
    function move(e: PointerEvent) {
      if (drag.current && main.current) {
        const r = main.current.getBoundingClientRect();
        setSplit(
          Math.min(68, Math.max(35, ((e.clientX - r.left) / r.width) * 100)),
        );
      }
    }
    function end() {
      drag.current = false;
      document.body.classList.remove("resizing");
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
    };
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setDetail(null);
        setIntent(null);
        setSettings(false);
        setCreating(false);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const act = async (fn: () => Promise<any>, success?: string) => {
    setError("");
    try {
      const data = await fn();
      if (success) setNotice(success);
      return data;
    } catch (e: any) {
      setError(e.message);
      return null;
    }
  };
  const send = async (input = draft, command: Row = { kind: "chat" }) => {
    if (!view || busyRef.current || !input.trim()) return;
    if (view.sourceImport?.readiness?.canPlay === false) { setError("Resolve the source import blockers before continuing local play. The imported records remain available for review."); return; }
    if (
      rows(view.pending).some(
        (p) => p.status !== "committed" && p.status !== "completed",
      )
    ) {
      setError(
        "Resume the unfinished turn before submitting a new action. Its original dice and choices are preserved.",
      );
      return;
    }
    setError("");
    busyRef.current = true;
    setBusy(true);
    setStream("");
    const current = view;
    try {
      const data = await api("submit", {
        campaignId: current.id,
        requestId: makeId(),
        expectedRevision: current.revision,
        input: input.trim(),
        command,
      });
      acceptView(data);
      setDraft("");
      setIntent(null);
    } catch (e: any) {
      setError(e.message);
      const refreshed = await refresh().catch(() => null);
      if (rows(refreshed?.view?.pending).some((request) => request.requiredRoll)) setIntent(null);
    } finally {
      busyRef.current = false;
      setBusy(false);
      setStream("");
    }
  };
  const retry = async (request: Row) => {
    if (!view || busyRef.current) return;
    setBusy(true);
    busyRef.current = true;
    setStream("");
    try {
      acceptView(
        await api("retry", {
          campaignId: view.id,
          requestId: request.requestId || request.id,
        }),
      );
      setError("");
      setDraft("");
    } catch (e: any) {
      setError(e.message);
      await refresh().catch(() => {});
    } finally {
      setBusy(false);
      busyRef.current = false;
      setStream("");
    }
  };
  const provideRolls = async (request: Row, faces: number[]) => {
    if (!view || busyRef.current) return;
    setBusy(true);
    busyRef.current = true;
    setStream("");
    try {
      acceptView(
        await api("provideRolls", {
          campaignId: view.id,
          requestId: request.requestId,
          purpose: request.requiredRoll.purpose,
          faces,
        }),
      );
      setError("");
      setDraft("");
    } catch (e: any) {
      setError(e.message);
      await refresh().catch(() => {});
    } finally {
      setBusy(false);
      busyRef.current = false;
      setStream("");
    }
  };
  const open = async (campaignId: string) => {
    if (busy) return;
    const data = await act(() => api("openCampaign", { campaignId }));
    if (data) acceptView(data);
  };
  const connection = boot?.connection || {},
    connected =
      connection.connected === true ||
      connection.status === "connected" ||
      connection.status === "ready" ||
      connection.signedIn === true;
  const selectAction = (a: Row) => {
    setDetail(null);
    setIntent(a);
  };
  const actions = rows(view?.actions).map((a) => ({
      ...a,
      status: String(a.status || "unknown").toLowerCase(),
    })),
    proposals = rows(view?.proposals).map((p, i): Row => ({
      ...p,
      id: p.id || `proposal-${i}`,
      name: p.title || p.name || "Proposed action",
      status: "conditional",
      reason: p.description || "Review this intention before submitting it.",
    })),
    c = view?.character || {},
    pending = rows(view?.pending).filter(
      (p) => p.status !== "committed" && p.status !== "completed",
    ),
    content = boot?.content || {},
    starters = rows(content.starters);
  useEffect(() => {
    if (!chatSearch.trim() || !view?.id) {
      setSearchResults(null);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      api("searchTranscript", { campaignId: view.id, query: chatSearch.trim() })
        .then((result) => {
          if (active) setSearchResults(rows(result));
        })
        .catch((e) => {
          if (active)
            setError(`Conversation search could not finish: ${e.message}`);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [chatSearch, view?.id, view?.transcript?.length, api]);
  const transcript = useMemo<Row[]>(
    () =>
      rows(
        chatSearch.trim() && searchResults !== null
          ? searchResults
          : view?.transcript,
      ).flatMap((r, i) => {
        if (r.role)
          return [
            {
              ...r,
              key: r.id || i,
              body: r.content || r.text || r.body || "",
              role: r.role,
            },
          ];
        return [
          {
            key: `${r.requestId || i}-p`,
            body: typeof r.input === "string" ? r.input : r.input?.text,
            role: "user",
            turn: r.revision,
            ...r,
          },
          {
            key: `${r.requestId || i}-d`,
            body:
              typeof r.assistant === "string" ? r.assistant : r.assistant?.text,
            role: "assistant",
            turn: r.revision,
            ...r,
          },
        ].filter((x) => x.body);
      }),
    [view?.transcript, searchResults, chatSearch],
  );
  const filteredChat = transcript.filter(
    (r) =>
      !chatSearch ||
      String(r.body).toLowerCase().includes(chatSearch.toLowerCase()),
  );
  function knownLink(id: string) {
    const all = [
      ...rows(view?.known?.locations),
      ...rows(view?.known?.actors),
      ...rows(view?.known?.quests),
      ...rows(c.inventory),
      ...rows(c.spells),
    ];
    const item = all.find((x) => x.id === id || x.name === id);
    if (item) setDetail(item);
  }
  function Text({ children }: { children: any }) {
    if (typeof children !== "string") return <>{label(children, "")}</>;
    return (
      <>
        {children.split(/(\[\[[^\]]+\]\])/g).map((s, i) =>
          s.startsWith("[[") ? (
            <button
              key={i}
              className="inline-link"
              onClick={() => knownLink(s.slice(2, -2).split("|")[0])}
            >
              {s.slice(2, -2).split("|").pop()}
            </button>
          ) : (
            <React.Fragment key={i}>{s}</React.Fragment>
          ),
        )}
      </>
    );
  }
  if (loading)
    return (
      <div className="launch">
        <div className="brand-mark">
          <Icon name="compass" size={44} />
        </div>
        <h1>Solo DnD World</h1>
        <p>Opening your campaign library…</p>
      </div>
    );
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <Icon name="compass" size={28} />
          </span>
          <div>
            SOLO DND WORLD<small>Your story. A living world.</small>
          </div>
        </div>
        <div className="campaign-switch">
          <label className="sr-only" htmlFor="campaign-select">
            Open campaign
          </label>
          <select
            id="campaign-select"
            value={view?.id || ""}
            disabled={busy}
            onChange={(e) => e.target.value && open(e.target.value)}
          >
            <option value="">Campaign library</option>
            {rows(boot?.campaigns).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <button
            className="icon-button"
            title="New campaign"
            aria-label="New campaign"
            disabled={busy}
            onClick={() => setCreating(true)}
          >
            <Icon name="plus" />
          </button>
        </div>
        <button
          className={`connection-pill ${connected ? "online" : ""}`}
          onClick={() => setSettings(true)}
        >
          <span className="dot" />
          {connection.connecting
            ? "Connecting…"
            : connected && connection.planEnabled
              ? "ChatGPT connected"
              : connected
                ? "Plan access needed"
                : "Offline reference mode"}
        </button>
        <button
          className="icon-button"
          aria-label="Settings and backups"
          title="Settings and backups"
          onClick={() => setSettings(true)}
        >
          <Icon name="settings" />
        </button>
      </header>
      {error && (
        <div className="banner error" role="alert">
          <span>{error}</span>
          <button
            className="icon-button"
            aria-label="Dismiss error"
            onClick={() => setError("")}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      {notice && (
        <div className="banner success" role="status">
          <span>{notice}</span>
          <button
            className="icon-button"
            aria-label="Dismiss notification"
            onClick={() => setNotice("")}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}
      {!view ? (
        <main className="welcome">
          <div className="welcome-intro">
            <span className="eyebrow">A place for your next adventure</span>
            <h1>
              One world.
              <br />
              <em>Your own story.</em>
            </h1>
            <p>
              Explore, speak, take chances. Keep your character, conversation,
              and discoveries together in a campaign saved on your computer.
            </p>
            <div className="welcome-buttons">
              <button className="primary" onClick={() => setCreating(true)}>
                <Icon name="plus" />
                Begin a campaign
              </button>
              <button
                className="secondary"
                onClick={() =>
                  act(async () => {
                    const r = await api("importCampaign");
                    if (r && !r.canceled) {
                      await refresh();
                      acceptView(r);
                    }
                    return r;
                  })
                }
              >
                <Icon name="download" />
                Import a save
              </button>
            </div>
            <p className="fine">
              Connect your eligible ChatGPT account to play. Your reference
              panels and notes remain available offline.
            </p>
          </div>
          <section className="welcome-card">
            <div className="compass-decoration">
              <Icon name="compass" size={90} />
            </div>
            <span className="eyebrow">Your campaign library</span>
            <h2>Continue a journey</h2>
            {rows(boot?.campaigns).length ? (
              rows(boot?.campaigns).map((x) => (
                <button
                  className="campaign-row"
                  key={x.id}
                  onClick={() => open(x.id)}
                >
                  <div>
                    <strong>{x.name}</strong>
                    <small>{x.characterName || "Local campaign"}</small>
                  </div>
                  <Icon name="arrow" />
                </button>
              ))
            ) : (
              <p>
                No campaigns yet. Build your own character and explore the
                included opening region, or restore an exported save.
              </p>
            )}
          </section>
        </main>
      ) : (
        <>
          <div className="campaign-strip">
            <div className="character-seal">
              {String(c.name || "?").slice(0, 1)}
            </div>
            <div className="campaign-identity">
              <h1>{label(c.name, "Your character")}</h1>
              <span>
                {label(c.ancestry, "Ancestry unknown")} ·{" "}
                {label(c.class, "Class unknown")} {c.level ?? "—"}
              </span>
            </div>
            <div className="quick-stats">
              <span title="Hit points">
                <Icon name="heart" size={17} />
                <b>{number(c.hp?.current)}</b>
                <span>/ {number(c.hp?.max)}</span>
              </span>
              <span title="Armor class">
                <Icon name="shield" size={17} />
                <b>{number(c.ac)}</b>
              </span>
            </div>
            <div className="location-summary">
              <span>{label(view.scene?.name, "Current location unknown")}</span>
              <small>
                Day {view.clock?.day ?? "—"} ·{" "}
                {typeof view.clock?.minute === "number"
                  ? `${String(Math.floor(view.clock.minute / 60)).padStart(2, "0")}:${String(view.clock.minute % 60).padStart(2, "0")}`
                  : "Time unknown"}
              </small>
            </div>
            <div
              className={`save-status ${busy ? "pending" : ""}`}
              role="status"
            >
              <Icon name={busy ? "refresh" : "check"} size={15} />
              {busy
                ? "Turn pending"
                : pending.length
                  ? "Pending turn retained"
                  : "Saved locally"}
            </div>
          </div>
          {view.maintenance?.status === "pending" && (
            <div
              className="maintenance-status"
              role="status"
              title={
                view.maintenance.error?.message ||
                "The accepted campaign is saved; local reference coverage will retry on refresh."
              }
            >
              <Icon name="refresh" size={13} />
              <span>
                Your campaign is saved. A local journal update is still pending.
              </span>
            </div>
          )}
          {view.sourceImport && <div className="source-status" role="status"><strong>Independent local source copy</strong><span>Source revision {view.sourceImport.sourceRevision} · {String(view.sourceImport.sourceCommit || "").slice(0, 12)}</span>{view.sourceImport.readiness?.canPlay === false && <><b>Local play is held for source review.</b>{rows(view.sourceImport.readiness.blockers).map((blocker, index) => <p key={blocker.code || index}>{blocker.message}</p>)}</>}</div>}
          <main
            className="workspace"
            ref={main}
            style={{ "--chat-width": `${split}%` } as React.CSSProperties}
          >
            <section className="chat-column" aria-label="Campaign conversation">
              <div className="section-toolbar">
                <div>
                  <span className="eyebrow">THE ADVENTURE</span>
                  <h2>{view.name}</h2>
                </div>
                <Search
                  value={chatSearch}
                  onChange={setChatSearch}
                  placeholder="Find in conversation"
                />
              </div>
              <div className="conversation" aria-live="polite">
                <div className="session-divider">
                  <span>{view.sourceImport ? "Imported campaign pause" : "Campaign opening"}</span>
                </div>
                <article className="opening">
                  <span className="eyebrow">
                    {view.revision === 0 && !view.sourceImport
                      ? "Starting situation"
                      : "Current scene"}
                  </span>
                  <h2>{label(view.scene?.name, "Your next decision")}</h2>
                  <p>
                    <Text>
                      {view.scene?.description ||
                        view.pendingDecision ||
                        "Your campaign is ready."}
                    </Text>
                  </p>
                  {view.revision === 0 && (
                    <span className="caption">
                      {view.sourceImport ? "Verified source pause · accepted history preserved" : "Starting configuration · no prior adventures recorded"}
                    </span>
                  )}
                </article>
                {filteredChat.map((r, i) => (
                  <article
                    className={`message ${r.role === "user" ? "player" : "dm"}`}
                    key={r.key || i}
                    id={`turn-${r.turn || r.revision || i}`}
                  >
                    <div className="message-label">
                      <span>
                        {r.role === "user"
                          ? label(c.name, "You")
                          : "Dungeon Master"}
                      </span>
                      {r.kind === "ooc" || r.changed === false ? (
                        <small>Out of character</small>
                      ) : null}
                    </div>
                    <div className="message-body">
                      <Text>{r.body}</Text>
                    </div>
                    {r.imageUrl && /^app:\/\//.test(r.imageUrl) && (
                      <img
                        className="scene-image"
                        src={r.imageUrl}
                        alt={r.imageAlt || "Approved scene reference"}
                      />
                    )}
                  </article>
                ))}
                {searching && (
                  <p className="muted" role="status">
                    Searching the saved conversation…
                  </p>
                )}
                {chatSearch && !searching && searchResults !== null && (
                  <p className="caption">
                    Up to 200 newest matches across the saved conversation.
                  </p>
                )}
                {chatSearch && !searching && !filteredChat.length && (
                  <p className="muted">No matching conversation entries.</p>
                )}
                {busy && (
                  <article className="message dm streaming">
                    <div className="message-label">
                      <span>Dungeon Master</span>
                      <small>Pending · not saved yet</small>
                    </div>
                    <div className="message-body">
                      {stream || (
                        <span className="thinking">
                          Considering your action<span>…</span>
                        </span>
                      )}
                    </div>
                  </article>
                )}
                <div ref={chatEnd} />
              </div>
              <div className="composer-area">
                {!busy && !pending.length && proposals.length > 0 && (
                  <div className="proposed-actions">
                    <span className="caption">
                      Proposed from your request · review before acting
                    </span>
                    <div>
                      {proposals.map((p) => (
                        <button key={p.id} onClick={() => selectAction(p)}>
                          <strong>{p.name}</strong>
                          <span>
                            {p.cost || "Requirements checked on submission"}
                          </span>
                          <Icon name="arrow" size={15} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {!busy && pending.length > 0 && (
                  <div className="pending-request">
                    <div>
                      <strong>Your unfinished turn is safe</strong>
                      <p>
                        {label(
                          pending[0].input?.text || pending[0].input,
                          "A submitted action is waiting to resume.",
                        )}
                      </p>
                    </div>
                    {pending[0].requiredRoll?.purpose ? (
                      <RollInput
                        request={pending[0]}
                        onSubmit={(faces) => provideRolls(pending[0], faces)}
                      />
                    ) : (
                      <button
                        className="secondary compact"
                        onClick={() => retry(pending[0])}
                      >
                        <Icon name="refresh" size={16} />
                        Resume
                      </button>
                    )}
                  </div>
                )}
                {!busy && view.pendingDecision && (
                  <p className="decision">
                    <span>Your next decision</span>{" "}
                    <Text>{view.pendingDecision}</Text>
                  </p>
                )}
                <form
                  className="composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send();
                  }}
                >
                  <label className="sr-only" htmlFor="chat-input">
                    Your action or dialogue
                  </label>
                  <textarea
                    id="chat-input"
                    value={draft}
                    disabled={busy || view.sourceImport?.readiness?.canPlay === false}
                    placeholder={view.sourceImport?.readiness?.canPlay === false ? "Source review is required before local play." : "What do you do or say?"}
                    rows={3}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                        e.preventDefault();
                        send();
                      }
                    }}
                  />
                  <div className="composer-bottom">
                    <span>
                      {connected && connection.planEnabled
                        ? "Using your ChatGPT plan"
                        : "Connect ChatGPT to continue the story"}{" "}
                      · Ctrl + Enter
                    </span>
                    {busy && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => act(() => api("cancel"))}
                      >
                        Cancel response
                      </button>
                    )}
                    <button
                      className="send-button"
                      type="submit"
                      disabled={busy || !draft.trim() || pending.length > 0 || view.sourceImport?.readiness?.canPlay === false}
                      title="Send your action"
                    >
                      <Icon name="send" size={18} />
                      <span>Send</span>
                    </button>
                  </div>
                </form>
                <div className="composer-footer">
                  Your choices stay yours. Reading a card never spends a
                  resource.
                </div>
              </div>
            </section>
            <div
              className="splitter"
              role="separator"
              aria-label="Resize conversation and reference panels"
              aria-orientation="vertical"
              tabIndex={0}
              onPointerDown={() => {
                drag.current = true;
                document.body.classList.add("resizing");
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") setSplit((x) => Math.max(35, x - 2));
                if (e.key === "ArrowRight")
                  setSplit((x) => Math.min(68, x + 2));
              }}
            />
            <section
              className="reference-column"
              aria-label="Campaign reference panels"
            >
              <nav className="panel-tabs" aria-label="Reference panels">
                {tabs.map(([id, name, icon]) => (
                  <button
                    key={id}
                    className={tab === id ? "active" : ""}
                    aria-current={tab === id ? "page" : undefined}
                    title={name}
                    onClick={() => {
                      setTab(id);
                      setDetail(null);
                    }}
                  >
                    <Icon name={icon} size={19} />
                    <span>{name}</span>
                  </button>
                ))}
              </nav>
              <div className="panel-content" key={`${view.id}-${tab}`}>
                {tab === "character" && (
                  <CharacterPanel
                    character={c}
                    party={rows(view.party)}
                    rules={view.rules}
                    onInspect={setDetail}
                    onCheck={(skill) =>
                      selectAction({
                        id: skill.id,
                        name: `${skill.name || words(skill.id)} check`,
                        description:
                          "The DM decides whether a check is needed and establishes its stakes. Your dice authority is preserved.",
                        command: skill.save
                          ? { kind: "chat" }
                          : {
                              kind: "action",
                              actionId: "check",
                              skillId: skill.id,
                            },
                        input: `I want to attempt a ${skill.name || skill.id} check.`,
                        status: "conditional",
                      })
                    }
                  />
                )}
                {tab === "inventory" && (
                  <InventoryPanel
                    view={view}
                    character={c}
                    actions={actions}
                    inspect={setDetail}
                    intent={selectAction}
                  />
                )}
                {tab === "magic" && (
                  <MagicPanel
                    character={c}
                    actions={actions}
                    inspect={setDetail}
                    intent={selectAction}
                  />
                )}
                {tab === "actions" && (
                  <ActionsPanel
                    actions={[...proposals, ...actions]}
                    inspect={setDetail}
                    intent={selectAction}
                    busy={busy || pending.length > 0}
                    onFreeform={() =>
                      document.getElementById("chat-input")?.focus()
                    }
                  />
                )}
                {tab === "atlas" && (
                  <AtlasPanel
                    view={view}
                    content={content}
                    inspect={setDetail}
                    preferences={async (value) => {
                      try {
                        const updated = await api("savePreferences", {
                          campaignId: view.id,
                          value,
                        });
                        if (viewRef.current?.id === updated.id)
                          acceptView(updated);
                      } catch (e: any) {
                        setError(`Map view was not saved: ${e.message}`);
                        throw e;
                      }
                    }}
                  />
                )}
                {tab === "scene" && (
                  <ScenePanel
                    view={view}
                    content={content}
                    preferences={async (value) => {
                      try {
                        const updated = await api("savePreferences", {
                          campaignId: view.id,
                          value,
                        });
                        if (viewRef.current?.id === updated.id)
                          acceptView(updated);
                      } catch (e: any) {
                        setError(`Map view was not saved: ${e.message}`);
                        throw e;
                      }
                    }}
                  />
                )}
                {tab === "journal" && (
                  <JournalPanel
                    view={view}
                    api={api}
                    onError={setError}
                    intent={selectAction}
                    onInclude={(text) => {
                      setDraft((d) => [d, text].filter(Boolean).join("\n\n"));
                      document.getElementById("chat-input")?.focus();
                    }}
                    onRefresh={async () =>
                      acceptView(
                        await api("openCampaign", { campaignId: view.id }),
                      )
                    }
                  />
                )}
              </div>
            </section>
          </main>
        </>
      )}
      {creating && (
        <Modal
          title="Begin your own campaign"
          subtitle="A separate story, saved on your computer."
          onClose={() => setCreating(false)}
        >
          <CreateForm
            starters={starters}
            content={content}
            homebrew={boot?.homebrew || {}}
            onPreview={(characterChoices) =>
              api("previewCharacter", { characterChoices })
            }
            onCancel={() => setCreating(false)}
            onCreate={async (data) => {
              const created = await api("createCampaign", data);
              acceptView(created);
              await refresh();
              setCreating(false);
              setNotice("Campaign created. Your opening choices are saved.");
            }}
            onChooseFolder={() => api("chooseSaveFolder").then(refresh)}
            saveFolder={boot?.saveFolder}
          />
        </Modal>
      )}
      {settings && (
        <Modal
          title="Your table"
          subtitle="Connection, local saves, and shared content."
          onClose={() => setSettings(false)}
        >
          <Settings
            boot={boot || {}}
            view={view}
            busy={busy}
            api={api}
            refresh={refresh}
            onNotice={setNotice}
            onError={setError}
            onView={acceptView}
          />
        </Modal>
      )}
      {detail && (
        <Modal
          title={label(detail.name || detail.title, "Details")}
          subtitle="Reference · opening this card changes nothing"
          onClose={() => setDetail(null)}
        >
          <div className="prose">
            <p>
              {detail.description ||
                detail.text ||
                detail.effect ||
                "No further description is recorded."}
            </p>
          </div>
          <DetailRows
            data={{
              Type: detail.kind || detail.type,
              Quantity: detail.quantity,
              Weight:
                detail.weight !== undefined ? `${detail.weight} lb` : null,
              Action: detail.actionType || detail.castingTime,
              Range: detail.range,
              Components: detail.components,
              Duration: detail.duration,
              Concentration: detail.concentration,
              Ritual: detail.ritual,
              Level: detail.level,
              Recovery: detail.recovery,
              Uses:
                detail.current !== undefined
                  ? `${detail.current} / ${detail.max ?? "?"}`
                  : null,
              Source: detail.source,
              Availability: detail.status,
              Restriction: detail.reason,
            }}
          />
          {(detail.custodyUncertain || detail.transferable === false) && <p className="fine">This source record remains available for reference. Current custody must be established before a transfer can be authorized.</p>}
          {rows(detail.sourceReferences).length > 0 && <div className="sheet-section"><h3>Source records</h3><ul>{rows(detail.sourceReferences).map((reference, index) => <li key={index} className="fine">{typeof reference === "string" ? reference : reference.path || reference.source || reference.id || "Owning source reference"}{reference.section ? ` · ${reference.section}` : ""}</li>)}</ul></div>}
          {detail._panel === "companion" && <div className="companion-sheet"><DetailRows data={{ "Hit points": `${detail.hp?.current ?? "—"}/${detail.hp?.max ?? "—"}`, "Temporary HP": detail.hp?.temp, "Armor class": detail.ac, Speed: detail.speed, Class: detail.class, "Rest units": detail.homebrew?.rest?.units, "Revival DC": detail.homebrew?.revival?.dc }} /><h3>Resources</h3><Resources resources={rows(detail.resources)} /><h3>Abilities</h3><DetailRows data={Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((key) => [key.toUpperCase(), detail.abilities?.[key]]))} /><h3>Conditions</h3><p>{rows(detail.conditions).map((condition) => label(condition.name || condition.kind || condition)).join(", ") || "No recorded conditions"}</p><p className="fine">Companions retain independent choices. This sheet shows their disclosed current state.</p></div>}
          {detail.command && (
            <button
              className="primary full"
              disabled={
                detail.status === "unavailable" || detail.status === "unknown"
              }
              onClick={() => selectAction(detail)}
            >
              Choose an action
              <Icon name="arrow" size={16} />
            </button>
          )}
        </Modal>
      )}
      {intent && view && (
        <Modal
          title={label(intent.name, "Your intended action")}
          subtitle="Submit an intention for adjudication."
          onClose={() => setIntent(null)}
        >
          <IntentForm
            action={intent}
            view={view}
            busy={busy}
            onSubmit={(input, command) => send(input, command)}
          />
        </Modal>
      )}
    </div>
  );
}
function CharacterPanel({
  character: c,
  party,
  rules,
  onInspect,
  onCheck,
}: {
  character: Row;
  party: Row[];
  rules: Row;
  onInspect: (r: Row) => void;
  onCheck: (r: Row) => void;
}) {
  const abilityEntries = ["str", "dex", "con", "int", "wis", "cha"]
      .filter((id) => Object.hasOwn(c.abilities || {}, id))
      .map((id) => [id, c.abilities[id]]) as [string, any][],
    skills = rows(c.skills),
    saves = rows(c.saves || c.savingThrows);
  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">CHARACTER SHEET</span>
        <h2>{label(c.name, "Your character")}</h2>
        <p>
          {label(c.background, "Background unknown")} ·{" "}
          {rules?.name || "D&D 5e · 2014"}
        </p>
      </div>
      {Array.isArray(c.sourceUnknowns) && c.sourceUnknowns.length > 0 && <div className="review-box"><strong>Source details still unresolved</strong><p className="fine">{c.sourceUnknowns.map((field: string) => words(field)).join(" · ")}. These values remain unknown until an owning source or accepted ruling establishes them.</p></div>}
      <div className="stat-grid">
        <Stat
          name="Hit points"
          value={`${number(c.hp?.current)} / ${number(c.hp?.max)}`}
          icon="heart"
        />
        <Stat name="Armor class" value={c.ac} icon="shield" />
        <Stat name="Initiative" value={signed(c.initiative)} icon="dice" />
        <Stat
          name="Speed"
          value={c.speed != null ? `${c.speed} ft` : "—"}
          icon="compass"
        />
      </div>
      <div className="sheet-line">
        <span>
          Temporary HP <b>{number(c.hp?.temp ?? c.tempHp)}</b>
        </span>
        <span>
          Proficiency <b>{signed(c.proficiencyBonus)}</b>
        </span>
        <span>
          Hit dice{" "}
          <b>
            {rows(c.hitDice?.pools).length > 1
              ? rows(c.hitDice.pools)
                  .map((p) => `${p.current}/${p.max} d${p.sides}`)
                  .join(" · ")
              : typeof c.hitDice === "object"
                ? `${c.hitDice.current ?? "—"} / ${c.hitDice.max ?? "—"} d${c.hitDice.sides ?? "?"}`
                : label(c.hitDice, "—")}
          </b>
        </span>
      </div>
      <div className="ability-grid">
        {abilityEntries.length ? (
          abilityEntries.map(([id, v]: [string, any]) => {
            const score = typeof v === "number" ? v : v.score;
            const mod =
              typeof score === "number"
                ? Math.floor((score - 10) / 2)
                : v.modifier;
            return (
              <div className="ability" key={id}>
                <span>{id.toUpperCase()}</span>
                <strong>{signed(mod)}</strong>
                <small>{score ?? "—"}</small>
              </div>
            );
          })
        ) : (
          <p className="muted">Ability scores have not been initialized.</p>
        )}
      </div>
      <div className="sheet-section">
        <h3>Conditions & effects</h3>
        <div className="chips">
          {rows(c.conditions).length ? (
            rows(c.conditions).map((x, i) => (
              <span className="chip warning" key={x.id || i}>
                {label(x.name || x.kind || x)}
              </span>
            ))
          ) : (
            <span className="chip quiet">No recorded conditions</span>
          )}
          {rows(c.effects).map((x, i) => (
            <button
              className="chip"
              key={x.id || i}
              onClick={() => onInspect(x)}
            >
              {label(x.name || x.kind)}
              {x.duration ? ` · ${x.duration}` : ""}
            </button>
          ))}
        </div>
        {c.concentration && (
          <p className="fine">
            Concentrating on {label(c.concentration.spell || c.concentration)}
          </p>
        )}
        {c.hp?.current === 0 && (
          <p className="fine">
            Death saves: {c.deathSaves?.successes ?? "—"} successes /{" "}
            {c.deathSaves?.failures ?? "—"} failures
          </p>
        )}
      </div>
      <div className="sheet-section">
        <h3>Resources</h3>
        <Resources resources={rows(c.resources)} />
      </div>
      {rules?.homebrew?.weightedRests && <div className="sheet-section"><h3>Rest progress</h3><p>{c.homebrew?.rest?.units ?? 0} / 6 weighted overnight units</p><p className="fine">{c.homebrew?.rebornShortRest ? "Verified Reborn short-rest exception applies while motionless." : "This character uses the selected campaign rest duration."}</p></div>}
      {rules?.homebrew?.revival && c.homebrew?.revival && <div className="sheet-section"><h3>Revival record</h3><p>Current DC: {c.homebrew.revival.dc ?? "Not recorded"}{c.homebrew.revival.requiresWish ? " · Requires Wish" : ""}</p></div>}
      <div className="sheet-columns">
        <div>
          <h3>Saving throws</h3>
          <div className="skill-list">
            {saves.map((s) => (
              <button
                key={s.id}
                className="skill-row"
                onClick={() =>
                  onCheck({
                    ...s,
                    save: true,
                    name: `${s.name || words(s.id)} saving throw`,
                  })
                }
              >
                <span
                  className={`proficiency-dot ${s.proficient ? "trained" : ""}`}
                />
                <span>{s.name || words(s.id)}</span>
                <b>{signed(s.modifier ?? s.value)}</b>
              </button>
            ))}
          </div>
        </div>
        <div>
          <h3>Passive senses</h3>
          <DetailRows
            data={{
              Perception: c.passivePerception ?? c.passives?.perception,
              Investigation:
                c.passiveInvestigation ?? c.passives?.investigation,
              Insight: c.passiveInsight ?? c.passives?.insight,
            }}
          />
        </div>
      </div>
      <div className="sheet-section">
        <div className="heading-inline">
          <h3>Skills</h3>
          <span className="caption">Select to propose a check</span>
        </div>
        <div className="skill-list skills">
          {skills.map((s) => (
            <button key={s.id} className="skill-row" onClick={() => onCheck(s)}>
              <span
                className={`proficiency-dot ${s.proficient ? "trained" : ""}`}
              />
              <span>
                {s.name || words(s.id)}
                <small>{s.ability?.toUpperCase()}</small>
              </span>
              <b>{signed(s.modifier)}</b>
            </button>
          ))}
        </div>
      </div>
      <div className="sheet-section">
        <h3>Proficiencies & languages</h3>
        <p className="body-small">
          {Array.isArray(c.proficiencies)
            ? c.proficiencies.map((x: any) => label(x)).join(", ")
            : label(c.proficiencies, "Not recorded")}
        </p>
        <p className="muted">
          {Array.isArray(c.languages)
            ? c.languages.join(" · ")
            : label(c.languages, "Languages not recorded")}
        </p>
      </div>
      {party.length > 0 && (
        <div className="sheet-section">
          <h3>Companions</h3>
          {party.map((p) => (
            <button
              className="list-card"
              onClick={() => onInspect({ ...p, _panel: "companion" })}
              key={p.id}
            >
              <div>
                <strong>{p.name}</strong>
                <p>{p.description || p.class}</p>
                <small>HP {p.hp?.current ?? "—"}/{p.hp?.max ?? "—"} · AC {p.ac ?? "—"}{rules?.homebrew?.weightedRests ? ` · Rest ${p.homebrew?.rest?.units ?? 0}/6` : ""}</small>
              </div>
              <Icon name="arrow" size={16} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Resources({ resources }: { resources: Row[] }) {
  return (
    <div className="resource-list">
      {resources.length ? (
        resources.map((r) => (
          <div className="resource-row" key={r.id}>
            <div>
              <strong>{r.name || words(r.id)}</strong>
              <small>
                {Object.hasOwn(r, "effectiveRecovery") ? r.effectiveRecovery ? `Recovers: ${r.effectiveRecovery}` : "Recovery requires adjudication" : r.recovery ? `Recovers: ${r.recovery}` : "Recovery unknown"}
              </small>
            </div>
            <div className="resource-count">
              <b>{number(r.current)}</b>
              <span>/ {number(r.max)}</span>
            </div>
            {typeof r.max === "number" && r.max > 0 && r.max <= 10 && (
              <div className="resource-pips" aria-hidden="true">
                {Array.from({ length: r.max }, (_, i) => (
                  <span key={i} className={i < r.current ? "filled" : ""} />
                ))}
              </div>
            )}
          </div>
        ))
      ) : (
        <p className="muted">No resource pools are recorded.</p>
      )}
    </div>
  );
}
function InventoryPanel({
  view,
  character: c,
  actions,
  inspect,
  intent,
}: {
  view: Row;
  character: Row;
  actions: Row[];
  inspect: (r: Row) => void;
  intent: (r: Row) => void;
}) {
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all");
  const items = rows(c.inventory).filter(
    (x) =>
      (filter === "all" || x.equipped) &&
      `${x.name} ${x.description}`.toLowerCase().includes(query.toLowerCase()),
  );
  const money = c.currency || c.money || {};
  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">YOUR BELONGINGS</span>
        <h2>Inventory</h2>
        <p>Everything you carry, and where it came from.</p>
      </div>
      <div className="currency-strip">
        {["pp", "gp", "ep", "sp", "cp"].map((id) => (
          <div key={id}>
            <span className={`coin ${id}`} />
            <strong>{number(money[id])}</strong>
            <small>{id.toUpperCase()}</small>
          </div>
        ))}
      </div>
      <div className="heading-inline">
        <span className="caption">
          Transfers require a known person actually present.
        </span>
        <button
          className="text-button"
          onClick={() =>
            intent({
              name: "Give coin",
              status: "conditional",
              description:
                "Choose the recipient and exact amount. The saved purse must cover it.",
              command: {
                kind: "action",
                actionId: "transfer",
                options: {
                  fromId: c.id,
                  toId: "",
                  itemId: "currency:cp",
                  quantity: 0,
                },
              },
            })
          }
        >
          Give coin
        </button>
      </div>
      {rows(view.known?.offers)
        .filter((o) => o.status === "offered" && o.toId === c.id)
        .map((o) => (
          <div className="feature-card" key={o.id}>
            <div className="heading-inline">
              <h3>{o.name || "Offered item"}</h3>
              <span className="chip">Actual offer</span>
            </div>
            <p>
              {rows(view.known?.actors).find((a) => a.id === o.fromId)?.name ||
                "Known offerer"}{" "}
              offers {o.quantity}{" "}
              {o.itemId === "currency:cp" ? "copper pieces" : o.name || "items"}
              .
            </p>
            <button
              className="secondary compact"
              onClick={() =>
                intent({
                  name: `Receive ${o.name || "offered item"}`,
                  status: "conditional",
                  description:
                    "Review the exact disclosed offer before accepting it.",
                  command: {
                    kind: "action",
                    actionId: "transfer",
                    options: {
                      fromId: o.fromId,
                      toId: o.toId,
                      itemId: o.itemId,
                      quantity: o.quantity,
                    },
                  },
                })
              }
            >
              Review and receive
            </button>
          </div>
        ))}
      <Search value={query} onChange={setQuery} placeholder="Find an item" />
      <div className="filter-bar">
        <button
          className={filter === "all" ? "selected" : ""}
          onClick={() => setFilter("all")}
        >
          All items
        </button>
        <button
          className={filter === "equipped" ? "selected" : ""}
          onClick={() => setFilter("equipped")}
        >
          Equipped
        </button>
        <span>
          {c.carriedWeight != null
            ? `${c.carriedWeight} lb${c.carryingCapacity != null ? ` / ${c.carryingCapacity} lb` : ""}`
            : "Weight shown per item"}
        </span>
      </div>
      <div className="inventory-list">
        {items.map((item) => (
          <div className="inventory-card" key={item.id}>
            <button className="item-main" onClick={() => inspect(item)}>
              <span className="item-icon">
                <Icon
                  name={
                    item.type === "weapon"
                      ? "sword"
                      : item.type === "armor"
                        ? "shield"
                        : "bag"
                  }
                />
              </span>
              <span>
                <strong>{item.name}</strong>
                <small>
                  {item.quantity != null
                    ? `×${item.quantity}`
                    : "Quantity unknown"}
                  {item.weight != null ? ` · ${item.weight} lb` : ""}
                  {item.container ? ` · ${item.container}` : ""}
                </small>
              </span>
              <span className="item-badges">
                {(item.custodyUncertain || item.transferable === false) && <span className="chip warning">Custody requires review</span>}
                {item.equipped && <span className="chip">Equipped</span>}
                {item.attuned && <span className="chip">Attuned</span>}
                {item.charges && (
                  <span className="chip">
                    {number(item.charges.current)}/{number(item.charges.max)}{" "}
                    charges
                  </span>
                )}
              </span>
            </button>
            <div className="item-actions">
              {item.transferable !== false && !item.custodyUncertain && !item.equipped &&
                !item.attunement &&
                !item.attuned &&
                item.quantity > 0 && (
                  <button
                    className="text-button"
                    onClick={() =>
                      intent({
                        name: `Give ${item.name}`,
                        status: "conditional",
                        description:
                          "Choose the known recipient and exact number to transfer.",
                        command: {
                          kind: "action",
                          actionId: "transfer",
                          options: {
                            fromId: c.id,
                            toId: "",
                            itemId: item.id,
                            quantity: 1,
                          },
                        },
                      })
                    }
                  >
                    Give
                  </button>
                )}
              <button className="text-button" onClick={() => inspect(item)}>
                Details
              </button>
              {(item.type === "weapon" ||
                rows(c.attacks).some((a) => a.id === item.id)) &&
                !item.equipped && item.transferable !== false && !item.custodyUncertain && (
                  <button
                    className="text-button"
                    onClick={() =>
                      intent({
                        name: `${item.equipped ? "Unequip" : "Equip"} ${item.name}`,
                        status: "conditional",
                        description:
                          "Equipment changes are adjudicated against your current action, hand, and armor constraints.",
                        command: {
                          kind: "action",
                          actionId: "equip",
                          itemId: item.id,
                          options: { equipped: !item.equipped },
                        },
                        input: `I ${item.equipped ? "unequip" : "equip"} my ${item.name}.`,
                      })
                    }
                  >
                    {item.equipped ? "Unequip" : "Equip"}
                  </button>
                )}
              {actions
                .filter((a) => a.command?.itemId === item.id)
                .map((a) => (
                  <button
                    key={a.id}
                    className="text-button"
                    disabled={a.status === "unavailable" || item.transferable === false || item.custodyUncertain === true}
                    onClick={() => intent(a)}
                  >
                    {a.name}
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>
      {!items.length && (
        <Empty title="No matching items" icon="bag">
          Items appear here when they are part of your saved campaign.
        </Empty>
      )}
      <p className="fine">
        Purchases, transfers, use, and equipment changes follow the same turn
        process as your conversation.
      </p>
    </div>
  );
}
function MagicPanel({
  character: c,
  actions,
  inspect,
  intent,
}: {
  character: Row;
  actions: Row[];
  inspect: (r: Row) => void;
  intent: (r: Row) => void;
}) {
  const [section, setSection] = useState("spells"),
    [query, setQuery] = useState("");
  const spells = rows(c.spells).filter((s) =>
      `${s.name} ${s.description}`.toLowerCase().includes(query.toLowerCase()),
    ),
    features = rows(c.features);
  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">MAGIC & CAPABILITY</span>
        <h2>Spells & features</h2>
        <p>Your prepared magic, practiced talents, and limited uses.</p>
      </div>
      <div className="segmented">
        <button
          className={section === "spells" ? "active" : ""}
          onClick={() => setSection("spells")}
        >
          Spells
        </button>
        <button
          className={section === "features" ? "active" : ""}
          onClick={() => setSection("features")}
        >
          Features
        </button>
      </div>
      {section === "spells" ? (
        <>
          <div className="stat-grid magic-stats">
            <Stat
              name="Spell attack"
              value={signed(c.spellAttack ?? c.spellcasting?.attackModifier)}
            />
            <Stat
              name="Save DC"
              value={c.spellSaveDC ?? c.spellSaveDc ?? c.spellcasting?.saveDC}
            />
            <Stat
              name="Ability"
              value={
                words(c.spellcastingAbility ?? c.spellcasting?.ability) || "—"
              }
            />
          </div>
          <Resources
            resources={rows(c.resources).filter((r) =>
              /slot/i.test(r.id + " " + r.name),
            )}
          />
          <Search
            value={query}
            onChange={setQuery}
            placeholder="Find a spell"
          />
          {spells.length ? (
            spells.map((s) => {
              const action = actions.find((a) => a.command?.spellId === s.id);
              return (
                <div className="spell-card" key={s.id}>
                  <button className="spell-heading" onClick={() => inspect(s)}>
                    <span className="spell-level">
                      {s.level === 0 ? "✧" : (s.level ?? "?")}
                    </span>
                    <span>
                      <strong>{s.name}</strong>
                      <small>
                        {s.level === 0 ? "Cantrip" : `Level ${s.level ?? "?"}`}{" "}
                        · {s.school || "School unrecorded"}
                      </small>
                    </span>
                    {s.prepared && <span className="chip">Prepared</span>}
                    <Icon name="arrow" size={16} />
                  </button>
                  <div className="spell-spec">
                    <span>{s.castingTime || "Time unknown"}</span>
                    <span>{s.range || "Range unknown"}</span>
                    <span>
                      {Array.isArray(s.components)
                        ? s.components.join(", ")
                        : s.components || "Components unknown"}
                    </span>
                  </div>
                  <p>{s.description}</p>
                  {action?.status === "unknown" && (
                    <p className="fine">{action.reason}</p>
                  )}
                  <div className="card-footer">
                    <span>
                      {s.duration || "Duration unknown"}
                      {s.concentration ? " · Concentration" : ""}
                      {s.ritual ? " · Ritual" : ""}
                    </span>
                    <button
                      className="secondary compact"
                      disabled={
                        action?.status === "unavailable" ||
                        action?.status === "unknown"
                      }
                      onClick={() =>
                        intent(
                          action || {
                            name: `Cast ${s.name}`,
                            description: s.description,
                            status: "conditional",
                            cost: s.level
                              ? `One level ${s.level} spell slot, if eligible`
                              : "No spell slot",
                            actionType: s.castingTime,
                            command: {
                              kind: "action",
                              actionId: "cast",
                              spellId: s.id,
                            },
                            input: `I want to cast ${s.name}.`,
                          },
                        )
                      }
                    >
                      Cast
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <Empty title="No spells recorded" icon="spark">
              This character may use martial features instead. Select Features
              to review their abilities.
            </Empty>
          )}
        </>
      ) : (
        <>
          <Resources
            resources={rows(c.resources).filter(
              (r) => !/slot/i.test(r.id + " " + r.name),
            )}
          />
          {features.length ? (
            features.map((f) => {
              const action = actions.find(
                (a) => a.id === f.id || a.command?.actionId === f.id,
              );
              return (
                <div className="feature-card" key={f.id}>
                  <div className="heading-inline">
                    <h3>{f.name}</h3>
                    <span className="chip">{f.actionType || "Feature"}</span>
                  </div>
                  <p>{f.description || f.effect}</p>
                  <div className="card-footer">
                    <button className="text-button" onClick={() => inspect(f)}>
                      Read details
                    </button>
                    {action && (
                      <button
                        className="secondary compact"
                        disabled={action.status === "unavailable"}
                        onClick={() => intent(action)}
                      >
                        Use feature
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <Empty title="No features recorded" icon="spark">
              Supported class and ancestry features appear here.
            </Empty>
          )}
        </>
      )}
    </div>
  );
}
function ActionsPanel({
  actions,
  inspect,
  intent,
  busy,
  onFreeform,
}: {
  actions: Row[];
  inspect: (r: Row) => void;
  intent: (r: Row) => void;
  busy: boolean;
  onFreeform: () => void;
}) {
  const [filter, setFilter] = useState("all");
  const show = actions.filter(
    (a) =>
      filter === "all" || String(a.actionType).toLowerCase().includes(filter),
  );
  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">AT YOUR DISPOSAL</span>
        <h2>Actions</h2>
        <p>
          Useful options for this moment. Your imagination is not limited to
          these cards.
        </p>
      </div>
      <div className="filter-bar wrap">
        {["all", "action", "bonus", "reaction"].map((f) => (
          <button
            key={f}
            className={filter === f ? "selected" : ""}
            onClick={() => setFilter(f)}
          >
            {words(f)}
          </button>
        ))}
      </div>
      {show.length ? (
        show.map((a) => (
          <div
            className={`action-card ${a.status === "unavailable" ? "unavailable" : ""}`}
            key={a.id}
          >
            <div className="heading-inline">
              <h3>{a.name}</h3>
              <span className={`availability ${a.status || "unknown"}`}>
                <span className="dot" />
                {words(a.status || "unknown")}
              </span>
            </div>
            <div className="action-cost">
              <span>{a.actionType || "Timing unknown"}</span>
              <span>{a.cost || "Cost requires adjudication"}</span>
            </div>
            <p>
              {a.reason ||
                a.description ||
                "Resolve the fictional requirements before acting."}
            </p>
            <div className="card-footer">
              <button className="text-button" onClick={() => inspect(a)}>
                Inspect
              </button>
              <button
                className="secondary compact"
                disabled={
                  busy || a.status === "unavailable" || a.status === "unknown"
                }
                onClick={() => intent(a)}
              >
                Choose action
                <Icon name="arrow" size={14} />
              </button>
            </div>
          </div>
        ))
      ) : (
        <Empty title="No listed actions" icon="sword">
          Describe what you want to try in the conversation.
        </Empty>
      )}
      <button className="creative-action" onClick={onFreeform}>
        <Icon name="spark" />
        <div>
          <strong>Try something else</strong>
          <span>Describe any creative action in the conversation.</span>
        </div>
        <Icon name="arrow" size={18} />
      </button>
    </div>
  );
}
function MapCanvas({
  map,
  markers = [],
  initial = {},
  onViewChange,
  onSelect,
}: {
  map: Row;
  markers?: Row[];
  initial?: Row;
  onViewChange?: (v: Row) => void;
  onSelect?: (m: Row) => void;
}) {
  const [zoom, setZoom] = useState(
      typeof initial.zoom === "number" ? initial.zoom : 1,
    ),
    [pan, setPan] = useState({ x: initial.x || 0, y: initial.y || 0 }),
    [grid, setGrid] = useState(typeof initial.grid === "boolean" ? initial.grid : !map.asset),
    [selected, setSelected] = useState<Row | null>(null);
  const drag = useRef<Row | null>(null),
    svg = useRef<SVGSVGElement>(null);
  const width = map.width || 800,
    height = map.height || 520,
    unit = map.gridSize || 40;
  const latestView = useRef({ zoom, x: pan.x, y: pan.y, grid }),
    saveView = useRef(onViewChange),
    dirtyView = useRef(false),
    firstView = useRef(true);
  latestView.current = { zoom, x: pan.x, y: pan.y, grid };
  saveView.current = onViewChange;
  useEffect(
    () => () => {
      if (dirtyView.current) saveView.current?.(latestView.current);
    },
    [],
  );
  useEffect(() => {
    if (firstView.current) {
      firstView.current = false;
      return;
    }
    dirtyView.current = true;
    const timer = setTimeout(() => {
      saveView.current?.(latestView.current);
      dirtyView.current = false;
    }, 500);
    return () => clearTimeout(timer);
  }, [zoom, pan, grid]);
  const colors = (v: string) => (/^#[0-9a-f]{3,8}$/i.test(v) ? v : "#d5c7a7");
  return (
    <div className="map-display">
      <div className="map-controls">
        <button
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}
        >
          −
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button
          title="Zoom in"
          aria-label="Zoom in"
          onClick={() => setZoom((z) => Math.min(4, z + 0.2))}
        >
          +
        </button>
        <button
          className="fit"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
        >
          Fit map
        </button>
        <label>
          <input
            type="checkbox"
            checked={grid}
            onChange={(e) => setGrid(e.target.checked)}
          />
          Grid
        </label>
      </div>
      <svg
        ref={svg}
        className="map-canvas"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${map.name || "Scene"} ${map.asset ? "approved map" : "position diagram"}; drag empty space to pan`}
        onPointerDown={(e) => {
          if ((e.target as Element).closest("[data-marker]")) return;
          drag.current = { x: e.clientX, y: e.clientY, pan };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current || !svg.current) return;
          const r = svg.current.getBoundingClientRect();
          setPan({
            x:
              drag.current.pan.x +
              ((e.clientX - drag.current.x) * width) / r.width,
            y:
              drag.current.pan.y +
              ((e.clientY - drag.current.y) * height) / r.height,
          });
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        <defs>
          <pattern
            id={`grid-${map.id}`}
            width={unit}
            height={unit}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${unit} 0 L 0 0 0 ${unit}`}
              fill="none"
              stroke="#817963"
              strokeOpacity=".28"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width={width} height={height} fill="#e3d8bd" />
        <g
          transform={`translate(${pan.x} ${pan.y}) translate(${width / 2} ${height / 2}) scale(${zoom}) translate(${-width / 2} ${-height / 2})`}
        >
          {typeof map.asset === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(map.asset) && <image href={map.asset} x="0" y="0" width={width} height={height} preserveAspectRatio="xMidYMid meet" />}
          {rows(map.areas).map((a, i) => (
            <g key={a.id || i}>
              {Array.isArray(a.polygon) ? (
                <polygon
                  points={a.polygon
                    .map((p: any) =>
                      Array.isArray(p) ? p.join(",") : `${p.x},${p.y}`,
                    )
                    .join(" ")}
                  fill={colors(a.fill)}
                  stroke="#7e775f"
                  strokeWidth="1.5"
                />
              ) : (
                <rect
                  x={a.x}
                  y={a.y}
                  width={a.width}
                  height={a.height}
                  rx={a.rounded ? 8 : 1}
                  fill={colors(a.fill)}
                  stroke="#7e775f"
                  strokeWidth="1.5"
                />
              )}
              {a.label && (
                <text
                  x={a.x + a.width / 2}
                  y={a.y + a.height / 2 + 4}
                  textAnchor="middle"
                  className="map-area-label"
                >
                  {a.label}
                </text>
              )}
            </g>
          ))}
          {rows(map.lines).map((l, i) => (
            <line
              key={l.id || i}
              x1={l.x1}
              y1={l.y1}
              x2={l.x2}
              y2={l.y2}
              stroke={l.kind === "water" ? "#779f9f" : "#897e65"}
              strokeWidth={l.kind === "water" ? 12 : 3}
              strokeDasharray={l.kind === "path" ? "8 5" : undefined}
            />
          ))}
          {grid && (
            <rect
              width={width}
              height={height}
              fill={`url(#grid-${map.id})`}
              pointerEvents="none"
            />
          )}
          {rows(map.labels).map((l, i) => (
            <text
              x={l.x}
              y={l.y}
              key={l.id || i}
              className="map-label"
              textAnchor="middle"
            >
              {l.text}
            </text>
          ))}
          {markers
            .filter(
              (m) =>
                m.visible !== false &&
                typeof m.x === "number" &&
                typeof m.y === "number",
            )
            .map((m, i) => (
              <g
                key={m.id || i}
                data-marker="true"
                className="map-marker"
                role="button"
                tabIndex={0}
                aria-label={`Inspect ${m.name || "known marker"}`}
                transform={`translate(${m.x} ${m.y})`}
                onClick={() => {
                  setSelected(m);
                  onSelect?.(m);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelected(m);
                    onSelect?.(m);
                  }
                }}
              >
                <circle
                  r="13"
                  fill={m.type === "player" ? "#283c37" : "#816943"}
                  stroke="#fff6df"
                  strokeWidth="3"
                />
                <text
                  y="4"
                  textAnchor="middle"
                  fill="#fff6df"
                  fontSize="10"
                  fontFamily="sans-serif"
                >
                  {m.markerLabel || String(m.name || i + 1).slice(0, 1)}
                </text>
                {map.showMarkerNames !== false && <text y="29" textAnchor="middle" className="map-marker-label">
                  {m.name}
                </text>}
              </g>
            ))}
        </g>
        {map.showNorth !== false && !map.asset && <g className="map-north" transform={`translate(${width - 30} 30)`}>
          <path
            d="M0 22V0m-5 7 5-7 5 7"
            fill="none"
            stroke="#4d594c"
            strokeWidth="2"
          />
          <text y="-10" textAnchor="middle">
            N
          </text>
        </g>}
      </svg>
      {selected && (
        <div className="map-selection">
          <strong>{selected.name}</strong>
          <span>
            {selected.description || selected.status || "Known position"}
          </span>
          <button
            className="icon-button"
            onClick={() => setSelected(null)}
            aria-label="Dismiss marker"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      )}
      <p className="map-caption">
        {map.schematic ? "Reference schematic" : "Scene reference"} ·{" "}
        {map.scaleFeet ? `${map.scaleFeet} ft per square` : "Approximate scale"}{" "}
        · Viewing and panning never move a character.
      </p>
    </div>
  );
}
function AtlasPanel({
  view,
  content,
  inspect,
  preferences,
}: {
  view: Row;
  content: Row;
  inspect: (r: Row) => void;
  preferences: (v: Row) => Promise<any>;
}) {
  const [query, setQuery] = useState(""),
    [selected, setSelected] = useState<Row | null>(null);
  const locations = rows(view.known?.locations);
  const maps = rows(view.atlas?.maps || view.maps || []);
  const map =
    maps.find(
      (m) =>
        m.id === (selected?.mapId || content.atlas?.mapId || "atlas-orsaven"),
    ) || maps.find((m) => m.overview || m.public) || maps[0];
  const filtered = locations.filter((l) =>
    `${l.name} ${l.description} ${l.kind}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">THE WORLD AROUND YOU</span>
        <h2>Atlas</h2>
        <p>Shared geography and the places your character knows.</p>
      </div>
      <Search
        value={query}
        onChange={setQuery}
        placeholder="Find a known place"
      />
      {map && (
        <MapCanvas
          map={map}
          markers={locations.filter(
            (l) => l.mapId === map.id || (!l.mapId && map.overview),
          )}
          initial={view.preferences?.atlas}
          onViewChange={(p) => {
            preferences({ ...view.preferences, atlas: p }).catch(() => {});
          }}
          onSelect={setSelected}
        />
      )}
      <div className="location-list">
        {filtered.map((l) => (
          <button
            key={l.id}
            className={`location-row ${selected?.id === l.id ? "selected" : ""}`}
            onClick={() => setSelected(l)}
          >
            <span className="location-pin">
              <Icon name="compass" size={18} />
            </span>
            <div>
              <strong>{l.name}</strong>
              <small>{words(l.kind || "Known location")}</small>
            </div>
            <Icon name="arrow" size={16} />
          </button>
        ))}
      </div>
      {!filtered.length && (
        <Empty title="No matching known places" icon="compass">
          Undiscovered places stay outside this player view.
        </Empty>
      )}
      {selected && (
        <div className="location-detail">
          <span className="eyebrow">{words(selected.kind || "Location")}</span>
          <h3>{selected.name}</h3>
          <p>{selected.description || "No further description is known."}</p>
          <button className="text-button" onClick={() => inspect(selected)}>
            Open location details
          </button>
          {rows(view.known?.quests)
            .filter((q) => q.locationId === selected.id)
            .map((q) => (
              <button
                className="list-card"
                key={q.id}
                onClick={() => inspect(q)}
              >
                <div>
                  <strong>{q.title || q.name}</strong>
                  <small>{q.status}</small>
                </div>
                <Icon name="arrow" size={14} />
              </button>
            ))}
        </div>
      )}
      <p className="fine">
        {view.sourceImport ? "This approved source map is a reference. Locations and discoveries remain tied to accepted records." : "This alpha includes its reviewed starting region. Wider atlas assets require a permitted, versioned content release."}
      </p>
    </div>
  );
}
function ScenePanel({
  view,
  content,
  preferences,
}: {
  view: Row;
  content: Row;
  preferences: (v: Row) => Promise<any>;
}) {
  const maps = rows(view.atlas?.maps || view.maps || []),
    map = view.scene?.map || maps.find((m) => m.id === view.scene?.mapId);
  const positions = rows(view.scene?.markers).filter((marker) => marker.visible !== false && Number.isFinite(marker.x) && Number.isFinite(marker.y));
  const minX = Math.min(0, ...positions.map((marker) => marker.x)), minY = Math.min(0, ...positions.map((marker) => marker.y));
  const spanX = Math.max(1, ...positions.map((marker) => marker.x - minX)), spanY = Math.max(1, ...positions.map((marker) => marker.y - minY));
  const diagramScale = Math.min(620 / spanX, 340 / spanY, 8);
  const diagram = { id: "recorded-positions", name: "Recorded tactical positions", width: Math.max(500, spanX * diagramScale + 80), height: Math.max(300, spanY * diagramScale + 80), gridSize: Number.isFinite(view.scene?.coordinateScale) && view.scene.coordinateScale > 0 ? 5 * diagramScale / view.scene.coordinateScale : 40, scaleFeet: Number.isFinite(view.scene?.coordinateScale) && view.scene.coordinateScale > 0 ? 5 : undefined, showNorth: false, showMarkerNames: false };
  const diagramMarkers = positions.map((marker, index) => ({ ...marker, x: (marker.x - minX) * diagramScale + 40, y: (marker.y - minY) * diagramScale + 40, markerLabel: index + 1, description: `Recorded coordinates ${marker.x}, ${marker.y}${marker.description ? ` · ${marker.description}` : ""}` }));
  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">THE PRESENT MOMENT</span>
        <h2>{view.scene?.name || "Scene map"}</h2>
        <p>
          {view.scene?.mapDescription ||
            "A reference to your surroundings and accepted positions."}
        </p>
      </div>
      {map ? (
        <MapCanvas
          map={map}
          markers={rows(view.scene?.markers)}
          initial={view.preferences?.sceneMap}
          onViewChange={(p) => {
            preferences({ ...view.preferences, sceneMap: p }).catch(() => {});
          }}
        />
      ) : positions.length > 0 ? <><MapCanvas map={diagram} markers={diagramMarkers} initial={{ grid: true }} /><p className="fine">Position reference from the recorded coordinates. Numbers match the list below. No terrain, cover or travel distances are inferred.</p></> : (
        <Empty title="No current map" icon="map">
          A map will appear when a verified scene reference is available. Your
          conversation and saved positions remain authoritative.
        </Empty>
      )}
      {view.combat && (
        <div className="sheet-section">
          <div className="heading-inline">
            <h3>Initiative</h3>
            <span className="chip">Round {view.combat.round ?? "—"}</span>
          </div>
          {rows(view.combat.initiative || view.combat.order).map((a, i) => (
            <div
              className={`initiative-row ${view.combat.currentActorId === a.id ? "current" : ""}`}
              key={a.id || i}
            >
              <strong>{a.total ?? a.initiative ?? "—"}</strong>
              <span>{a.name || a.actorName || "Known actor"}</span>
              {view.combat.currentActorId === a.id && (
                <span className="chip">Current turn</span>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="sheet-section">
        <h3>Known positions</h3>
        {rows(view.scene?.markers).length ? (
          rows(view.scene?.markers).map((m, i) => (
            <div className="position-row" key={m.id || i}>
              <span>{!map && positions.length > 0 ? `${positions.findIndex((marker) => marker.id === m.id) + 1}. ` : ""}{m.name}</span>
              <small>
                {m.description ||
                  m.positionLabel ||
                  (typeof m.x === "number" && typeof m.y === "number"
                    ? `Map coordinates ${m.x}, ${m.y}`
                    : "Position not verified")}
              </small>
            </div>
          ))
        ) : (
          <p className="muted">No tactical markers are recorded.</p>
        )}
      </div>
      <p className="fine">
        Display only. Map gestures do not target, attack, move, or advance time.
        Hidden creatures and intentions are never shown here.
      </p>
    </div>
  );
}
function JournalPanel({
  view,
  api,
  onError,
  onInclude,
  onRefresh,
  intent,
}: {
  view: Row;
  api: (m: string, a?: Row) => Promise<any>;
  onError: (m: string) => void;
  onInclude: (s: string) => void;
  onRefresh: () => Promise<any>;
  intent: (r: Row) => void;
}) {
  const recovered = unsavedNoteDrafts.get(view.id) || null;
  const [section, setSection] = useState("notes"),
    [query, setQuery] = useState(""),
    [notes, setNotes] = useState<Row[]>(rows(view.notes)),
    [selected, setSelected] = useState<string | null>(recovered?.id || null),
    [editor, setEditor] = useState<Row | null>(recovered),
    [status, setStatus] = useState(recovered ? "Unsaved draft recovered" : ""),
    [dirty, setDirty] = useState(!!recovered);
  const current = useRef<Row | null>(recovered),
    dirtyRef = useRef(!!recovered),
    queue = useRef(Promise.resolve()),
    saving = useRef(false),
    mounted = useRef(true);
  const persist = useCallback(() => {
    if (!dirtyRef.current || !current.current) return queue.current;
    const snapshot = { ...current.current };
    dirtyRef.current = false;
    saving.current = true;
    if (mounted.current) setStatus("Saving…");
    queue.current = queue.current.then(async () => {
      try {
        const r = await api("saveNote", {
          campaignId: view.id,
          id: snapshot.id,
          title: snapshot.title,
          body: snapshot.body,
          tags: snapshot.tags || [],
          expectedRevision:
            current.current?.id === snapshot.id
              ? (current.current?.revision ?? snapshot.revision)
              : snapshot.revision,
        });
        const saved =
          r.note || rows(r.notes).find((n: Row) => n.id === snapshot.id) || r;
        const merged = {
          ...snapshot,
          ...saved,
          revision: saved.revision ?? snapshot.revision + 1,
        };
        if (current.current?.id === snapshot.id) {
          current.current = { ...current.current, revision: merged.revision };
          if (mounted.current)
            setEditor((e) =>
              e?.id === snapshot.id ? { ...e, revision: merged.revision } : e,
            );
        }
        if (
          unsavedNoteDrafts.get(view.id)?.body === snapshot.body &&
          unsavedNoteDrafts.get(view.id)?.title === snapshot.title
        )
          unsavedNoteDrafts.delete(view.id);
        if (mounted.current) {
          setNotes((n) => [...n.filter((x) => x.id !== merged.id), merged]);
          setStatus(dirtyRef.current ? "Unsaved changes" : "Saved locally");
          setDirty(dirtyRef.current);
        }
      } catch (e: any) {
        dirtyRef.current = true;
        if (mounted.current) {
          setStatus("Not saved");
          setDirty(true);
        }
        onError(`Your note could not be saved: ${e.message}`);
      } finally {
        saving.current = false;
      }
    });
    return queue.current;
  }, [view.id, api, onError]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      persist();
    };
  }, [persist]);
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(persist, 650);
    return () => clearTimeout(timer);
  }, [editor, dirty, persist]);
  const choose = async (note: Row) => {
    if (note.id === current.current?.id) return;
    await persist();
    if (dirtyRef.current) return;
    setSelected(note.id);
    setEditor(note);
    current.current = note;
    dirtyRef.current = false;
    setDirty(false);
    setStatus(note.revision ? "Saved locally" : "New note");
  };
  const update = (values: Row) => {
    const next = { ...current.current, ...values };
    current.current = next;
    unsavedNoteDrafts.set(view.id, next);
    setEditor(next);
    dirtyRef.current = true;
    setDirty(true);
    setStatus("Unsaved changes");
  };
  const add = () =>
    choose({
      id: makeId(),
      title: "Untitled note",
      body: "",
      tags: [],
      revision: 0,
    });
  const journal = rows(view.journal || view.history).filter((j) =>
    `${j.title || ""} ${j.summary || j.text || j.assistant || ""}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <div className="panel">
      <div className="panel-heading">
        <span className="eyebrow">WORDS TO RETURN TO</span>
        <h2>Notes & journal</h2>
        <p>Your thoughts beside the record of what actually happened.</p>
      </div>
      <div className="segmented">
        <button
          className={section === "notes" ? "active" : ""}
          onClick={() => {
            persist();
            setSection("notes");
          }}
        >
          My notes
        </button>
        <button
          className={section === "journal" ? "active" : ""}
          onClick={() => {
            persist();
            setSection("journal");
          }}
        >
          Campaign journal
        </button>
        <button className={section === "world" ? "active" : ""} onClick={() => { persist(); setSection("world"); }}>World records</button>
      </div>
      <Search
        value={query}
        onChange={setQuery}
        placeholder={
          section === "notes" ? "Find a note" : section === "world" ? "Find a disclosed record" : "Find an accepted event"
        }
      />
      {section === "world" ? <div className="world-records"><p className="fine">Disclosed campaign records retain their accepted source references. Independent plans advance only through actual events and fictional time.</p>{[...rows(view.domains?.disclosedRecords), ...rows(view.domains?.knownFacts)].filter((record) => `${record.statement || ""} ${record.kind || ""}`.toLowerCase().includes(query.toLowerCase())).map((record, index) => <article className="journal-entry" key={record.id || record.factId || index}><span className="chip">{words(record.kind || "Known fact")}</span><p>{record.statement}</p>{record.asOf && <small>As of: {typeof record.asOf === "string" ? record.asOf : `Day ${record.asOf.day ?? "—"}`}</small>}{record.sourceEvent && <p className="fine">Source: {typeof record.sourceEvent === "string" ? record.sourceEvent : record.sourceEvent.id || record.sourceEvent.path || "Accepted event"}</p>}</article>)}{!rows(view.domains?.disclosedRecords).length && !rows(view.domains?.knownFacts).length && <Empty title="No disclosed world records" icon="book">Estates, markets, relationships and known history appear here when the accepted records disclose them.</Empty>}</div> : section === "notes" ? (
        <>
          <div className="heading-inline space">
            <span className="caption">Personal notes · autosaved</span>
            <button className="text-button" onClick={add}>
              <Icon name="plus" size={15} />
              New note
            </button>
          </div>
          <div className="note-list">
            {notes
              .filter((n) =>
                `${n.title} ${n.body} ${(n.tags || []).join(" ")}`
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              )
              .map((n) => (
                <button
                  key={n.id}
                  className={`note-tile ${n.id === selected ? "selected" : ""}`}
                  onClick={() => choose(n)}
                >
                  <strong>{n.title || "Untitled note"}</strong>
                  <small>{String(n.body || "Empty note").slice(0, 95)}</small>
                </button>
              ))}
          </div>
          {editor ? (
            <div className="note-editor">
              <label>
                Title
                <input
                  value={editor.title}
                  onChange={(e) => update({ title: e.target.value })}
                  onBlur={() => persist()}
                  maxLength={160}
                />
              </label>
              <label className="note-body-label">
                Your notes
                <textarea
                  value={editor.body}
                  onChange={(e) => update({ body: e.target.value })}
                  onBlur={() => persist()}
                  placeholder="A suspicion, a promise, a name to remember…"
                  rows={10}
                />
              </label>
              <label>
                Tags or known place names
                <input
                  value={(editor.tags || []).join(", ")}
                  onChange={(e) =>
                    update({
                      tags: e.target.value
                        .split(",")
                        .map((x) => x.trim())
                        .filter(Boolean),
                    })
                  }
                  onBlur={() => persist()}
                  placeholder="Orsaven, people, questions"
                />
              </label>
              <div className="card-footer">
                <span
                  className={`caption ${status === "Not saved" ? "danger-text" : ""}`}
                  role="status"
                >
                  {status}
                </span>
                <button
                  className="text-button"
                  disabled={!editor.body.trim()}
                  onClick={() =>
                    onInclude(
                      `My personal note (a hypothesis, not established fact):\n${editor.title}\n${editor.body}`,
                    )
                  }
                >
                  <Icon name="link" size={15} />
                  Include in next message
                </button>
              </div>
            </div>
          ) : (
            <Empty
              title={notes.length ? "Select a note" : "Leave yourself a note"}
              icon="book"
            >
              Your hypotheses stay separate from world truth and NPC knowledge.
              <button className="secondary compact" onClick={add}>
                Write a note
              </button>
            </Empty>
          )}
        </>
      ) : (
        <>
          <p className="fine">
            Accepted events only. Personal notes never change this record.
          </p>
          {journal.length ? (
            journal.map((j, i) => (
              <article className="journal-entry" key={j.id || j.requestId || i}>
                <span className="journal-turn">
                  Turn {j.revision ?? j.turn ?? i + 1}
                </span>
                <h3>{j.title || j.summary || "Recorded event"}</h3>
                <p>{j.text || j.assistant || j.description || j.input}</p>
                <button
                  className="text-button"
                  onClick={() =>
                    document
                      .getElementById(`turn-${j.revision ?? j.turn ?? i}`)
                      ?.scrollIntoView({ behavior: "smooth", block: "center" })
                  }
                >
                  View conversation
                  <Icon name="arrow" size={14} />
                </button>
              </article>
            ))
          ) : (
            <Empty title="A story waiting to be written" icon="book">
              Accepted events will appear after play. Your starting
              configuration is not a past adventure.
            </Empty>
          )}
          {rows(view.known?.quests).length > 0 && (
            <div className="sheet-section">
              <h3>Known quests</h3>
              {rows(view.known.quests).map((q) => (
                <div className="quest-card" key={q.id}>
                  <span className="chip">{words(q.status || "Known")}</span>
                  <h3>{q.title || q.name}</h3>
                  <p>{q.description || q.summary}</p>
                  {(q.terms || q.offeredTerms) && (
                    <div className="quest-terms">
                      <strong>
                        {q.terms ? "Accepted terms" : "Offered terms"}
                      </strong>
                      <p>{q.terms || q.offeredTerms}</p>
                    </div>
                  )}
                  {["offered", "deferred", "declined"].includes(q.status) && (
                    <div className="button-row">
                      {["accepted", "declined", "deferred"].map((status) => (
                        <button
                          key={status}
                          className="secondary compact"
                          onClick={() =>
                            intent({
                              name: `${status === "accepted" ? "Accept" : status === "declined" ? "Decline" : "Defer"} ${q.title || q.name}`,
                              status: "conditional",
                              description:
                                "This records your explicit choice about the offered quest.",
                              command: {
                                kind: "action",
                                actionId: "quest-choice",
                                options: { questId: q.id, status },
                              },
                              input: `I ${status === "accepted" ? "accept" : status === "declined" ? "decline" : "defer"} the offered quest ${q.title || q.name}.`,
                            })
                          }
                        >
                          {status === "accepted"
                            ? "Accept"
                            : status === "declined"
                              ? "Decline"
                              : "Defer"}
                        </button>
                      ))}
                    </div>
                  )}
                  {rows(q.rewards)
                    .filter(
                      (r) => r.available === true || r.status === "available",
                    )
                    .map((r) => (
                      <button
                        key={r.id}
                        className="secondary compact"
                        onClick={() =>
                          intent({
                            name: `Claim ${r.name || "reward"}`,
                            status: "conditional",
                            description:
                              r.description ||
                              "The recorded completion and payer conditions must be verified before payment.",
                            command: {
                              kind: "action",
                              actionId: "claim-reward",
                              options: { questId: q.id, rewardId: r.id },
                            },
                            input: `I claim the offered reward for ${q.title || q.name}.`,
                          })
                        }
                      >
                        Claim {r.name || "reward"}
                      </button>
                    ))}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
function RollInput({
  request,
  onSubmit,
}: {
  request: Row;
  onSubmit: (faces: number[]) => Promise<any>;
}) {
  const [raw, setRaw] = useState("");
  const roll = request.requiredRoll,
    faces = raw.split(/[ ,]+/).filter(Boolean).map(Number);
  const valid =
    faces.length === roll.count &&
    faces.every((n) => Number.isInteger(n) && n >= 1 && n <= roll.sides);
  return (
    <form
      className="roll-input"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit(faces);
      }}
    >
      <label>
        {words(roll.purpose)} · {roll.count}d{roll.sides}
        {roll.modifier ? ` ${signed(roll.modifier)}` : ""}
        {roll.dc != null ? ` · DC ${roll.dc}` : ""}
        <input
          aria-label="Your actual die faces"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder={
            roll.count === 1
              ? "Die face"
              : `${roll.count} faces, separated by commas`
          }
          inputMode="numeric"
          autoComplete="off"
        />
      </label>
      <button className="secondary compact" disabled={!valid}>
        Record & resume
      </button>
    </form>
  );
}
function Modal({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prior = document.activeElement as HTMLElement;
    const focusable = () =>
      Array.from(
        ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input,select,textarea,[tabindex="0"]',
        ) || [],
      ).filter((element) => element.getClientRects().length > 0);
    focusable()[0]?.focus();
    function trap(e: KeyboardEvent) {
      if (e.key !== "Tab") return;
      const items = focusable();
      const first = items[0],
        last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
    ref.current?.addEventListener("keydown", trap);
    return () => {
      ref.current?.removeEventListener("keydown", trap);
      prior?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        ref={ref}
      >
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
function CreateForm(props: {
  homebrew: Row;
  starters: Row[];
  content: Row;
  onPreview: (choices: Row) => Promise<any>;
  onCreate: (data: Row) => Promise<any>;
  onCancel: () => void;
  onChooseFolder: () => Promise<any>;
  saveFolder?: string;
}) {
  const [mode, setMode] = useState("custom"),
    [homebrewSelection, setHomebrewSelection] = useState(() => selectionFrom(props.homebrew.defaultSelection)),
    [martialEnrollment, setMartialEnrollment] = useState(false);
  const create = (data: Row) => props.onCreate({ ...data, homebrewSelection, martialEnrollment: homebrewSelection.martialPoints && martialEnrollment });
  return (
    <div className="creation-flow">
      <details className="creation-rules"><summary>Campaign homebrew · {homebrewSelection.preset === "standard-2014" ? "Standard 2014" : homebrewSelection.preset === "campaign-homebrew" ? "All three homebrew options" : "Custom selection"}</summary><HomebrewRulesSelector definitions={rows(props.homebrew.definitions)} value={homebrewSelection} onChange={setHomebrewSelection} enrollment={martialEnrollment} onEnrollment={setMartialEnrollment} /></details>
      <div
        className="creation-mode"
        role="group"
        aria-label="Character creation mode"
      >
        <button
          type="button"
          className={mode === "custom" ? "active" : ""}
          aria-pressed={mode === "custom"}
          onClick={() => setMode("custom")}
        >
          Build a character
        </button>
        <button
          type="button"
          className={mode === "preset" ? "active" : ""}
          aria-pressed={mode === "preset"}
          onClick={() => setMode("preset")}
        >
          Use a preset
        </button>
      </div>
      <div hidden={mode !== "custom"}>
        <CharacterCreator
          catalog={props.content.characterOptions || {}}
          content={props.content}
          onPreview={props.onPreview}
          onCreate={create}
          onCancel={props.onCancel}
          onChooseFolder={props.onChooseFolder}
          saveFolder={props.saveFolder}
        />
      </div>
      <div hidden={mode !== "preset"} className="creation-preset">
        <PresetCreateForm {...props} onCreate={create} />
      </div>
    </div>
  );
}
function PresetCreateForm({
  starters,
  content,
  onCreate,
  onCancel,
  onChooseFolder,
  saveFolder,
}: {
  starters: Row[];
  content: Row;
  onCreate: (data: Row) => Promise<any>;
  onCancel: () => void;
  onChooseFolder: () => Promise<any>;
  saveFolder?: string;
}) {
  const [name, setName] = useState(""),
    [characterName, setCharacterName] = useState(""),
    [starterId, setStarterId] = useState(starters[0]?.id || ""),
    [delegateDice, setDelegateDice] = useState(false),
    [working, setWorking] = useState(false),
    [error, setError] = useState("");
  const selected = starters.find((s) => s.id === starterId);
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        setWorking(true);
        setError("");
        try {
          await onCreate({
            name: name.trim(),
            characterName: characterName.trim(),
            starterId,
            delegateDice,
          });
        } catch (e: any) {
          setError(e.message);
        } finally {
          setWorking(false);
        }
      }}
    >
      <div className="form-columns">
        <label>
          Campaign name
          <input
            autoComplete="off"
            required
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="A name for your journey"
          />
        </label>
        <label>
          Character name
          <input
            autoComplete="off"
            required
            maxLength={80}
            value={characterName}
            onChange={(e) => setCharacterName(e.target.value)}
            placeholder="Who will you be?"
          />
        </label>
      </div>
      <fieldset>
        <legend>Choose a starting character</legend>
        <div className="starter-options">
          {starters.map((s) => (
            <label
              key={s.id}
              className={`starter-option ${starterId === s.id ? "selected" : ""}`}
            >
              <input
                type="radio"
                name="starter"
                value={s.id}
                checked={starterId === s.id}
                onChange={() => setStarterId(s.id)}
              />
              <Icon
                name={
                  /wizard|mage|cleric/i.test(s.class || s.id)
                    ? "spark"
                    : "sword"
                }
                size={24}
              />
              <span>
                <strong>{s.name || s.class || s.id}</strong>
                <small>
                  {s.class} · Level {s.level ?? s.character?.level ?? "—"}
                </small>
                <p>{s.description}</p>
              </span>
            </label>
          ))}
        </div>
        {!starters.length && (
          <p className="danger-text">
            No validated starting package is available. Campaign creation is
            held until content can be loaded.
          </p>
        )}
      </fieldset>
      {selected?.character && (
        <div className="review-box">
          <span className="eyebrow">Starting character</span>
          <DetailRows
            data={{
              Ancestry: selected.character.ancestry,
              Background: selected.character.background,
              "Hit points": selected.character.hp?.max,
              "Armor class": selected.character.ac,
              Rules: content.rules?.name || "2014 rules + selected setting",
            }}
          />
        </div>
      )}
      <label className="checkbox-label">
        <input
          type="checkbox"
          checked={delegateDice}
          onChange={(e) => setDelegateDice(e.target.checked)}
        />
        <span>
          <strong>Let the game roll my character’s dice</strong>
          <small>
            Genuine rolls are saved and shown. Otherwise, you provide your rolls
            when a check is called for. This never delegates your choices or
            resource spending.
          </small>
        </span>
      </label>
      <div className="save-location">
        <Icon name="folder" />
        <div>
          <strong>Save location</strong>
          <small>{saveFolder || "Your local application data folder"}</small>
        </div>
        <button
          type="button"
          className="text-button"
          disabled={working}
          onClick={() => onChooseFolder().catch((e) => setError(e.message))}
        >
          Change folder
        </button>
      </div>
      <p className="fine">
        Creating a campaign initializes your character and opening situation. It
        does not accept a quest or invent earlier adventures. You can use
        references offline and connect ChatGPT when ready to play.
      </p>
      {error && (
        <p role="alert" className="inline-error">
          {error}
        </p>
      )}
      <div className="modal-actions">
        <button
          type="button"
          className="secondary"
          onClick={onCancel}
          disabled={working}
        >
          Cancel
        </button>
        <button
          className="primary"
          disabled={
            working || !starterId || !name.trim() || !characterName.trim()
          }
        >
          {working ? "Creating…" : "Create campaign"}
          <Icon name="arrow" size={16} />
        </button>
      </div>
    </form>
  );
}
function IntentForm({
  action,
  view,
  busy,
  onSubmit,
}: {
  action: Row;
  view: Row;
  busy: boolean;
  onSubmit: (input: string, command: Row) => Promise<any>;
}) {
  const command = action.command || { kind: "chat" },
    kind = command.actionId || action.id;
  const [target, setTarget] = useState(command.targetId || ""),
    [location, setLocation] = useState(command.locationId || ""),
    [spellId, setSpellId] = useState(command.spellId || ""),
    [attackId, setAttackId] = useState(command.attackId || ""),
    [details, setDetails] = useState(""),
    [transferTo, setTransferTo] = useState(command.options?.toId || ""),
    [transferQuantity, setTransferQuantity] = useState(
      command.options?.quantity ?? 0,
    ),
    [helperId, setHelperId] = useState(command.options?.helperIds?.[0] || ""),
    [escortIds, setEscortIds] = useState<string[]>(
      command.options?.escortIds || [],
    ),
    [slot, setSlot] = useState(
      command.options?.slotLevel ||
        rows(view.character?.spells).find((s) => s.id === command.spellId)
          ?.level ||
        1,
    ),
    [hitDice, setHitDice] = useState(command.options?.hitDice ?? 0),
    [restActorIds, setRestActorIds] = useState<string[]>(command.options?.actorIds || [view.character.id]),
    [restAllocations, setRestAllocations] = useState<Row>(command.options?.hitDiceByActor || {}),
    [restContext, setRestContext] = useState(command.options?.context || view.scene?.restContext || ""),
    [motionless, setMotionless] = useState(command.options?.motionless === true),
    [martialPoints, setMartialPoints] = useState(command.options?.points || 1),
    [martialSkill, setMartialSkill] = useState(command.skillId || ""),
    [acceptRevival, setAcceptRevival] = useState(false),
    [authorizeRevivalCosts, setAuthorizeRevivalCosts] = useState(false),
    [usePact, setUsePact] = useState(
      command.options?.slotResourceId === "pactMagic",
    ),
    [castingClassId, setCastingClassId] = useState(
      command.options?.castingClassId || "",
    ),
    [hitDiceByClass, setHitDiceByClass] = useState<Row>(
      command.options?.hitDiceByClass || {},
    ),
    [recoverHitDiceByClass, setRecoverHitDiceByClass] = useState<Row>(
      command.options?.recoverHitDiceByClass || {},
    ),
    [destination, setDestination] = useState<Row>(
      command.options?.destination || { x: "", y: "" },
    );
  const weightedRest = !!view.rules?.homebrew?.weightedRests && ["short-rest", "overnight-rest"].includes(kind);
  const martialPool = rows(view.character?.resources).find((resource) => resource.id === "martialPoints");
  const martialSkills = rows(view.character?.skills).filter((skill) => skill.proficient === false && !skill.expertise);
  const revivalOpportunity = rows(view.revivalOpportunities).find((opportunity) => opportunity.id === command.options?.attemptId && opportunity.targetId === command.targetId);
  const homebrewValid = (kind !== "revival-attempt" || (!!revivalOpportunity && acceptRevival && authorizeRevivalCosts)) && (!weightedRest || (!!restContext && restActorIds.length > 0)) && (kind !== "martial-exploit" || (!!martialSkill && Number.isInteger(martialPoints) && martialPoints >= 1 && martialPoints <= Math.min(10, martialPool?.current || 0)));
  const targets = [
    view.character,
    ...rows(view.scene?.markers),
    ...rows(view.party),
    ...rows(view.known?.actors),
  ].filter(
    (x, i, all) =>
      x &&
      x.name &&
      x.visible !== false &&
      all.findIndex((a) => a?.id === x.id) === i,
  );
  const spell = rows(view.character?.spells).find((s) => s.id === spellId);
  const castingProfiles = rows(spell?.castingProfiles).filter(
    (profile) => profile.prepared !== false,
  );
  const hitDicePools = rows(view.character?.hitDice?.pools);
  const pactPool = rows(view.character?.resources).find(
    (r) => r.id === "pactMagic",
  );
  const missingHitDice = hitDicePools.reduce(
    (n, p) => n + Math.max(0, p.max - p.current),
    0,
  );
  const recoverCount = Math.min(
    missingHitDice,
    Math.max(1, Math.floor((view.character?.level || 1) / 2)),
  );
  const exactCommand =
    kind === "transfer"
      ? {
          ...command,
          options: {
            ...command.options,
            toId: transferTo,
            quantity: Number(transferQuantity),
          },
        }
      : command;
  const review = reviewIntent(exactCommand, view);
  const transferIsOutgoing =
    kind === "transfer" && command.options?.fromId === view.character.id;
  const transferTargets = [
    ...rows(view.party),
    ...rows(view.known?.actors),
  ].filter(
    (a, i, all) =>
      a.id !== view.character.id && all.findIndex((x) => x.id === a.id) === i,
  );
  const moneyKnown = ["gp", "sp", "cp"].every((k) =>
    Number.isSafeInteger(view.character.currency?.[k]),
  );
  const transferMaximum =
    command.options?.itemId === "currency:cp"
      ? moneyKnown
        ? view.character.currency.gp * 100 +
          view.character.currency.sp * 10 +
          view.character.currency.cp
        : undefined
      : rows(view.character.inventory).find(
          (i) => i.id === command.options?.itemId,
        )?.quantity;
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!review.valid || !homebrewValid) return;
        const next = { ...exactCommand };
        if (kind === "travel") next.options = { ...next.options, escortIds };
        if (kind === "mechanism" && command.options?.step === "lift")
          next.options = {
            ...next.options,
            helperIds: helperId ? [helperId] : [],
          };
        if (target) next.targetId = target;
        if (location) next.locationId = location;
        if (spellId) next.spellId = spellId;
        if (attackId) next.attackId = attackId;
        if (kind === "cast" && castingProfiles.length > 1)
          next.options = {
            ...next.options,
            castingClassId: castingClassId || castingProfiles[0].classId,
          };
        if (kind === "cast" && spell?.level > 0) {
          next.options = {
            ...next.options,
            slotLevel: Number(usePact ? pactPool?.slotLevel : slot),
          };
          if (usePact) next.options.slotResourceId = "pactMagic";
          else delete next.options.slotResourceId;
        }
        if (kind === "short-rest" && !weightedRest)
          next.options =
            hitDicePools.length > 1
              ? { ...next.options, hitDiceByClass }
              : { ...next.options, hitDice };
        if (weightedRest) {
          next.options = { ...next.options, ...restPlanOptions(restActors(view), restActorIds, restAllocations, restContext, motionless, kind === "overnight-rest") };
          if (kind === "overnight-rest") next.options = { ...next.options, qualifies: true, durationMinutes: 480 };
        }
        if (kind === "revival-attempt") next.options = { ...next.options, acceptRevival, authorizeCosts: authorizeRevivalCosts };
        if (kind === "martial-exploit") {
          next.skillId = martialSkill;
          next.options = { ...next.options, exploitId: "figure-it-out", points: Number(martialPoints) };
        }
        if (
          kind === "long-rest" &&
          hitDicePools.length > 1 &&
          missingHitDice > 0
        )
          next.options = { ...next.options, recoverHitDiceByClass };
        if (
          (kind === "move" || spellId === "misty-step") &&
          destination.x !== "" &&
          destination.y !== ""
        )
          next.options = {
            ...next.options,
            destination: { x: Number(destination.x), y: Number(destination.y) },
          };
        const targetName = targets.find((t) => t.id === target)?.name || target;
        const locationName =
          rows(view.known?.locations).find((l) => l.id === location)?.name ||
          location;
        const input = [
          review.summary ||
            action.input ||
            `I want to ${String(action.name || kind).toLowerCase()}.`,
          target ? `Target: ${targetName}.` : "",
          location ? `Destination: ${locationName}.` : "",
          spellId ? `Spell: ${spell?.name || spellId}.` : "",
          kind === "cast" && spell?.level > 0
            ? `Use one level ${usePact ? pactPool?.slotLevel : slot} ${usePact ? "Pact Magic" : "standard spell"} slot.`
            : "",
          kind === "short-rest" && !weightedRest
            ? hitDicePools.length > 1
              ? `Spend Hit Dice: ${hitDicePools.map((p) => `${hitDiceByClass[p.classId] || 0} ${p.classId} d${p.sides}`).join(", ")}.`
              : `Spend ${hitDice} Hit Dice.`
            : "",
          weightedRest ? `Rest participants: ${restActors(view).filter((actor) => restActorIds.includes(actor.id)).map((actor) => actor.name).join(", ")}. Context: ${restContext}. Hit Dice choices: ${JSON.stringify(restPlanOptions(restActors(view), restActorIds, restAllocations, restContext, motionless, kind === "overnight-rest").hitDiceByActor)}.` : "",
          kind === "martial-exploit" ? `Spend ${martialPoints} Martial Points on Figure It Out for ${martialSkill}.` : "",
          details,
        ]
          .filter(Boolean)
          .join(" ");
        onSubmit(input, next);
      }}
    >
      <p className="prose">
        {action.description ||
          action.reason ||
          "Your intention will be resolved against the current scene and selected rules."}
      </p>
      {transferIsOutgoing && (
        <div className="form-columns">
          <label>
            Recipient
            <select
              value={transferTo}
              onChange={(e) => setTransferTo(e.target.value)}
            >
              <option value="">Choose a known person</option>
              {transferTargets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            {command.options?.itemId === "currency:cp"
              ? "Amount in copper pieces"
              : "Quantity"}
            <input
              type="number"
              min="1"
              max={transferMaximum}
              step="1"
              value={transferQuantity || ""}
              onChange={(e) => setTransferQuantity(Number(e.target.value))}
            />
            <small>
              Available: {transferMaximum ?? "not recorded"}
              {command.options?.itemId === "currency:cp"
                ? " cp; 100 cp = 1 gp"
                : ""}
            </small>
          </label>
        </div>
      )}
      {review.required && (
        <section className="review-box" aria-label="Exact action confirmation">
          <h3>{review.title}</h3>
          {review.valid ? (
            <>
              <DetailRows data={review.fields} />
              {review.terms && (
                <div className="quest-terms">
                  <strong>Exact offered or accepted terms</strong>
                  <p>{review.terms}</p>
                </div>
              )}
            </>
          ) : (
            <p role="alert" className="danger-text">
              {review.error}
            </p>
          )}
        </section>
      )}
      <div className="intent-cost">
        <span>{action.actionType || "Timing requires adjudication"}</span>
        <strong>
          {action.cost ||
            "No cost is applied until the action is valid and accepted."}
        </strong>
      </div>
      {kind === "mechanism" && command.options?.step === "lift" && (
        <label>
          Requested helper
          <select
            value={helperId}
            onChange={(e) => setHelperId(e.target.value)}
          >
            <option value="">Choose a known person</option>
            {transferTargets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <small>
            The person must actually be present, capable, and independently
            willing to help.
          </small>
        </label>
      )}
      {kind === "travel" && (
        <label>
          Requested companions
          <select
            multiple
            value={escortIds}
            onChange={(e) =>
              setEscortIds(
                Array.from(
                  e.target.selectedOptions,
                  (option) => option.value,
                ).slice(0, 2),
              )
            }
          >
            {transferTargets
              .filter((a) => a.id !== command.options?.guideId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
          <small>
            Choose people who are present and have agreed to accompany you.
            {command.options?.approach === "water-hatch" &&
              " The skiff has room for one additional passenger beside you and the guide."}
          </small>
        </label>
      )}
      {["attack", "cast"].includes(kind) && (
        <label>
          Target
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Describe a target below</option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === "attack" && rows(view.character?.attacks).length > 0 && (
        <label>
          Attack
          <select
            value={attackId}
            onChange={(e) => setAttackId(e.target.value)}
          >
            <option value="">Choose an attack</option>
            {rows(view.character.attacks).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === "travel" && (
        <label>
          Destination
          <select
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          >
            <option value="">Describe your destination below</option>
            {rows(view.known?.locations).map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === "cast" && !command.spellId && (
        <label>
          Spell
          <select
            value={spellId}
            onChange={(e) => {
              setSpellId(e.target.value);
              const s = rows(view.character?.spells).find(
                (s) => s.id === e.target.value,
              );
              setSlot(s?.level || 1);
              setCastingClassId("");
            }}
          >
            <option value="">Choose a spell</option>
            {rows(view.character?.spells).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === "cast" && castingProfiles.length > 1 && (
        <label>
          Casting class
          <select
            value={castingClassId || castingProfiles[0].classId}
            onChange={(e) => setCastingClassId(e.target.value)}
          >
            {castingProfiles.map((profile) => (
              <option key={profile.classId} value={profile.classId}>
                {words(profile.classId)} ·{" "}
                {String(profile.ability).toUpperCase()} · attack{" "}
                {signed(profile.spellAttackModifier)} · save DC{" "}
                {profile.spellSaveDC}
              </option>
            ))}
          </select>
        </label>
      )}
      {kind === "cast" && spell?.level > 0 && (
        <>
          {pactPool && (
            <label>
              Spell slot pool
              <select
                value={usePact ? "pactMagic" : "standard"}
                onChange={(e) => setUsePact(e.target.value === "pactMagic")}
              >
                <option value="standard">Standard spell slots</option>
                <option value="pactMagic">
                  Pact Magic · level {pactPool.slotLevel} · {pactPool.current}/
                  {pactPool.max} remaining
                </option>
              </select>
            </label>
          )}
          {usePact ? (
            <p className="fine">
              Use one level {pactPool?.slotLevel} Pact Magic slot. Range, spell
              eligibility and the remaining pool are rechecked before spending.
            </p>
          ) : (
            <label>
              Spell slot level
              <select
                value={slot}
                onChange={(e) => setSlot(Number(e.target.value))}
              >
                {Array.from(
                  { length: 10 - (spell?.level || 1) },
                  (_, i) => (spell?.level || 1) + i,
                ).map((level) => {
                  const pool = rows(view.character?.resources).find(
                    (r) => r.id === `spellSlots${level}`,
                  );
                  return (
                    <option key={level} value={level}>
                      Level {level} · {pool?.current ?? 0} remaining
                    </option>
                  );
                })}
              </select>
            </label>
          )}
        </>
      )}
      {weightedRest && <HomebrewRestChoices actors={restActors(view)} actorIds={restActorIds} allocations={restAllocations} context={restContext} motionless={motionless} overnight={kind === "overnight-rest"} onActorIds={setRestActorIds} onAllocations={setRestAllocations} onContext={setRestContext} onMotionless={setMotionless} />}
      {kind === "martial-exploit" && <fieldset><legend>Figure It Out</legend><label>Nonproficient skill<select aria-label="Nonproficient skill" value={martialSkill} onChange={(event) => setMartialSkill(event.target.value)}><option value="">Choose the skill for this check</option>{martialSkills.map((skill) => <option value={skill.id} key={skill.id}>{skill.name || words(skill.id)}</option>)}</select></label><label>Martial Points to spend<input aria-label="Martial Points to spend" type="number" min={1} max={Math.min(10, martialPool?.current || 0)} step={1} value={martialPoints} onChange={(event) => setMartialPoints(Number(event.target.value))} /></label><p className="fine">Available: {martialPool?.current ?? 0} Martial Points. The runtime checks enrollment, eligibility, the actual check and the exact cost before spending. The resulting dice follow your configured authority.</p></fieldset>}
      {kind === "revival-attempt" && <div className="review-box"><h4>Recorded revival opportunity</h4><p>This uses the established method, timing and cost. The genuine roll and outcome are saved.</p><DetailRows data={{ Target: targets.find((actor) => actor.id === command.targetId)?.name, Method: revivalOpportunity?.method, Provider: targets.find((actor) => actor.id === revivalOpportunity?.providerId)?.name, "Duration (minutes)": revivalOpportunity?.durationMinutes }} />
        <h4>Exact recorded costs</h4>{rows(revivalOpportunity?.costs).length ? <ul>{rows(revivalOpportunity?.costs).map((cost, index) => <li key={index}>{cost.count ?? cost.quantity ?? cost.amount ?? "—"} × {cost.name || cost.itemId || cost.resourceId || cost.kind || "Recorded cost"}{cost.actorId ? ` from ${targets.find((actor) => actor.id === cost.actorId)?.name || "the recorded payer"}` : ""}</li>)}</ul> : <p>No costs are recorded for this opportunity.</p>}
        <label className="checkbox-label"><input type="checkbox" checked={acceptRevival} onChange={(event) => setAcceptRevival(event.target.checked)} /><span>I accept this revival attempt and its recorded consequences.</span></label><label className="checkbox-label"><input type="checkbox" checked={authorizeRevivalCosts} onChange={(event) => setAuthorizeRevivalCosts(event.target.checked)} /><span>I authorize the exact recorded costs shown above.</span></label>
        {!revivalOpportunity && <p className="inline-error">The disclosed revival opportunity is no longer available.</p>}
      </div>}
      {kind === "short-rest" && !weightedRest &&
        (hitDicePools.length > 1 ? (
          <fieldset>
            <legend>Hit Dice to spend</legend>
            <p className="fine">
              Choose the actual dice by class. Zero spends nothing from that
              pool.
            </p>
            {hitDicePools.map((pool) => (
              <label key={pool.classId}>
                {words(pool.classId)} Hit Dice · d{pool.sides}
                <select
                  value={hitDiceByClass[pool.classId] || 0}
                  onChange={(e) =>
                    setHitDiceByClass((old) => ({
                      ...old,
                      [pool.classId]: Number(e.target.value),
                    }))
                  }
                >
                  {Array.from({ length: pool.current + 1 }, (_, i) => (
                    <option key={i} value={i}>
                      {i === 0 ? "None" : `${i}d${pool.sides}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
        ) : (
          <label>
            Hit Dice to spend
            <select
              value={hitDice}
              onChange={(e) => setHitDice(Number(e.target.value))}
            >
              {Array.from(
                {
                  length:
                    (rows(view.character?.resources).find(
                      (r) => r.id === "hitDice",
                    )?.current ??
                      view.character?.hitDice?.current ??
                      0) + 1,
                },
                (_, i) => (
                  <option key={i} value={i}>
                    {i === 0
                      ? "None — do not spend Hit Dice"
                      : `${i} Hit ${i === 1 ? "Die" : "Dice"}`}
                  </option>
                ),
              )}
            </select>
          </label>
        ))}
      {kind === "long-rest" &&
        hitDicePools.length > 1 &&
        missingHitDice > 0 && (
          <fieldset>
            <legend>Recover Hit Dice by class</legend>
            <p className="fine">
              Allocate {recoverCount} recovered Hit{" "}
              {recoverCount === 1 ? "Die" : "Dice"}. A long rest does not
              restore every spent Hit Die.
            </p>
            {hitDicePools
              .filter((p) => p.current < p.max)
              .map((pool) => (
                <label key={pool.classId}>
                  Recover {words(pool.classId)} d{pool.sides}
                  <select
                    value={recoverHitDiceByClass[pool.classId] || 0}
                    onChange={(e) =>
                      setRecoverHitDiceByClass((old) => ({
                        ...old,
                        [pool.classId]: Number(e.target.value),
                      }))
                    }
                  >
                    {Array.from(
                      {
                        length:
                          Math.min(pool.max - pool.current, recoverCount) + 1,
                      },
                      (_, i) => (
                        <option key={i} value={i}>
                          {i}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              ))}
            <p className="fine">
              Selected:{" "}
              {Object.values(recoverHitDiceByClass).reduce(
                (n: number, v: any) => n + Number(v),
                0,
              )}{" "}
              / {recoverCount}
            </p>
          </fieldset>
        )}
      {(kind === "move" || spellId === "misty-step") && (
        <div className="form-columns">
          <label>
            Destination X · map coordinates
            <input
              type="number"
              min="0"
              value={destination.x}
              onChange={(e) =>
                setDestination((v) => ({ ...v, x: e.target.value }))
              }
            />
          </label>
          <label>
            Destination Y · map coordinates
            <input
              type="number"
              min="0"
              value={destination.y}
              onChange={(e) =>
                setDestination((v) => ({ ...v, y: e.target.value }))
              }
            />
          </label>
        </div>
      )}
      <label>
        Any other choices
        <textarea
          rows={3}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Describe your approach, target, or other relevant choices."
        />
      </label>
      {action.status === "conditional" && (
        <p className="fine">
          {action.reason ||
            "Range, targets, timing, or other fictional requirements still need resolution."}
        </p>
      )}
      <p className="fine">
        This submits your chosen action to the same process as a chat message. A
        valid use may spend the displayed resources. Required dice follow your
        configured authority.
      </p>
      <button
        className="primary full"
        disabled={
          busy ||
          !review.valid ||
          !homebrewValid ||
          action.status === "unavailable" ||
          action.status === "unknown"
        }
      >
        {busy ? "Resolving…" : "Submit this intention"}
        <Icon name="send" size={17} />
      </button>
    </form>
  );
}
function Settings({
  boot,
  view,
  busy,
  api,
  refresh,
  onNotice,
  onError,
  onView,
}: {
  boot: Row;
  view: Row | null;
  busy: boolean;
  api: (m: string, a?: Row) => Promise<any>;
  refresh: () => Promise<any>;
  onNotice: (m: string) => void;
  onError: (m: string) => void;
  onView: (v: Row) => void;
}) {
  const [working, setWorking] = useState(""),
    [model, setModel] = useState(boot.model || ""),
    [update, setUpdate] = useState<Row | null>(null),
    [homebrewSelection, setHomebrewSelection] = useState(() => selectionFrom(view?.rules?.homebrew)),
    [homebrewReview, setHomebrewReview] = useState<Row | null>(null),
    [sourceReview, setSourceReview] = useState<Row | null>(null);
  useEffect(() => { setHomebrewSelection(selectionFrom(view?.rules?.homebrew)); setHomebrewReview(null); }, [view?.id, view?.revision]);
  useEffect(() => setModel(boot.model || ""), [boot.model]);
  const connection = boot.connection || {},
    connected =
      connection.connected ||
      connection.status === "connected" ||
      connection.status === "ready" ||
      connection.signedIn;
  const run = async (name: string, fn: () => Promise<any>) => {
    setWorking(name);
    try {
      await fn();
      await refresh();
    } catch (e: any) {
      onError(e.message);
    } finally {
      setWorking("");
    }
  };
  return (
    <div className="settings">
      <section>
        <div className="heading-inline">
          <h3>ChatGPT connection</h3>
          <span
            className={`availability ${connected ? "available" : "unknown"}`}
          >
            <span className="dot" />
            {connected ? "Connected" : "Not connected"}
          </span>
        </div>
        {connection.error && (
          <p className="inline-error" role="alert">
            {connection.error.message}
          </p>
        )}
        <p>
          Use your own eligible ChatGPT account. The official sign-in opens in
          your browser; the adventure stays here.
        </p>
        {connected ? (
          <>
            <div className="account-card">
              <strong>
                {connection.email ||
                  connection.name ||
                  connection.account?.email ||
                  "Your ChatGPT account"}
              </strong>
              <span>
                {connection.planEnabled
                  ? "Using ChatGPT plan"
                  : "Signed in · plan permission not granted"}
              </span>
            </div>
            {!connection.planEnabled && (
              <button
                className="primary full"
                disabled={!!working || busy}
                onClick={() =>
                  run("connect", () => api("connect", { enablePlan: true }))
                }
              >
                Enable ChatGPT plan access
              </button>
            )}
            <label>
              Model
              <select
                value={model}
                disabled={!!working || busy}
                onChange={(e) => {
                  setModel(e.target.value);
                  run("model", () =>
                    api("setModel", { model: e.target.value }),
                  );
                }}
              >
                <option value="">Choose an available model</option>
                {rows(boot.models).map((m) => (
                  <option key={m.slug || m.id} value={m.slug || m.id}>
                    {m.name || m.display_name || m.slug || m.id}
                  </option>
                ))}
              </select>
            </label>
            <div className="button-row">
              <button
                className="secondary compact"
                disabled={!!working || busy}
                onClick={() => run("models", () => api("models"))}
              >
                Refresh models
              </button>
              <button
                className="secondary compact"
                onClick={() => run("usage", () => api("manageUsage"))}
              >
                Manage usage
              </button>
              <button
                className="text-button"
                disabled={!!working || busy}
                onClick={() =>
                  run("disconnect", async () => {
                    const result = await api("disconnect");
                    onNotice(
                      result.disconnect?.warning ||
                        "Signed out on this computer. Your campaigns remain saved.",
                    );
                  })
                }
              >
                Disconnect account
              </button>
            </div>
          </>
        ) : (
          <button
            className="primary full"
            disabled={!!working || busy}
            onClick={() =>
              run("connect", async () => {
                await api("connect");
                onNotice("ChatGPT connection updated.");
              })
            }
          >
            {working === "connect"
              ? "Waiting for official sign-in…"
              : "Connect with ChatGPT"}
            <Icon name="arrow" size={16} />
          </button>
        )}
        {(working === "connect" || connection.connecting) && (
          <button
            className="text-button"
            onClick={() => api("cancel").catch((e) => onError(e.message))}
          >
            Cancel sign-in
          </button>
        )}
        {rows(connection.accounts).length > 1 && (
          <label>
            Active account
            <select
              value={connection.account?.id || ""}
              disabled={!!working || busy}
              onChange={(e) =>
                run("account", () =>
                  api("connect", { accountId: e.target.value }),
                )
              }
            >
              {rows(connection.accounts).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.email || a.label || "ChatGPT connection"}
                </option>
              ))}
            </select>
          </label>
        )}
        {connected && (
          <button
            className="text-button"
            disabled={!!working || busy}
            onClick={() =>
              run("connect", () => api("connect", { newAccount: true }))
            }
          >
            Connect another account
          </button>
        )}
        <p className="privacy-note">
          Campaigns are saved locally. Relevant conversation and game context
          are sent to OpenAI when you play; local saves do not mean offline AI.
          Account access depends on eligibility and available usage. No API key
          or alternate billing is selected automatically.
        </p>
      </section>
      {view && <section className="homebrew-settings">
        <h3>Campaign rules</h3>
        <p>Review house-rule changes for this campaign. They apply to future actions; current resources and accepted history stay as recorded.</p>
        <HomebrewRulesSelector definitions={rows(boot.homebrew?.definitions)} value={homebrewSelection} disabled={!!working || busy} onChange={(value) => { setHomebrewSelection(value); setHomebrewReview(null); }} />
        {homebrewSelection.martialPoints && !view.character?.homebrew?.martialEnrolled && <p className="fine">This character is not enrolled in Martial Points. Enabling the module alone grants no pool; existing-character enrollment requires a separately supported source ruling.</p>}
        <button type="button" className="secondary" disabled={!!working || busy || sameSelection(homebrewSelection, view.rules?.homebrew)} onClick={() => run("review-rules", async () => {
          setHomebrewReview(await api("previewHomebrew", { campaignId: view.id, expectedRevision: view.revision, homebrewSelection }));
        })}>Review rule changes</button>
        {homebrewReview && <div className="review-box" role="region" aria-label="Rule change review">
          <h4>Prospective rule changes</h4>
          <ul>{rows(homebrewReview.changes).map((change, index) => <li key={change.id || index}>{change.label || rows(boot.homebrew?.definitions).find((item) => item.id === change.id)?.label || change.id}: {change.after ?? change.enabled ? "Enabled" : "Disabled"}</li>)}</ul>
          {rows(homebrewReview.warnings).map((warning, index) => <p className="fine" key={warning.code || index}>{typeof warning === "string" ? warning : warning.message || warning.detail}</p>)}
          <p className="fine">This does not rest, heal, recharge or enroll anyone in Martial Points. Existing exceptions remain specific to their character.</p>
          <div className="button-row"><button className="secondary" disabled={!!working || busy} onClick={() => setHomebrewReview(null)}>Cancel rule review</button><button className="primary" disabled={!!working || busy} onClick={() => run("apply-rules", async () => {
            const result = await api("applyHomebrew", { campaignId: view.id, expectedRevision: view.revision, token: homebrewReview.token });
            onView(result); setHomebrewReview(null); onNotice("House rules updated for future actions. Current resources are preserved.");
          })}>Apply reviewed rules</button></div>
        </div>}
      </section>}
      <section>
        <h3>Saves & recovery</h3>
        <p>
          Export a portable campaign backup or restore one as a separate local
          campaign. Credentials are excluded.
        </p>
        <div className="save-location">
          <Icon name="folder" />
          <div>
            <strong>Local save folder</strong>
            <small>{boot.saveFolder || "Application data folder"}</small>
          </div>
        </div>
        <div className="button-grid">
          <button
            className="secondary"
            disabled={!!working}
            onClick={() => run("folder", () => api("openSaveFolder"))}
          >
            <Icon name="folder" size={17} />
            Open save folder
          </button>
          <button
            className="secondary"
            disabled={!!working || busy}
            onClick={() => run("choose-folder", () => api("chooseSaveFolder"))}
          >
            Choose another folder
          </button>
          <button
            className="secondary"
            disabled={!view || !!working || busy}
            onClick={() =>
              run("export", async () => {
                const r = await api("exportCampaign", { campaignId: view!.id });
                if (r?.saved) onNotice("Campaign backup exported.");
              })
            }
          >
            <Icon name="download" size={17} />
            Export campaign
          </button>
          <button
            className="secondary"
            disabled={!!working || busy}
            onClick={() =>
              run("import", async () => {
                const r = await api("importCampaign");
                if (r && !r.canceled) {
                  onView(r);
                  onNotice("Campaign restored as an independent local copy.");
                }
              })
            }
          >
            <Icon name="refresh" size={17} />
            Import / restore
          </button>
        </div>
        <button className="secondary source-import-button" disabled={!!working || busy} onClick={() => run("review-source-import", async () => {
          const result = await api("previewSourceImport");
          if (result && !result.canceled) setSourceReview(result);
        })}>Import source campaign</button>
        {sourceReview && <SourceImportReview preview={sourceReview} busy={!!working || busy} onCancel={() => setSourceReview(null)} onConfirm={() => run("source-import", async () => {
          const result = await api("confirmSourceImport", { token: sourceReview.token });
          onView(result); setSourceReview(null); onNotice("Source campaign imported as a separate local copy. GitHub remains unchanged.");
        })} />}
        <p className="fine">
          Choosing another save folder opens that folder’s campaign library.
          Existing campaigns remain in their original folder.
        </p>
      </section>
      <section>
        <h3>Shared content</h3>
        <p>
          {boot.content?.name || "Solo DnD World starting package"}
          <span className="version">
            {boot.content?.version ? `v${boot.content.version}` : ""}
          </span>
        </p>
        <p className="fine">
          Each campaign keeps its selected content version. Checking for content
          never rewrites its history, rules, or resources.
        </p>
        <button
          className="secondary compact"
          disabled={!!working || busy}
          onClick={() =>
            run("content", async () => setUpdate(await api("checkContent")))
          }
        >
          {working === "content" ? "Checking…" : "Check shared content"}
        </button>
        {update && (
          <div className="review-box">
            <p>
              {update.message || update.status || "Content check finished."}
            </p>
            {update.available && (
              <button
                className="secondary compact"
                onClick={() =>
                  run("adopt", () =>
                    api("adoptContent", {
                      campaignId: view?.id,
                      version: update.version,
                    }),
                  )
                }
              >
                Review / adopt update
              </button>
            )}
          </div>
        )}
      </section>
      <p className="fine">
        Desktop development alpha · signed release and independent
        account/playtesting status are documented with this build.
      </p>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
