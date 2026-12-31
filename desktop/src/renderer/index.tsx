import {duplicateRollTable} from "./reply-tables";
import {PlayTools} from "./PlayTools";
import {starters} from "../quick-start.mjs";
import "./solo.css";
import React, {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useMemo,
  useCallback,
} from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { Dictation, SpeechSettings } from "./Dictation";
import { SheetReference } from "./SheetReference";
import { custodyNotice } from "./sheet";
import {
  turnPresentation,
  messageStatusLabel,
  pendingRollText,
} from "./turn-presentation";
import { CharacterCreator } from "./CharacterCreator";
import {newDraft} from "./OpeningPlanner";
import {SavedReader,type Shelf} from "./OpeningReader";
import {JournalLimits} from "./JournalReference";
import {usePlanner,WorldIntroduction,type Planner} from "./WorldIntroduction";
import { AtlasLayers } from "./AtlasLayers";
import { atlasArtwork, calibratedPlaces, cityArtwork, sceneMaps, encounterBoard, recordedBoard } from "./map-routing";
import { JournalReference, PlayedHistory, RelatedFacts } from "./JournalReference";
import { HomebrewRulesSelector, SourceImportReview } from "./HomebrewControls";
import { selectionFrom, sameSelection } from "./homebrew-ui-state";
import { applyDraftDelta } from "./chat-stream";
import { explicit as offlineMilestone } from "../milestone-input.mjs";
import {replyParts} from "./reply-tables";
import { MessageVisuals } from "./VisualMedia";
import { ImageSearchStatus } from "./ImageSearchStatus";
import { isMapImageURL, referenceMapMarkers } from "./visual-media";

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
  ["journal", "Notes & quests", "book"],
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
function Text({ children, onLink }: { children: any; onLink: (id: string) => void }) {
  if (typeof children !== "string") return <>{label(children, "")}</>;
  return (
    <>
      {children.split(/(\[\[[^\]]+\]\]|\*\*[^*\n]+\*\*)/g).map((s, i) =>
        s.startsWith("**") && s.endsWith("**") && s.length>4 ? <strong key={i}>{s.slice(2,-2)}</strong> :
        s.startsWith("[[") ? (
          <button
            key={i}
            className="inline-link"
            onClick={() => onLink(s.slice(2, -2).split("|")[0])}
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

function RollRecord({ message }: { message: Row }) {
  const rolls = rows(message.publicRolls);
  const changes = rows(message.sheetChanges);
  if (!rolls.length && !changes.length) return null;
  return <details className="roll-record">
    <summary>{[rolls.length && (rolls.length === 1 ? "1 roll" : rolls.length + " rolls"),
      changes.length && (changes.length === 1 ? "1 sheet change" : changes.length + " sheet changes")]
      .filter(Boolean).join(" · ")}{changes.length>0&&" · "+changes.slice(0,2).map(c=>c.name+" "+c.after).join(" · ")}</summary>
    {rolls.map((roll, index) => <div key={index}>
      <strong>{roll.purpose}</strong>
      <span>{roll.count}d{roll.sides} [{roll.faces.join(", ")}]
        {roll.mode !== "normal" && ` · ${roll.mode}`}
        {` · ${signed(roll.modifier)} = ${roll.total}`}
        {roll.dc != null && ` · DC ${roll.dc}`}
        {roll.result && ` · ${roll.result}`}
        {` · ${roll.source === "player_reported" ? "Player reported" : "App rolled"}`}
      </span>
    </div>)}
    {changes.map(({name, before, after}, index) => <div key={index}>
      {name} · {before != null && <>{before} → </>}{after}
    </div>)}
  </details>;
}

// Draft edits, audio levels and streamed tokens do not change accepted messages.
// A fresh player view, search result or campaign switch still replaces the list.
const SavedMessages = React.memo(function SavedMessages({ messages, view, onLink, openSource }: {
  messages: Row[];
  view: Row;
  onLink: (id: string) => void;
  openSource: (sha256: string) => Promise<void>;
}) {
  return <>{messages.map((r, i) => {
    const status = messageStatusLabel(r, view.turnStatus);
    return (
      <article
        className={`message ${r.role === "user" ? "player" : "dm"}`}
        key={r.key || i}
        data-request={r.requestId}
        id={`turn-${r.turn || r.revision || i}`}
      >
        <div className="message-label">
          <span>
            {r.role === "user"
              ? label(view.character?.name, "You")
              : "Dungeon Master"}
          </span>
          {status && (
            <small>{status}</small>
          )}
        </div>
        <div className="message-body">
          {r.role==="assistant"&&typeof r.body==="string" ? replyParts(r.body).map((part,index)=>
            typeof part==="string"?<Text key={index} onLink={onLink}>{part}</Text>:
              (()=>{
              const grid=<div className="reply-grid"><table>
                <thead><tr>{part.headers.map((h,i)=><th key={i} scope="col"><Text onLink={onLink}>{h}</Text></th>)}</tr></thead>
                <tbody>{part.body.map((cells,j)=><tr key={j}>{cells.map((cell,i)=><td key={i}><Text onLink={onLink}>{cell}</Text></td>)}</tr>)}</tbody>
              </table></div>;
              return duplicateRollTable(part,rows(r.publicRolls))?
                <details key={index} className="roll-record"><summary>Dice calculations</summary>{grid}</details>:
                <React.Fragment key={index}>{grid}</React.Fragment>;
            })()):<Text onLink={onLink}>{r.body}</Text>}
        </div>
        {r.role === "assistant" && <RollRecord message={r} />}
        {r.role === "assistant" && <MessageVisuals
          visuals={r.visuals}
          notices={r.visualNotices}
          openSource={openSource}
        />}
      </article>
    );
  })}</>;
});

function App() {
  const [readingWorld,setReadingWorld]=useState<Shelf|null>(null);
  const [guestBookmarks,setGuestBookmarks]=useState<Row>({});
  const plan=usePlanner();
  const saveOpening=async (update:Row)=>{
    const id=viewRef.current?.id;
    if(!id)return;
    try{const updated=await api("savePreferences",{campaignId:id,...update});
      if(viewRef.current?.id===id)acceptView(updated);
    }catch(e:any){setError(e.message)}
  };
  const [quick,setQuick]=useState(false);
  const begin=()=>{setQuick(false);plan.change(newDraft());setCreating(true);};
  const [theme,setTheme]=useState(()=>localStorage.getItem("sdnd-theme")==="light"?"light":"dark");
  const [follow,setFollow]=useState(()=>localStorage.getItem("sdnd-follow")==="yes");
  useLayoutEffect(()=>{
    document.documentElement.dataset.theme=theme;
    localStorage.setItem("sdnd-theme",theme);
  },[theme]);
  useEffect(()=>{localStorage.setItem("sdnd-follow",follow?"yes":"no");},[follow]);
  const [boot, setBoot] = useState<Row | null>(null),
    [view, setView] = useState<Row | null>(null),
    [tab, setTab] = useState("character"),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [rollFeedback, setRollFeedback] = useState(""),
    [submitted, setSubmitted] = useState<Row | null>(null),
    [notice, setNotice] = useState(""),
    [settings, setSettings] = useState(false),
    [audioOpen,setAudioOpen]=useState(false),
    [creating, setCreating] = useState(false),
    [busy, setBusy] = useState(false),
    [stream, setStream] = useState(""),
    [streamPhase, setStreamPhase] = useState("responding"),
    [draft, setDraft] = useState(""),
    [unsaved, setUnsaved] = useState(false),
    [dictating,setDictating]=useState(false),
    [historyOpen,setHistoryOpen]=useState(false),
    [chatSearch, setChatSearch] = useState(""),
    [searchResults, setSearchResults] = useState<Row[] | null>(null),
    [searching, setSearching] = useState(false),
    [detail, setDetail] = useState<Row | null>(null),
    [notesKey, setNotesKey] = useState(0),
    [split, setSplit] = useState(53);
  const viewRef = useRef<Row | null>(null),
    failedDrafts = useRef(new Map<string,{input:string,requestId:string,revision:number}>()),
    busyRef = useRef(false),
    activeRequest = useRef<string | null>(null),
    streamRequestIds = useRef<string[]>([]),
    streamState = useRef({ text: "", phase: "responding" }),
    chatBox = useRef<HTMLDivElement>(null),
    chatFlow = useRef<HTMLDivElement>(null),
    chatEnd = useRef<HTMLDivElement>(null),
    anchored = useRef(""),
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
      throw Object.assign(
        new Error(r?.error?.message || "The operation could not be completed."),
        { code: r?.error?.code },
      );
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
      .then(data=>{if(data.starterNotice)setNotice(data.starterNotice);})
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    if (!window.game) return;
    return window.game.onEvent((e) => {
      if (e.campaignId && e.campaignId !== viewRef.current?.id) return;
      if (e.type === "delta") {
        streamState.current = applyDraftDelta(streamState.current, e, streamRequestIds.current, busyRef.current);
        setStream(streamState.current.text);
        setStreamPhase(streamState.current.phase);
      }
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
      const recovery = failedDrafts.current.get(view?.id);
      setDraft(recovery?.input || "");
      setUnsaved(!!recovery);
      setStream("");
      streamState.current = { text: "", phase: "responding" };
      streamRequestIds.current = [];
      setChatSearch("");
      setHistoryOpen(false);
      setDetail(null);

      setRollFeedback("");
      setSubmitted(null);
    }
  }, [view?.id]);
  // Reserve only the room needed to position the last player message at
  // the top. As the response grows it replaces this space without moving it.
  useLayoutEffect(()=>{
    const box=chatBox.current, flow=chatFlow.current, tail=chatEnd.current;
    if(!box||!flow||!tail)return;
    if(chatSearch.trim()){tail.style.height="0px";anchored.current="";return;}
    const align=()=>{
      const players=flow.querySelectorAll<HTMLElement>(".message.player");
      const player=players[players.length-1];
      if(!player||follow){
        tail.style.height="0px";
        if(follow)box.scrollTop=box.scrollHeight;
        anchored.current="";
        return;
      }
      const start=player.getBoundingClientRect().top;
      tail.style.height=Math.max(0,Math.ceil(box.clientHeight-(tail.getBoundingClientRect().top-start)))+"px";
      const key=view?.id+":"+(player.dataset.request||player.textContent);
      if(anchored.current!==key){
        box.scrollTop+=start-box.getBoundingClientRect().top-14;
        anchored.current=key;
      }
    };
    align();
    const observer=new ResizeObserver(align);
    observer.observe(box); observer.observe(flow);
    return ()=>observer.disconnect();
  },[follow,chatSearch,view?.id,view?.transcript,view?.pending,submitted,busy,loading]);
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
        if(readingWorld){setReadingWorld(null);return;}
        setDetail(null);
        setSettings(false);
        setAudioOpen(false);
        setCreating(false);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [readingWorld]);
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
  const blockedReason = (input: string) => {
    if (view?.pending?.some((r:Row)=>r.requiredRoll) || (!view?.sourceImport && offlineMilestone.test(input.trim()))) return "";
    if (!connected || !boot?.connection?.planEnabled) return "Connect ChatGPT in Settings to send a message.";
    if (!boot?.model || boot.modelSettings?.available===false || boot.modelSettings?.error)
      return "Choose an available DM model in Settings to send a message.";
    return "";
  };
  const send = async (input = draft) => {
    if (!view || dictating || busyRef.current || !input.trim() || /^OOC:\s*$/i.test(input)) return;
    const blocked=blockedReason(input);
    if (blocked) {
      setError(blocked);
      return;
    }
    if (view.sourceImport?.readiness?.canPlay === false) {
      setError(
        "Resolve the source import blockers before continuing local play. The imported records remain available for review.",
      );
      return;
    }
    const unfinished = rows(view.pending).find(
      (request) =>
        request.status !== "committed" && request.status !== "completed",
    );
    if (unfinished && !unfinished.requiredRoll) {
      setError("Retry the interrupted response before sending a new message.");
      return;
    }
    const previous=failedDrafts.current.get(view.id);
    const requestId = previous && previous.input.trim()===input.trim() && previous.revision===view.revision ? previous.requestId : makeId();
    activeRequest.current = unfinished?.requestId || requestId;
    streamRequestIds.current = [requestId, ...(unfinished?.requestId ? [unfinished.requestId] : [])];
    streamState.current = { text: "", phase: "responding" };
    setStreamPhase("responding");
    setError("");
    setRollFeedback("");
    setChatSearch("");
    setSubmitted({ requestId, input: input.trim() });
    busyRef.current = true;
    setBusy(true);
    setStream("");
    try {
      const data = await api("submit", {
        campaignId: view.id,
        requestId,
        expectedRevision: view.revision,
        input: input.trim(),
      });
      acceptView(data);
      failedDrafts.current.delete(view.id);
      setUnsaved(false);
      setDraft("");
    } catch (e: any) {
      const refreshed = await refresh().catch(() => null);
      const current=refreshed?.view;
      const retained=rows(current?.pending).find(r=>r.requestId===(unfinished?.requestId||requestId));
      const accepted=rows(current?.transcript).some(r=>r.requestId===(unfinished?.requestId||requestId)&&r.role==="assistant");
      if (accepted || (retained && !unfinished?.requiredRoll)) {
        failedDrafts.current.delete(view.id);
        setUnsaved(false);
        setDraft("");
      } else if(!unfinished?.requiredRoll || e.code!=="PLAYER_ROLL_REQUIRED") {
        // Reuse this identity if the acknowledgment or the follow-up read
        // failed. The store returns an existing result on an exact retry.
        failedDrafts.current.set(view.id,{input,requestId,revision:view.revision});
        setUnsaved(true);
        setDraft(input);
      }
      if(accepted)setError("");
      else if (e.code === "PLAYER_ROLL_REQUIRED") {
        setError("");
        setRollFeedback(unfinished?.requiredRoll ? e.message : "");
      } else setError(retained&&!unfinished?.requiredRoll ? e.message :
        (current?"Not saved. ":"Save unconfirmed. ")+e.message+" Your draft is still here.");
    } finally {
      busyRef.current = false;
      setBusy(false);
      setStream("");
      streamState.current = { text: "", phase: "responding" };
      streamRequestIds.current = [];
      setSubmitted(null);
    }
  };
  const retry = async (request: Row) => {
    if (!view || busyRef.current) return;
    setChatSearch("");
    anchored.current="";
    setSubmitted({requestId:request.requestId||request.id,input:request.input?.text||request.input});
    activeRequest.current = request.requestId || request.id;
    streamRequestIds.current = [activeRequest.current!];
    streamState.current = { text: "", phase: "responding" };
    setStreamPhase("responding");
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
      if(unsaved&&failedDrafts.current.get(view.id)?.requestId===request.requestId){
        failedDrafts.current.delete(view.id);setUnsaved(false);setDraft("");
      }
    } catch (e: any) {
      const refreshed = await refresh().catch(() => null);
      if (
        rows(refreshed?.view?.pending).some(
          (request) => request.requiredRoll,
        ) ||
        e.code === "PLAYER_ROLL_REQUIRED"
      ) {
        setError("");
        setRollFeedback("");
      } else setError(e.message);
    } finally {
      setBusy(false);
      setSubmitted(null);
      busyRef.current = false;
      setStream("");
      streamState.current = { text: "", phase: "responding" };
      streamRequestIds.current = [];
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
  const turn = turnPresentation(view),
    c = view?.character || {},
    pending = rows(view?.pending).filter(
      (p) => p.status !== "committed" && p.status !== "completed",
    ),
    content = boot?.content || {};
  const savedBook=!creating&&view?.introduction?.edition===3;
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
  const filteredChat = useMemo(() => {
    if (!chatSearch) return transcript;
    const query = chatSearch.toLowerCase();
    return transcript.filter(r => String(r.body).toLowerCase().includes(query));
  }, [transcript, chatSearch]);
  const openSource = useCallback(async (sha256: string) => {
    if (view?.id) await api("openVisualSource", { campaignId: view.id, sha256 });
  }, [api, view?.id]);
  const knownLink = useCallback((id: string) => {
    const all = [
      ...rows(view?.known?.locations),
      ...rows(view?.known?.actors),
      ...rows(view?.known?.quests),
      ...rows(view?.character?.inventory),
      ...rows(view?.character?.spells),
    ];
    const item = all.find((x) => x.id === id || x.name === id);
    if (item) setDetail(item);
  }, [view]);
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
        <div className="campaign-switch" inert={creating || readingWorld!==null}>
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
            onClick={begin}
          >
            <Icon name="plus" />
          </button>
        </div>
        <button
          disabled={creating || readingWorld!==null}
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
        {content.introduction&&<nav className="library-links" aria-label="World library">
          <button type="button" aria-haspopup="dialog" onClick={()=>setReadingWorld("history")}><Icon name="book" size={16}/>World history</button>
          <button type="button" aria-haspopup="dialog" onClick={()=>setReadingWorld("stories")}>Stories</button>
        </nav>}
        <button
          disabled={creating || readingWorld!==null}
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
            <span className="eyebrow">Solo DnD World{boot?.version && <> · {boot.version}</>}</span>
            <h1>
              One world.
              <br />
              <em>Your own story.</em>
            </h1>
            <p>
              Twelve centuries ago, whole kingdoms woke beneath a different sky.
              The roads have been rebuilt. Some of the gods are dead.
              Where will your story begin?
            </p>
            <p className="connection-note">{connected&&connection.planEnabled?"ChatGPT connected · Ready to play":"Create and read offline. Connect ChatGPT in Settings before your first DM turn."}</p>
            <div className="welcome-buttons">
              <button className="primary" onClick={()=>{setQuick(true);plan.change(newDraft());setCreating(true);}}>Quick start</button>
              <button className="primary" onClick={begin}>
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
                Build a level 1 character and choose where to begin in Arden, Orath or Namarra.
                Your campaigns save on this computer.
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
              {view.journey && (
                <small>
                  {view.journey.status === "blocked" ? "Route blocked"
                    : view.journey.status === "exposure" ? "Exposure check · hour " + view.journey.exposureHour
                    : view.journey.status === "camp" ? "Choose camp"
                    : view.journey.status === "overnight" ? "Overnight stop"
                    : view.journey.status === "encounter" ? "Encounter"
                    : "Travel paused"}
                  {view.journey.remainingMinutes > 0 && view.journey.status !== "blocked" && (
                    <> · {view.journey.remainingMinutes} min left</>
                  )}
                  {view.journey.weather && <> · {view.journey.weather}</>}
                  {view.journey.ground === "difficult" && <> · Half speed</>}
                  {view.journey.fatigue && <> · Slowed by exhaustion</>}
                  {view.journey.milesLeft > 0 && <> · {view.journey.milesLeft} mi</>}
                </small>
              )}
            </div>
            <div
              className={`save-status ${busy ? "pending" : unsaved ? "danger-text" : ""}`}
              role="status"
            >
              <Icon name={busy || unsaved ? "refresh" : "check"} size={15} />
              {busy
                ? "Turn pending"
                : unsaved ? "Not saved" : pending.length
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
          {view.sourceImport && (
            <div className="source-status" role="status">
              <strong>Independent local source copy</strong>
              <span>
                Source revision {view.sourceImport.sourceRevision} ·{" "}
                {String(view.sourceImport.sourceCommit || "").slice(0, 12)}
              </span>
              {view.sourceImport.readiness?.canPlay === false && (
                <>
                  <b>Local play is held for source review.</b>
                  {rows(view.sourceImport.readiness.blockers).map(
                    (blocker, index) => (
                      <p key={blocker.code || index}>{blocker.message}</p>
                    ),
                  )}
                </>
              )}
            </div>
          )}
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
              <div className="reading-controls">
                <button className="text-button" onClick={()=>setHistoryOpen(true)}>Past play</button>
                <label><input type="checkbox" checked={follow} onChange={e=>setFollow(e.target.checked)}/> Auto-scroll replies</label>
                <button className="text-button" onClick={()=>{const el=chatBox.current; if(el&&chatFlow.current)el.scrollTop+=Math.max(0,chatFlow.current.getBoundingClientRect().bottom-el.getBoundingClientRect().bottom+15);}}>Jump to latest ↓</button>
              </div>
              <div className="conversation" ref={chatBox} aria-live="polite">
                <div className="chat-flow" ref={chatFlow}>
                <div className="session-divider">
                  <span>
                    {view.sourceImport
                      ? "Imported campaign pause"
                      : "Campaign opening"}
                  </span>
                </div>
                <article className="opening">
                  {view.introduction&&view.introduction.edition!==3&&<details className="world-reread">
                    <summary>{view.introduction.title} · {view.introduction.continent} · World history</summary>
                    <WorldIntroduction prefs={view.preferences} save={saveOpening} guide={content.introduction} selected={view.introduction.id} saved={view.introduction}
                      onQuestion={!busy&&!pending.length&&!draft.trim()?text=>{setDraft(text);document.getElementById("chat-input")?.focus();}:undefined}/>
                  </details>}
                  <span className="eyebrow">
                    {view.revision === 0 && !view.sourceImport
                      ? "Starting situation"
                      : "Current scene"}
                  </span>
                  <h2>{label(view.scene?.name, "Your next decision")}</h2>
                  <p>
                    <Text onLink={knownLink}>{view.scene?.description || turn.decision || "Your campaign is ready."}</Text>
                  </p>
                  {view.revision === 0 && (
                    <span className="caption">
                      {view.sourceImport
                        ? "Verified source pause · accepted history preserved"
                        : "Starting configuration · no prior adventures recorded"}
                    </span>
                  )}
                </article>
                <SavedMessages messages={filteredChat} view={view} onLink={knownLink} openSource={openSource} />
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
                {!busy && pending.length > 0 && (
                  <>
                    {!rows(view.transcript).some(
                      (row) =>
                        row.role === "user" &&
                        row.requestId === pending[0].requestId,
                    ) && (
                      <article className="message player" data-request={pending[0].requestId}>
                        <div className="message-label">
                          <span>{label(c.name, "You")}</span>
                        </div>
                        <div className="message-body">
                          <Text onLink={knownLink}>
                            {pending[0].input?.text || pending[0].input}
                          </Text>
                        </div>
                      </article>
                    )}
                    <article
                      className="message dm"
                      data-testid="pending-response"
                    >
                      <div className="message-label">
                        <span>Dungeon Master</span>
                        <small>
                          {pending[0].requiredRoll
                            ? "Awaiting your roll"
                            : "Response interrupted"}
                        </small>
                      </div>
                      <div className="message-body">
                        {pending[0].requiredRoll ? (
                          <>
                            <Text onLink={knownLink}>{pendingRollText(pending[0])}</Text>
                            {rollFeedback && <p>{rollFeedback}</p>}
                          </>
                        ) : (
                          <>
                            <p>
                              {pending[0].error?.message ||
                                "Your unfinished response is preserved. Retry when you are ready."}
                            </p>
                            <button
                              className="secondary compact"
                              onClick={() => retry(pending[0])}
                            >
                              Retry response
                            </button>
                            {pending[0].canEdit && <button className="secondary compact"
                              disabled={!!draft.trim()} onClick={()=>act(async()=>{
                                const result=await api("editUnstartedRequest",{campaignId:view.id,requestId:pending[0].requestId});
                                failedDrafts.current.set(view.id,{input:result.input,requestId:makeId(),revision:view.revision});
                                acceptView(result);setDraft(result.input);setUnsaved(true);
                                document.getElementById("chat-input")?.focus();
                              })}>Return to draft</button>}
                          </>
                        )}
                      </div>
                    </article>
                  </>
                )}
                {busy &&
                  submitted &&
                  !rows(view.transcript).some(
                    (row) =>
                      row.role === "user" &&
                      row.requestId === submitted.requestId,
                  ) && (
                    <article className="message player" data-request={submitted.requestId}>
                      <div className="message-label">
                        <span>{label(c.name, "You")}</span>
                      </div>
                      <div className="message-body">
                        <Text onLink={knownLink}>{submitted.input}</Text>
                      </div>
                    </article>
                  )}
                {busy &&
                  !rows(view.transcript).some(
                    (row) =>
                      row.role === "assistant" &&
                      row.requestId === activeRequest.current,
                  ) && (
                    <article className="message dm streaming">
                      <div className="message-label">
                        <span>Dungeon Master</span>
                        <small>Pending · not saved yet</small>
                      </div>
                      <div className="message-body">
                        {stream || (
                          <span className="thinking" data-phase={streamPhase} role="status">
                            {streamPhase === "saving" ? "Saving the response"
                              : streamPhase === "reading" ? "Consulting the campaign"
                              : streamPhase === "searching" ? "Checking references"
                              : streamPhase === "resolving" ? "Checking the outcome"
                              : streamPhase === "composing" ? "Writing the reply"
                              : "The DM is responding"}<span>…</span>
                          </span>
                        )}
                      </div>
                    </article>
                  )}
                </div>
                <div ref={chatEnd} aria-hidden="true" />
              </div>
              <div className="composer-area">
                {!busy && !pending.length && turn.status && (
                  <p className="turn-status" role="status">
                    {turn.status}
                  </p>
                )}
                {!busy && !pending.length && view.levelOffer && <div className="earned-level" role="status">
                  <strong>Level {view.levelOffer.level} earned</strong>
                  <button type="button" className="text-button" disabled={!!draft.trim()||dictating} onClick={()=>{
                    setDraft("Show me my choices for level "+view.levelOffer.level+".");
                    document.getElementById("chat-input")?.focus();
                  }}>Review choices</button>
                </div>}
                {!busy && !pending.length && turn.decision && (
                  <p className="decision">
                    <span>{turn.label}</span> <Text onLink={knownLink}>{turn.decision}</Text>
                  </p>
                )}
                {!busy&&!pending.length&&<PlayTools key={view.id} view={view} decision={turn.decision}
                  blocked={dictating||!!draft.trim()||view.sourceImport?.readiness?.canPlay===false}
                  write={text=>{
                    if(draft.trim()||dictating||busyRef.current||viewRef.current?.id!==view.id)return;
                    setDraft(text);document.getElementById("chat-input")?.focus();
                  }}/>}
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
                    readOnly={dictating}
                    value={draft}
                    disabled={
                      busy || view.sourceImport?.readiness?.canPlay === false
                    }
                    placeholder={
                      view.sourceImport?.readiness?.canPlay === false
                        ? "Source review is required before local play."
                        : pending[0]?.requiredRoll
                          ? "Tell the DM what you rolled…"
                          : "What do you do or say?"
                    }
                    rows={3}
                    onChange={(e) => {
                      const value=e.target.value;
                      setDraft(value);
                      if(!value.trim()){setUnsaved(false);failedDrafts.current.delete(view.id);}
                      else if(unsaved)failedDrafts.current.set(view.id,{input:value,revision:view.revision,requestId:makeId()});
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        send();
                      }
                    }}
                  />
                  <div className="composer-bottom">
                    <span>
                      {offlineMilestone.test(draft.trim()) && !view.sourceImport
                        ? "Manual milestone override · applies locally without checking an award"
                        : blockedReason(draft) || (connected && connection.planEnabled
                        ? boot?.model ? `Using your ChatGPT plan · ${boot.models?.find((entry: Row) => entry.slug === boot.model)?.display_name || boot.model}${boot.modelSettings?.reasoningEffort ? ` · ${words(boot.modelSettings.reasoningEffort)} thinking` : ""}` : "Choose a DM model in Settings"
                        : "Connect ChatGPT to continue the story")}{" "}
                      · Enter to send · Shift+Enter for a new line
                    </span>
                    {busy && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => act(() => api("cancel"))}
                      >
                        Stop response
                      </button>
                    )}
                    {!busy && !pending.length && <button type="button" className="ooc-button"
                      aria-label="Out of character (read only)" aria-pressed={/^OOC:/i.test(draft)}
                      disabled={dictating || view.sourceImport?.readiness?.canPlay === false}
                      title="Ask the DM a question without playing a turn"
                      onClick={() => {
                        setDraft(/^OOC:/i.test(draft) ? draft.replace(/^OOC:\s?/i,"") : "OOC: " + draft);
                        document.getElementById("chat-input")?.focus();
                      }}>{/^OOC:/i.test(draft) ? "Read only" : "OOC"}</button>}
                    <Dictation key={view.id} campaignId={view.id} setDraft={setDraft} draft={draft} onActive={setDictating} onConfigure={()=>setAudioOpen(true)}
                      disabled={busy||settings||audioOpen||creating||historyOpen||!!detail||view.sourceImport?.readiness?.canPlay===false}/>
                    <button
                      className="send-button"
                      type="submit"
                      disabled={
                        busy ||
                        dictating ||
                        !draft.trim() || /^OOC:\s*$/i.test(draft) ||
                        !!blockedReason(draft) ||
                        pending.some((request) => !request.requiredRoll) ||
                        view.sourceImport?.readiness?.canPlay === false
                      }
                      title={blockedReason(draft)||"Send your action"}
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
                  />
                )}
                {["inventory","magic","actions"].includes(tab) &&
                  <SheetReference tab={tab} view={view} catalog={content.characterOptions}
                    inspect={entry=>setDetail({...entry,fromSheet:{campaignId:view.id,revision:view.revision}})} toggle={async(kind,id,enabled)=>{
                      try {
                        const updated=await api("savePreferences",{campaignId:view.id,actionPin:{kind,id,enabled}});
                        if(viewRef.current?.id===view.id)
                          acceptView({...viewRef.current,preferences:updated.preferences});
                      } catch(e:any){setError("Could not save the Actions list. "+e.message);}
                    }} />}
                {tab === "atlas" && (
                  <AtlasPanel
                    key={view.id} api={api}
                    view={view}
                    content={content}
                    inspect={setDetail}
                    visualStatus={boot?.worldVisuals}
                    loadImage={async assetId => {
                      const updated = await api("loadAtlasImage", { campaignId: view.id, assetId });
                      if (viewRef.current?.id === (updated.view || updated).id) acceptView(updated);
                    }}
                    refreshImages={async () => {
                      const updated = await api("refreshVisuals");
                      setBoot(updated);
                      if (updated.view && viewRef.current?.id === updated.view.id) acceptView(updated.view);
                    }}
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
                    key={view.id+":"+(view.scene?.locationId||view.scene?.id)+":"+view.scene?.mapId}
                    api={api}
                    loadImage={async assetId => {
                      const updated = await api("loadAtlasImage", {campaignId:view.id, assetId});
                      if (viewRef.current?.id === (updated.view || updated).id) acceptView(updated);
                    }}
                    openSource={openSource}
                    view={view}
                    content={content}
                    preferences={async (value) => {
                      try {
                        if(value.mapNote){
                          const updated=await api("savePreferences",{campaignId:view.id,mapNote:value.mapNote});
                          if(viewRef.current?.id===view.id)acceptView({...viewRef.current,preferences:updated.preferences});
                          return;
                        }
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
                {tab === "journal" && <JournalReference key={view.id+":"+notesKey} view={view}>
                    {view.introduction&&view.introduction.edition!==3&&<details className="world-reread"><summary>World history &amp; setting</summary>
                      <WorldIntroduction prefs={view.preferences} save={saveOpening} guide={content.introduction} selected={view.introduction?.id||""} saved={view.introduction}/>
                    </details>}
                    {view.introduction?.edition===3&&<JournalLimits view={view} save={saveOpening}/>}
                    <PrivateNotesManager view={view} api={api} onError={setError}
                      onInclude={text=>{setDraft(d=>d?d+"\n"+text:text);document.getElementById("chat-input")?.focus();}}
                      onRefresh={(notes:Row[])=>{
                        if(viewRef.current?.id===view.id)acceptView({...viewRef.current,notes});
                      }}/>
                </JournalReference>}
              </div>
            </section>
          </main>
        </>
      )}
      {creating && (
        <Modal
          title="New campaign"
          belowHeader
          onClose={() => setCreating(false)}
        >
          <CreateForm quick={quick}
            content={content}
            plan={plan}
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
      {readingWorld&&<Modal title={{history:"World history",stories:"Stories",peoples:"Races & politics"}[readingWorld]} onClose={()=>setReadingWorld(null)}
        headerAction={<nav className="book-links" aria-label="Other sections">
          {readingWorld!=="history"&&<button type="button" className="book-switch" onClick={()=>setReadingWorld("history")}>Read world history →</button>}
          {readingWorld!=="peoples"&&<button type="button" className="book-switch" onClick={()=>setReadingWorld("peoples")}>Races &amp; politics</button>}
          {readingWorld!=="stories"&&<button type="button" className="book-switch" onClick={()=>setReadingWorld("stories")}>Read stories →</button>}
        </nav>}>
        <SavedReader shelf={readingWorld} switchShelf={setReadingWorld} guide={savedBook?view!.introduction:content.introduction}
          prefs={savedBook?view!.preferences:guestBookmarks}
          save={savedBook?(!busy&&!pending.length&&!view!.sourceImport?saveOpening:undefined):setGuestBookmarks}/>
      </Modal>}
      {historyOpen&&view&&<Modal title="Past play" onClose={()=>setHistoryOpen(false)}>
        <PlayedHistory key={view.id} view={view} api={api} initial={chatSearch}/>
      </Modal>}
      {audioOpen&&<Modal title="Audio & dictation" onClose={()=>setAudioOpen(false)}>
        <div className="settings"><SpeechSettings/></div>
      </Modal>}
      {settings && (
        <Modal
          title="Your table"
          subtitle="Connection, local saves, and shared content."
          onClose={() => setSettings(false)}
        >
          <Settings
            theme={theme} setTheme={setTheme}
            boot={boot || {}}
            view={view}
            busy={busy}
            api={api}
            refresh={refresh}
            onNotice={setNotice}
            onError={setError}
            onView={acceptView}
            onDeleted={() => {
              if(view)failedDrafts.current.delete(view.id);
              viewRef.current = null;
              setView(null);
              setSettings(false);
              setError("");
              setNotice("Campaign deleted from this save folder.");
            }}
            onManageNotes={() => {
              setSettings(false);
              setTab("journal"); setNotesKey(n=>n+1);
            }}
          />
        </Modal>
      )}
      {detail && (
        <Modal
          title={label(detail.name || detail.title, "Details")}
          subtitle="Reference · opening this card changes nothing"
          onClose={() => setDetail(null)}
        >
          {detail.fromSheet&&detail.name&&detail.fromSheet.campaignId===view?.id&&(
            <button type="button" className="quiet" disabled={busy||!!pending.length||dictating||detail.fromSheet.revision!==view?.revision}
              onClick={()=>{
                if(busyRef.current||viewRef.current?.id!==detail.fromSheet.campaignId||viewRef.current?.revision!==detail.fromSheet.revision)return;
                const name=String(detail.name).replace(/\s+/g," ").trim();
                setDraft(previous=>previous?previous+" "+name:"I want to use "+name);
                setDetail(null);
                requestAnimationFrame(()=>document.getElementById("chat-input")?.focus());
              }}>Add to chat draft</button>
          )}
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
              "Attack / damage": detail.actionStats,
              Cost: detail.cost,
              Origin: detail.from,
              School: detail.school,
              Prepared: detail.prepared,
              Equipped: detail.equipped,
              Container: detail.container?.name??detail.container,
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
          {detail.custodyUncertain ? (
            <p className="fine">
              This source record remains available for reference. Current
              custody must be established before a transfer can be authorized.
            </p>
          ) : detail.transferable === false ? (
            <p className="fine">{custodyNotice(detail)}{detail.sharedPairId ? " Direct transfer is unavailable." : ""}</p>
          ) : null}
          {rows(detail.sourceReferences).length > 0 && (
            <div className="sheet-section">
              <h3>Source records</h3>
              <ul>
                {rows(detail.sourceReferences).map((reference, index) => (
                  <li key={index} className="fine">
                    {typeof reference === "string"
                      ? reference
                      : reference.path ||
                        reference.source ||
                        reference.id ||
                        "Owning source reference"}
                    {reference.section ? ` · ${reference.section}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {detail._panel === "companion" && (
            <div className="companion-sheet">
              <DetailRows
                data={{
                  "Hit points": `${detail.hp?.current ?? "—"}/${detail.hp?.max ?? "—"}`,
                  "Temporary HP": detail.hp?.temp,
                  "Armor class": detail.ac,
                  Speed: detail.speed,
                  Class: detail.class,
                  "Rest units": detail.homebrew?.rest?.units,
                  "Revival DC": detail.homebrew?.revival?.dc,
                }}
              />
              <h3>Resources</h3>
              <Resources resources={rows(detail.resources)} />
              <h3>Abilities</h3>
              <DetailRows
                data={Object.fromEntries(
                  ["str", "dex", "con", "int", "wis", "cha"].map((key) => [
                    key.toUpperCase(),
                    detail.abilities?.[key],
                  ]),
                )}
              />
              <h3>Conditions</h3>
              <p>
                {rows(detail.conditions)
                  .map((condition) =>
                    label(condition.name || condition.kind || condition),
                  )
                  .join(", ") || "No recorded conditions"}
              </p>
              <p className="fine">
                Companions retain independent choices. This sheet shows their
                disclosed current state.
              </p>
            </div>
          )}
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
}: {
  character: Row;
  party: Row[];
  rules: Row;
  onInspect: (r: Row) => void;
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
        {c.level != null && <p>
          {label(c.class, "Character")} · Level {c.level}
          {rules?.advancement === "milestone" && " · Milestone leveling"}
        </p>}
        <p>
          {label(c.background, "Background unknown")} ·{" "}
          {rules?.name || "D&D 5e · 2014"}
        </p>
      </div>
      {Array.isArray(c.sourceUnknowns) && c.sourceUnknowns.length > 0 && (
        <div className="review-box">
          <strong>Source details still unresolved</strong>
          <p className="fine">
            {c.sourceUnknowns.map((field: string) => words(field)).join(" · ")}.
            These values remain unknown until an owning source or accepted
            ruling establishes them.
          </p>
        </div>
      )}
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
      {rules?.homebrew?.weightedRests && (
        <div className="sheet-section">
          <h3>Rest progress</h3>
          <p>{c.homebrew?.rest?.units ?? 0} / 6 weighted overnight units</p>
          <p className="fine">
            {c.homebrew?.rebornShortRest
              ? "Verified Reborn short-rest exception applies while motionless."
              : "This character uses the selected campaign rest duration."}
          </p>
        </div>
      )}
      {rules?.homebrew?.revival && c.homebrew?.revival && (
        <div className="sheet-section">
          <h3>Revival record</h3>
          <p>
            Current DC: {c.homebrew.revival.dc ?? "Not recorded"}
            {c.homebrew.revival.requiresWish ? " · Requires Wish" : ""}
          </p>
        </div>
      )}
      <div className="sheet-columns">
        <div>
          <h3>Saving throws</h3>
          <div className="skill-list">
            {saves.map((s) => (
              <div key={s.id} className="skill-row">
                <span
                  className={`proficiency-dot ${s.proficient ? "trained" : ""}`}
                />
                <span>{s.name || words(s.id)}</span>
                <b>{signed(s.modifier ?? s.value)}</b>
              </div>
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
          <span className="caption">Your recorded proficiencies</span>
        </div>
        <div className="skill-list skills">
          {skills.map((s) => (
            <div key={s.id} className="skill-row">
              <span
                className={`proficiency-dot ${s.proficient ? "trained" : ""}`}
              />
              <span>
                {s.name || words(s.id)}
                <small>{s.ability?.toUpperCase()}</small>
              </span>
              <b>{signed(s.modifier)}</b>
            </div>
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
                <small>
                  HP {p.hp?.current ?? "—"}/{p.hp?.max ?? "—"} · AC{" "}
                  {p.ac ?? "—"}
                  {rules?.homebrew?.weightedRests
                    ? ` · Rest ${p.homebrew?.rest?.units ?? 0}/6`
                    : ""}
                </small>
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
                {Object.hasOwn(r, "effectiveRecovery")
                  ? r.effectiveRecovery
                    ? `Recovers: ${r.effectiveRecovery}`
                    : "Recovery requires adjudication"
                  : r.recovery
                    ? `Recovers: ${r.recovery}`
                    : "Recovery unknown"}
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
function MapCanvas({
  overlay, layers, focus, axes,
  notes=[], onNote,
  map,
  markers = [],
  initial = {},
  onViewChange,
  onSelect,
}: {
  map: Row;
  markers?: Row[];
  overlay?:Row|null;layers?:Row;focus?:Row|null;
  axes?:{columns:string[];numbers:number[]};
  notes?:Row[];
  onNote?:(note:Row)=>Promise<void>;
  initial?: Row;
  onViewChange?: (v: Row) => void;
  onSelect?: (m: Row) => void;
}) {
  const [camera,setCamera]=useState({
    zoom:typeof initial.zoom==="number"?initial.zoom:1,x:initial.x||0,y:initial.y||0,
  });
  const {zoom}=camera,pan=camera;
  const stopClick=useRef(false);
  const plane=useRef<SVGGElement>(null);
  const [placing,setPlacing]=useState(false),[point,setPoint]=useState<Row|null>(null),
    [noteText,setNoteText]=useState(""),[savingNote,setSavingNote]=useState(false);
  const saveNote=async(note:Row)=>{
    if(!onNote||savingNote)return;
    setSavingNote(true);
    try{
      await onNote({mapId:map.id,x:note.x,y:note.y,text:note.text,remove:note.remove===true});
      setPoint(null);setNoteText("");setPlacing(false);
    }catch{/* The owning panel reports the error. Keep the draft editable. */}
    finally{setSavingNote(false);}
  };
  const square=(p:Row)=>axes ? axes.columns[Math.floor(p.x*width/unit)]+String(axes.numbers[Math.floor(p.y*height/unit)]) : "";
  const
    [grid, setGrid] = useState(
      typeof initial.grid === "boolean" ? initial.grid : !map.asset,
    ),
    [selected, setSelected] = useState<Row | null>(null),
    [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [map.asset]);
  const drag = useRef<Row | null>(null),
    svg = useRef<SVGSVGElement>(null);
  const width = map.width || 800,
    height = map.height || 520,
    unit = map.gridSize || 40;
  const margin = axes ? 18 : 0;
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
  useEffect(()=>{
    if(!focus?.center||!Number.isFinite(focus.x)||!Number.isFinite(focus.y))return;
    // A waterfront location can sit close to the edge of the city raster.
    // Frame the neighborhood without leaving most of the panel empty.
    let minimum=map.overview?3:2.25;
    const viewport=svg.current?.getBoundingClientRect();
    if(focus.neighborhood&&viewport?.height&&viewport.width) {
      const ratio=Math.min(viewport.width/width,viewport.height/height);
      const dx=Math.max(1,Math.min(focus.x,width-focus.x));
      const dy=Math.max(1,Math.min(focus.y,height-focus.y));
      minimum=Math.min(4.5,Math.max(2.5,viewport.width/(2*ratio*dx),viewport.height/(2*ratio*dy)));
    }
    const next=Math.max(zoom,minimum);
    setCamera({zoom:next,x:(width/2-focus.x)*next,y:(height/2-focus.y)*next});
  },[focus,width,height]);
  // The viewBox may be letterboxed. Work in SVG units to preserve the point
  // under the cursor, even after a drag or a resize in the expanded atlas.
  const scaleAt=useCallback((factor:number,x=0,y=0)=>{
    setCamera(old=>{
      const zoom=Math.min(12,Math.max(.6,old.zoom*factor));
      const ratio=zoom/old.zoom;
      return zoom===old.zoom?old:{zoom,x:x+(old.x-x)*ratio,y:y+(old.y-y)*ratio};
    });
  },[]);
  useEffect(()=>{
    const el=svg.current;
    if(!el)return;
    const wheel=(e:WheelEvent)=>{
      if(!e.deltaY)return;
      e.preventDefault();
      if(drag.current?.moving)return;
      const matrix=el.getScreenCTM();
      if(!matrix)return;
      const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?el.clientHeight:1);
      scaleAt(Math.exp(-Math.max(-280,Math.min(280,delta))*.002),point.x-width/2,point.y-height/2);
    };
    el.addEventListener("wheel",wheel,{passive:false});
    return ()=>el.removeEventListener("wheel",wheel);
  },[width,height,scaleAt]);
  const colors = (v: string) => (/^#[0-9a-f]{3,8}$/i.test(v) ? v : "#d5c7a7");
  return (
    <div className="map-display">
      <div className="map-controls">
        <button
          title="Zoom out"
          aria-label="Zoom out"
          onClick={() => scaleAt(1/1.2)}
        >
          −
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button
          title="Zoom in"
          aria-label="Zoom in"
          onClick={() => scaleAt(1.2)}
        >
          +
        </button>
        <button
          className="fit"
          onClick={() => {
            setCamera({ zoom:1,x:0,y:0 });
          }}
        >
          Fit map
        </button>
        {!map.referenceOnly && <label>
          <input
            type="checkbox"
            checked={grid}
            onChange={(e) => setGrid(e.target.checked)}
          />
          Grid
        </label>}
        {onNote&&<button className="fit" aria-pressed={placing} disabled={savingNote}
          onClick={()=>{setPlacing(!placing);setPoint(null);setNoteText("");}}>
          {placing?"Cancel note":"Add map note"}
        </button>}
      </div>
      {placing&&<div className="map-note-editor">
        {!point ? <span>Choose a point on the map. This note is private.</span> :
          <form onSubmit={e=>{e.preventDefault();if(noteText.trim())void saveNote({...point,text:noteText});}}>
            <label>{square(point)} <input autoFocus aria-label="Map note" placeholder="Private map note" maxLength={160}
              value={noteText} onChange={e=>setNoteText(e.target.value)} disabled={savingNote}/></label>
            <button className="secondary compact" disabled={savingNote||!noteText.trim()}>Save map note</button>
          </form>}
      </div>}
      <svg
        ref={svg}
        className="map-canvas"
        viewBox={`${-margin} ${-margin} ${width+2*margin} ${height+2*margin}`}
        role="group"
        aria-label={`${map.name || "Scene"} ${map.asset ? "approved map" : "position diagram"}. Scroll to zoom, drag to pan, click to inspect.`}
        onPointerDown={(e)=>{
          if(!e.isPrimary||e.button!==0)return;
          stopClick.current=false;
          const matrix=e.currentTarget.getScreenCTM();
          if(!matrix)return;
          drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,initial:camera,scale:matrix.a,moving:false};
          // Do not capture an ordinary press. The pin must receive its click.
          if(e.pointerType==="mouse")e.preventDefault();
        }}
        onPointerMove={(e)=>{
          const d=drag.current;
          if(!d||e.pointerId!==d.id)return;
          if(!e.buttons){drag.current=null;return;}
          const dx=e.clientX-d.x,dy=e.clientY-d.y;
          if(!d.moving){
            if(Math.hypot(dx,dy)<5)return;
            d.moving=true;
            stopClick.current=true;
            e.currentTarget.setPointerCapture(e.pointerId);
            e.currentTarget.classList.add("is-panning");
          }
          setCamera({...d.initial,x:d.initial.x+dx/d.scale,y:d.initial.y+dy/d.scale});
        }}
        onClickCapture={e=>{
          if(stopClick.current&&e.detail!==0){e.preventDefault();e.stopPropagation();}
          else if(placing){
            e.preventDefault();e.stopPropagation();
            const matrix=plane.current?.getScreenCTM();
            if(matrix){
              const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
              if(p.x>=0&&p.x<width&&p.y>=0&&p.y<height)setPoint({
                x:(axes?(Math.floor(p.x/unit)+.5)*unit:p.x)/width,
                y:(axes?(Math.floor(p.y/unit)+.5)*unit:p.y)/height,
              });
            }
          }
          stopClick.current=false;
        }}
        onPointerUp={e=>{if(drag.current?.id===e.pointerId){drag.current=null;e.currentTarget.classList.remove("is-panning");}}}
        onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId&&e.target===e.currentTarget){drag.current=null;e.currentTarget.classList.remove("is-panning");}}}
        onPointerCancel={e=>{if(drag.current?.id===e.pointerId){drag.current=null;e.currentTarget.classList.remove("is-panning");}}}
        onPointerLeave={e=>{if(!drag.current?.moving&&drag.current?.id===e.pointerId)drag.current=null;}}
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
        <g
          ref={plane}
          transform={`translate(${pan.x} ${pan.y}) translate(${width / 2} ${height / 2}) scale(${zoom}) translate(${-width / 2} ${-height / 2})`}
        >
          {axes && (
            <g pointerEvents="none" aria-hidden="true" textAnchor="middle" fontSize="9" fill="#f5e6c7" fontFamily="system-ui, sans-serif">
              <rect x={-margin} y={-margin} width={width+2*margin} height={height+2*margin} fill="#34463f"/>
              {axes.columns.map((c,i)=><text key={c} x={(i+.5)*unit} y={-6}>{c}</text>)}
              {axes.numbers.map((r,i)=><text key={r} x={-margin/2} y={(i+.5)*unit+3}>{r}</text>)}
            </g>
          )}
          <rect width={width} height={height} fill="#e3d8bd" />
          {layers?.art!==false && isMapImageURL(map.asset) && !imageFailed && (
              <image
                href={map.asset}
                x="0"
                y="0"
                width={width}
                height={height}
                preserveAspectRatio="xMidYMid meet"
                onError={() => setImageFailed(true)}
              />
            )}
          {overlay&&layers&&!imageFailed&&<AtlasLayers geometry={overlay} visible={layers} selected={focus} zoom={zoom} choose={p=>onSelect?.(p)}/>}
          {rows(map.referenceOnly ? [] : map.areas).map((a, i) => (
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
            </g>
          ))}
          {rows(map.referenceOnly ? [] : map.lines).map((l, i) => (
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
          {rows(map.referenceOnly ? [] : map.areas).map((a,i)=>a.label && Number.isFinite(a.x+a.width+a.y+a.height) && (
            <text key={a.id||i} x={a.x+a.width/2} y={a.y+Math.min(a.height/2+4,23)}
              textAnchor="middle" className="map-area-label"
              fontSize={Math.min(15,Math.max(10,(a.width-10)/(a.label.length*.53)))}>
              {a.label}
            </text>
          ))}
          {rows(map.referenceOnly ? [] : map.labels).map((l, i) => (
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
                aria-label={`Inspect ${m.name || "known marker"}${axes && m.cell ? " at "+m.cell : ""}`}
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
                {axes && m.active && <circle r="17" fill="none" stroke="#94591a" strokeWidth="2"/>}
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
                {map.showMarkerNames !== false && (
                  <text y="29" textAnchor="middle" className="map-marker-label">
                    {m.name}
                  </text>
                )}
              </g>
            ))}
          {onNote && [...notes,...(point?[point]:[])].map((n,i)=>
            <g key={i} pointerEvents="none" transform={`translate(${n.x*width+unit*.27} ${n.y*height-unit*.27})`}>
              <circle r="8" fill={n===point?"#f9f2ce":"#ffd478"} stroke="#4c3919"/>
              <text textAnchor="middle" fontSize="10" y="3.4" fill="#392c17">{n===point?"+":i+1}</text>
            </g>)}
        </g>
        {map.showNorth !== false && !map.asset && (
          <g className="map-north" transform={`translate(${width - 30} 30)`}>
            <path
              d="M0 22V0m-5 7 5-7 5 7"
              fill="none"
              stroke="#4d594c"
              strokeWidth="2"
            />
            <text y="-10" textAnchor="middle">
              N
            </text>
          </g>
        )}
      </svg>
      {onNote&&notes.map((n,i)=><div className="map-note-row" key={i}>
        <strong>{i+1} {square(n)}</strong><span>{n.text}</span>
        <button className="quiet" disabled={savingNote||placing} aria-label={"Remove map note "+(i+1)}
          onClick={()=>void saveNote({...n,remove:true})}>Remove</button>
      </div>)}
      {imageFailed && <p className="visual-notice" role="status">The approved map image could not be loaded. Your campaign and known places are unchanged.</p>}
      {selected && !onSelect && (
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
        {axes ? "Encounter grid" : map.referenceOnly ? "Approved reference artwork" : map.schematic ? "Reference schematic" : "Scene reference"} ·{" "}
        {axes && map.areas.length>0 && "Dark squares block sight · "}
        {map.referenceOnly ? "No tactical coordinates" : map.scaleFeet ? `${map.scaleFeet} ft per square` : "Approximate scale"}{" "}
        · Viewing and panning never move a character.
      </p>
    </div>
  );
}
function AtlasPanel({
  api,
  view,
  content,
  inspect,
  preferences,
  loadImage,
  refreshImages,
  visualStatus,
  sceneContext,
}: {
  sceneContext?: {city:Row; current:Row};
  view: Row;
  content: Row;
  inspect: (r: Row) => void;
  preferences: (v: Row) => Promise<any>;
  loadImage: (assetId: string) => Promise<void>;
  refreshImages?: () => Promise<void>;
  visualStatus?: Row;
  api:(method:string,args:Row)=>Promise<any>;
}) {
  const [query,setQuery]=useState(""),[selected,setSelected]=useState<Row|null>(null),
    [mapChoice,setMapChoice]=useState<string|null>(view.preferences?.atlas?.mapId||null),
    [loadingImage,setLoadingImage]=useState(false),[imageError,setImageError]=useState(""),
    [geometry,setGeometry]=useState<Row|null>(null),[layerError,setLayerError]=useState(""),
    [directory,setDirectory]=useState(false),[page,setPage]=useState(0),
    [layers,setLayers]=useState<Row>(()=>{
      const defaults={art:true,zones:true,districtNames:true,pins:true,names:true,states:true,coasts:false};
      if(sceneContext)return {...defaults,zones:false,districtNames:false,pins:false};
      try{return {...defaults,...JSON.parse(localStorage.getItem("sdnd-layers")||"{}"),art:true};}catch{return defaults;}
    });
  const attemptedImage=useRef<string|null>(null);
  const locations=rows(view.known?.locations);
  const parents=new Map(rows(view.knownPlaces).map(p=>[p.id,p.parents.join(" › ")]));
  const maps=atlasArtwork(rows(view.atlas?.maps||view.maps||[]));
  const byId=new Map(locations.map(p=>[p.id,p]));
  const here=byId.get(view.scene?.locationId||view.scene?.id) || view.scene;
  const map=sceneContext?.city || maps.find(m=>m.id===mapChoice) || cityArtwork(here,maps,byId) || maps.find(m=>m.overview) || maps[0];
  const [expanded,setExpanded]=useState(false);
  const card=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!expanded)return;
    const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setExpanded(false);};
    window.addEventListener("keydown",close);
    return ()=>window.removeEventListener("keydown",close);
  },[expanded]);
  useLayoutEffect(()=>{
    if(selected&&card.current)card.current.scrollIntoView({block:"nearest"});
  },[selected,map?.asset,geometry,expanded]);
  const findMap=(p:Row)=>cityArtwork(p,maps,byId) || maps.find(m=>m.assetId==="atlas:world");
  useEffect(()=>{
    setGeometry(null);setLayerError("");
    if(!map?.assetId || map.imported)return;
    let live=true;
    api("atlasLayers",{campaignId:view.id,assetId:map.assetId,sha256:map.sha256})
      .then(result=>{if(live)setGeometry(result);})
      .catch(e=>{if(live)setLayerError(e.message);});
    return ()=>{live=false;};
  },[map?.assetId,map?.sha256,view.id,view.revision,api]);
  const overlay=calibratedPlaces(geometry,map,byId);
  const projected:Row[]=overlay?[...overlay.markers,...overlay.districts.filter((p:Row)=>p.id)]:[];
  const scenePlace=sceneContext && projected.find(p=>p.id===sceneContext.current.id);
  const onMap=!!scenePlace && Number.isFinite(scenePlace.x) && Number.isFinite(scenePlace.y);
  const focused=useMemo(()=>{
    if(!selected)return onMap?{...scenePlace,center:true,neighborhood:true}:null;
    const hit=projected.find(p=>p.id===selected.id);
    if(hit)return {...hit,center:selected.center,neighborhood:!!sceneContext};
    return map?.referenceOnly?{...selected,x:null,y:null}:selected;
  },[geometry,selected,map?.id,sceneContext?.current.id,onMap]);
  const changeMap=(id:string)=>{
    setMapChoice(id);setSelected(null);setImageError("");setPage(0);setQuery("");setDirectory(false);
    attemptedImage.current=null;
  };
  const toggle=(id:string)=>{
    const next={...layers,[id]:!layers[id]};
    setLayers(next);
    if(!sceneContext)localStorage.setItem("sdnd-layers",JSON.stringify(next));
  };
  const loadSelectedImage = useCallback(async () => {
    if (!map?.assetId) return;
    attemptedImage.current = map.assetId;
    setLoadingImage(true); setImageError("");
    try { await loadImage(map.assetId); }
    catch (error: any) { setImageError(error?.message || "The approved image is not available right now."); }
    finally { setLoadingImage(false); }
  }, [map?.assetId, loadImage]);
  useEffect(() => {
    if (map?.assetId && !map.asset && attemptedImage.current !== map.assetId) loadSelectedImage();
  }, [map?.assetId, map?.asset, loadSelectedImage]);
  // The directory describes this map. Typing can still find a known place
  // on another map, including a location without a verified pin.
  const searching=query.trim().length>0;
  const indexPlaces=searching ? locations : projected;
  const filtered=indexPlaces.filter(p=>[p.name,p.description,p.kind,byId.get(p.parentId)?.name,parents.get(p.id)].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>Number(findMap(b)?.id===map?.id)-Number(findMap(a)?.id===map?.id)||a.name.localeCompare(b.name));
  const target=focused&&findMap(focused);
  const select=(p:Row)=>{
    const dest=findMap(p);
    if(!projected.some(m=>m.id===p.id)&&dest&&map?.id!==dest.id)changeMap(dest.id);
    setSelected({...p,center:true});setDirectory(false);setQuery("");setPage(0);

  };
  const layerOptions=map?.overview?[["art","Artwork"],["states","Borders"],["coasts","Coasts"],["pins","Pins"],["names","Place names"]]:
    [["art","Artwork"],["zones","Districts"],["districtNames","District names"],["pins","Pins"],["names","Place names"]];
  return (
    <div className={"panel atlas-panel"+(sceneContext?" scene-context":"")+(expanded?" atlas-wide":"")}>
      <div className="panel-heading">
        <button className="secondary compact atlas-size" onClick={()=>setExpanded(!expanded)}>{sceneContext?(expanded?"Close map":"Expand map"):(expanded?"Close expanded atlas":"Expand atlas")}</button>
        {sceneContext ? <>
          <span className="eyebrow">{[map?.locationName,byId.get(sceneContext.current.parentId)?.name].filter((n,i,a)=>n&&a.indexOf(n)===i).join(" · ")}</span>
          <h2>{view.scene?.name}</h2>
          {onMap?<button className="text-button" onClick={()=>setSelected({...scenePlace,center:true})}>Center on {scenePlace.name}</button>
           :overlay&&<p className="fine">City view · No verified pin for this scene.</p>}
        </> : <><span className="eyebrow">THE WORLD AROUND YOU</span><h2>Atlas</h2></>}
      </div>
      {!sceneContext&&<>
      {maps.length>1&&<label className="atlas-map-select">Reference map
        <select aria-label="Reference map" value={map?.id||""} onChange={e=>changeMap(e.target.value)}>
          {maps.map(m=><option key={m.id} value={m.id}>{m.name||m.id}{m.imported?" · imported artwork":" · approved artwork"}</option>)}
        </select>
      </label>}
      <div className="atlas-find">
        <Search value={query} onChange={q=>{setQuery(q);setPage(0);setDirectory(true);}} placeholder="Search known places"/>
        {(directory||projected.length>0)&&<button className="secondary compact" aria-expanded={directory} onClick={()=>setDirectory(!directory)}>{directory?"Close index":"On this map ("+projected.length+")"}</button>}
      </div>
      {directory&&<div className="location-list">
        {filtered.slice(page*8,page*8+8).map(p=><button key={p.id} className="location-row" onClick={()=>select(p)}>
          <div><strong>{p.name}</strong><small>{[words(p.kind||"Known location"),parents.get(p.id)||byId.get(p.parentId)?.name].filter(Boolean).join(" · ")}</small></div>
          <Icon name="arrow" size={14}/></button>)}
        {!filtered.length&&<p>No matching known places.</p>}
        {filtered.length>8&&<div className="journal-nav">
          <button className="text-button" disabled={!page} onClick={()=>setPage(page-1)}>Previous</button>
          <span>{page+1} / {Math.ceil(filtered.length/8)}</span>
          <button className="text-button" disabled={(page+1)*8>=filtered.length} onClick={()=>setPage(page+1)}>Next</button>
        </div>}
      </div>}
      </>}
      {!map&&<p role="status">No approved atlas image is available. Refresh the collection to try again.</p>}
      {overlay&&<div className="atlas-layers" role="group" aria-label="Map layers">
        {layerOptions.filter(([id])=>!sceneContext || id!=="art").map(([id,label])=><label key={id}><input type="checkbox" checked={!!layers[id]} onChange={()=>toggle(id)}/>{label}</label>)}
      </div>}
      {layerError&&<p role="status">Layers unavailable. {layerError}</p>}
      {loadingImage&&<p role="status">Loading approved map…</p>}
      {imageError&&<div role="alert"><p>{imageError}</p><button className="text-button" onClick={loadSelectedImage} disabled={loadingImage}>Retry image download</button></div>}
      {map&&(!map.referenceOnly||map.asset)&&<MapCanvas key={map.id} map={map}
        markers={referenceMapMarkers(map,locations)} overlay={overlay} layers={overlay?layers:undefined} focus={focused}
        initial={!sceneContext&&view.preferences?.atlas?.mapId===map.id?view.preferences.atlas:{}}
        onViewChange={sceneContext?undefined:p=>{preferences({...view.preferences,atlas:{...p,mapId:map.id}}).catch(()=>{});}}
        onSelect={p=>setSelected({...p,center:false})}/>}
      {focused&&selected?<article className="place-card" ref={card}>
        <button className="icon-button" aria-label="Close location" onClick={()=>setSelected(null)}><Icon name="close"/></button>
        <span className="eyebrow">{[words(focused.kind||"Location"),byId.get(focused.parentId)?.name].filter(Boolean).join(" · ")}</span>
        <h3>{focused.name}</h3>
        <p>{focused.description||focused.publicDescription||"No description recorded."}</p>
        <RelatedFacts view={view} entity={focused}/>
        {!Number.isFinite(focused.x)&&<p className="fine">No verified pin on this map.</p>}
        {!sceneContext&&target?.assetId?.startsWith("atlas:city:")&&target.id!==map?.id&&<button className="text-button" onClick={()=>changeMap(target.id)}>Open {target.locationName} map</button>}
        {!sceneContext&&rows(view.known?.quests).filter(q=>q.locationId===focused.id).map(q=><button key={q.id} className="text-button" onClick={()=>inspect(q)}>{q.title||q.name}</button>)}
      </article>:<p className="fine">Scroll to zoom · Drag to pan · Click a pin, label or district for details. Browsing never moves your character.</p>}
      {refreshImages&&<div className="atlas-source-status">
        <span className="fine">{visualStatus?.commit ? `Image collection ${String(visualStatus.commit).slice(0, 8)}.` : "Approved images are downloaded from the shared atlas and kept locally."}</span>
        <button type="button" className="text-button" disabled={loadingImage} onClick={async () => {
          setLoadingImage(true); setImageError("");
          try { await refreshImages(); }
          catch (error: any) { setImageError(error?.message || "The image collection could not be refreshed. Existing images remain available."); }
          finally { setLoadingImage(false); }
        }}>Refresh approved images</button>
      </div>}
    </div>
  );
}
function ScenePanel({
  view,
  content,
  preferences,
  api,
  loadImage,
  openSource,
}: {
  view: Row;
  content: Row;
  preferences: (v: Row) => Promise<any>;
  api:(method:string,args:Row)=>Promise<any>;
  loadImage:(assetId:string)=>Promise<void>;
  openSource:(sha256:string)=>Promise<void>;
}) {
  const {current,city,tactical:map}=sceneMaps(view.scene||{},rows(view.atlas?.maps || view.maps || []),rows(view.known?.locations));
  const visible=rows(view.scene?.markers).filter(m=>m.visible!==false);
  const board=encounterBoard(map,visible,view.character?.id,view.combat?.currentActorId);
  const recorded=!map && view.sourceImport && view.scene?.approximate===false ? recordedBoard(visible,view.scene.coordinateScale,view.character?.id) : null;
  const positions = visible.filter(
    (marker) =>
      marker.visible !== false &&
      Number.isFinite(marker.x) &&
      Number.isFinite(marker.y),
  );
  const minX = Math.min(0, ...positions.map((marker) => marker.x)),
    minY = Math.min(0, ...positions.map((marker) => marker.y));
  const spanX = Math.max(1, ...positions.map((marker) => marker.x - minX)),
    spanY = Math.max(1, ...positions.map((marker) => marker.y - minY));
  const diagramScale = Math.min(620 / spanX, 340 / spanY, 8);
  const diagram = {
    id: "recorded-positions",
    name: "Recorded tactical positions",
    width: Math.max(500, spanX * diagramScale + 80),
    height: Math.max(300, spanY * diagramScale + 80),
    gridSize:
      Number.isFinite(view.scene?.coordinateScale) &&
      view.scene.coordinateScale > 0
        ? (5 * diagramScale) / view.scene.coordinateScale
        : 40,
    scaleFeet:
      Number.isFinite(view.scene?.coordinateScale) &&
      view.scene.coordinateScale > 0
        ? 5
        : undefined,
    showNorth: false,
    showMarkerNames: false,
  };
  const diagramMarkers = positions.map((marker, index) => ({
    ...marker,
    x: (marker.x - minX) * diagramScale + 40,
    y: (marker.y - minY) * diagramScale + 40,
    markerLabel: index + 1,
    description: `Recorded coordinates ${marker.x}, ${marker.y}${marker.description ? ` · ${marker.description}` : ""}`,
  }));
  return (
    <div className="panel scene-panel">
      {!map && city ? (
        <AtlasPanel view={view} content={content} api={api} preferences={preferences}
          sceneContext={{city,current}} loadImage={loadImage} inspect={()=>{}}/>
      ) : <div className="panel-heading">
        <span className="eyebrow">{map ? "LOCAL PLAN" : "THE PRESENT MOMENT"}</span>
        <h2>{view.scene?.name || "Scene map"}</h2>
        {view.scene?.mapDescription && <p>{view.scene.mapDescription}</p>}
      </div>}
      {map || recorded ? (
        <>
          {recorded && <><div className="encounter-legend">{recorded.pieces.map(m=><span key={m.id}><strong className={m.type}>{m.markerLabel}</strong> {m.name} <b>{m.cell}</b>{m.elevation}</span>)}</div>
            <MapCanvas key={view.scene.id} map={recorded.map} axes={recorded.map.axes} markers={recorded.pieces} initial={{grid:true}}/>
            <p className="fine">Each square is 5 feet. Only recorded positions are shown.</p></>}
          {board && <div className="encounter-legend">
            {board.pieces.map(m=><span key={m.id} className={m.active?"is-current":""}>
              <strong className={m.type}>{m.markerLabel}</strong> {m.name} {m.cell && <b>{m.cell}</b>}{m.active && " · Current turn"}
            </span>)}
          </div>}
          {map && <MapCanvas
            key={map.id}
            map={board?.map ?? map}
            axes={board?.map.axes}
            notes={rows(view.preferences?.battleNotes).filter(n=>n?.mapId===map.id&&Number.isFinite(n.x)&&Number.isFinite(n.y)&&typeof n.text==="string")}
            onNote={async mapNote=>{await preferences({mapNote});}}
            markers={board?.pieces ?? visible}
            initial={view.preferences?.sceneMap?.mapId===map.id?view.preferences.sceneMap:{}}
            onViewChange={(p) => {
              preferences({ ...view.preferences, sceneMap: {...p,mapId:map.id} }).catch(() => {});
            }}
          />}
        </>
      ) : positions.length > 0 ? (
        <>
          <MapCanvas
            map={diagram}
            markers={diagramMarkers}
            initial={{ grid: true }}
          />
          <p className="fine">
            Position reference from the recorded coordinates. Numbers match the
            list below. No terrain, cover or travel distances are inferred.
          </p>
        </>
      ) : !city&&!view.scene?.illustration ? (
        <Empty title="No current map" icon="map">
          No verified plan or positions are available for this location.
        </Empty>
      ) : null}
      {view.scene?.illustration && view.scene.illustration.assetId!==city?.assetId && <div className="scene-illustration">
        <h3>Scene reference</h3>
        <MessageVisuals visuals={[view.scene.illustration]} openSource={openSource}/>
      </div>}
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
      {(visible.length>0||view.combat) && <div className="sheet-section">
        <h3>Known positions</h3>
        {visible.length ? (
          visible.map((m, i) => (
            <div className="position-row" key={m.id || i}>
              <span>
                {!map && !recorded && positions.includes(m)
                  ? `${positions.indexOf(m) + 1}. `
                  : ""}
                {m.name}
              </span>
              <small>
                {(board||recorded)?.pieces.find(p=>p.id===m.id)?.description || m.description ||
                  m.positionLabel || m.label ||
                  (typeof m.x === "number" && typeof m.y === "number"
                    ? `Map coordinates ${m.x}, ${m.y}`
                    : "Position not verified")}
              </small>
            </div>
          ))
        ) : (
          <p className="muted">No tactical markers are recorded.</p>
        )}
      </div>}
    </div>
  );
}
function PrivateNotesManager({
  view,
  api,
  onError,
  onInclude,
  onRefresh,
}: {
  view: Row;
  api: (m: string, a?: Row) => Promise<any>;
  onError: (m: string) => void;
  onInclude: (s: string) => void;
  onRefresh: (notes:Row[]) => void;
}) {
  const recovered = unsavedNoteDrafts.get(view.id) || null;
  const [confirm, setConfirm] = useState(false),
    [removing,setRemoving]=useState(false),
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
    mounted = useRef(true),
    latestNotes=useRef(notes);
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
        latestNotes.current=[merged,...latestNotes.current.filter(x=>x.id!==merged.id)];
        if (mounted.current) {
          setNotes(latestNotes.current);
          setStatus(dirtyRef.current ? "Unsaved changes" : "Saved locally");
          setDirty(dirtyRef.current);
        }
        onRefresh(latestNotes.current);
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
    setConfirm(false);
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
  const remove=async()=>{
    if(removing)return;
    setRemoving(true);
    try {
      await persist();
      if(dirtyRef.current)return;
      const target=current.current;
      if(!target)return;
      if(target.revision) await api("removeNote",{campaignId:view.id,id:target.id,expectedRevision:target.revision});
      latestNotes.current=latestNotes.current.filter(x=>x.id!==target.id);
      unsavedNoteDrafts.delete(view.id);
      current.current=null;
      setSelected(null);setEditor(null);setNotes(latestNotes.current);
      setDirty(false);setConfirm(false);setStatus("");
      onRefresh(latestNotes.current);
    } catch(e:any){onError(e.message);}
    finally{setRemoving(false);}
  };
  return (
    <div className="private-notes">
      <p className="fine">Personal notes are separate from established facts. Including one in chat puts it in your draft.</p>
      <Search placeholder="Find a note" value={query} onChange={setQuery}/>
          <div className="heading-inline space">
            <span className="caption">Personal notes · autosaved</span>
            <button className="text-button" disabled={removing} onClick={add}>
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
                  disabled={removing} onClick={() => choose(n)}
                >
                  <strong>{n.title || "Untitled note"}</strong>
                  <small>{String(n.body || "Empty note").slice(0, 95)}</small>
                </button>
              ))}
          </div>
          {editor ? (
            <div className="note-editor">
              <fieldset disabled={removing}>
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
                  aria-label="Your notes"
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
              </fieldset>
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
                {/* A blur can save the note and move the footer between pointer down
                    and click. Keep focus stable until the confirmation opens. */}
                <button className="text-button danger-text" disabled={removing}
                  onMouseDown={event=>event.preventDefault()}
                  onClick={()=>{setConfirm(true);void persist();}}>Delete note</button>
              </div>
              {confirm&&<div className="note-confirm" role="group" aria-label="Confirm note removal">
                <p>Remove this note from My notes? Saved revisions remain in local history and backups.</p>
                <button className="secondary compact" disabled={removing} onClick={()=>setConfirm(false)}>Cancel</button>
                <button className="secondary compact danger-text" disabled={removing} onClick={remove}>Confirm removal</button>
              </div>}
            </div>
          ) : (
            <Empty
              title={notes.length ? "Select a note" : "Leave yourself a note"}
              icon="book"
            >
              Your hypotheses stay separate from world truth and NPC knowledge.
              <button className="secondary compact" disabled={removing} onClick={add}>
                Write a note
              </button>
            </Empty>
          )}
    </div>
  );
}

function Modal({
  belowHeader,
  headerAction,
  title,
  subtitle,
  onClose,
  children,
}: {
  belowHeader?: boolean;
  headerAction?: React.ReactNode;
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
      if (belowHeader || e.key !== "Tab") return;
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
    const dialog=ref.current;
    dialog?.addEventListener("keydown", trap);
    return () => {
      dialog?.removeEventListener("keydown", trap);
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
        aria-modal={!belowHeader}
        aria-label={title}
        ref={ref}
      >
        <header>
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {headerAction}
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
  quick:boolean;
  plan: Planner;
  homebrew: Row;
  content: Row;
  onPreview: (choices: Row) => Promise<any>;
  onCreate: (data: Row) => Promise<any>;
  onCancel: () => void;
  onChooseFolder: () => Promise<any>;
  saveFolder?: string;
}) {
  const [choosing,setChoosing]=useState(props.quick);
  const [hero,setHero]=useState<(typeof starters)[number]|undefined>();
  const starts=rows(props.content.introduction?.starts);
  const [story,setStory]=useState<Row>();
  const [campaign,setCampaign]=useState("");
  const [name,setName]=useState("");
  const [homebrewSelection, setHomebrewSelection] = useState(() =>
    selectionFrom(props.homebrew.defaultSelection),
  );
  const create = (data: Row) =>
    props.onCreate({
      ...data,
      homebrewSelection,
    });
  return (
    <div className="creation-flow">
      <section className="creation-toolbar">
      <details className="creation-rules">
        <summary>
          Rules ·{" "}
          {homebrewSelection.preset === "standard-2014"
            ? "Standard 2014"
            : homebrewSelection.preset === "campaign-homebrew"
              ? "Both homebrew options"
              : "Custom selection"}
        </summary>
        <HomebrewRulesSelector
          definitions={rows(props.homebrew.definitions)}
          value={homebrewSelection}
          onChange={setHomebrewSelection}
        />
      </details>
      <strong>Level 1 character</strong>
      </section>
      <div>
        {choosing?<section className="quick-start">
          <h2>What pulls you into the story?</h2>
          <div className="quick-grid">{starts.map(start=><button type="button" key={start.id} aria-pressed={story?.id===start.id}
            onClick={()=>{setStory(start);if(!campaign||campaign===story?.title)setCampaign(start.title);}}>
            <strong>{start.title}</strong>{start.hook}
          </button>)}</div>
          <h2>How do you like to solve problems?</h2>
          <div className="quick-grid">{starters.map(r=><button type="button" key={r.id} aria-pressed={hero?.id===r.id}
            onClick={()=>{setHero(r);if(!name||name===hero?.name)setName(r.name);}}>
            <strong>{r.title}</strong>{r.blurb}
          </button>)}</div>
          <p>Each human adventurer uses the standard array and starting equipment. All choices stay editable. You roll your own dice unless you choose delegation.</p>
          <div className="form-columns">
            <label>Campaign name<input value={campaign} maxLength={80} onChange={e=>setCampaign(e.target.value)}/></label>
            <label>Character name<input value={name} maxLength={60} onChange={e=>setName(e.target.value)}/></label>
          </div>
          <div className="quick-actions">
            <button className="primary" disabled={!hero||!story||!name.trim()||!campaign.trim()} onClick={()=>{
              props.plan.change({...props.plan.draft,pick:story!.id});setChoosing(false);
            }}>Review character &amp; opening</button>
            <button className="text-button" onClick={()=>{setHero(undefined);setChoosing(false);}}>Build from scratch</button>
          </div>
        </section>:<CharacterCreator
          starter={hero?{id:hero.id,campaign,name}:undefined}
          plan={props.plan}
          catalog={props.content.characterOptions || {}}
          content={props.content}
          onPreview={props.onPreview}
          onCreate={create}
          onCancel={props.onCancel}
          onChooseFolder={props.onChooseFolder}
          saveFolder={props.saveFolder}
        />}
      </div>
    </div>
  );
}
function WorldReviews({view,api,busy}:{view:Row;api:(method:string,args?:Row)=>Promise<any>;busy:boolean}){
  const [status,setStatus]=useState<Row|null>(null),[error,setError]=useState(""),[working,setWorking]=useState(false);
  const labels:Record<string,string>={atlas:"Atlas",estates:"Estates",quests:"Quest development",shops:"Magic shops",maintenance:"Continuity and journal"};
  const stages:Record<string,string>={reserved:"Requested",failed:"Review unavailable",ready:"Draft ready",previous:"Prior draft retired",queued:"Scheduled",off:"Off"};
  useEffect(()=>{
    let active=true;
    const read=()=>api("worldJobStatus",{campaignId:view.id}).then(s=>{if(active)setStatus(s);})
      .catch(()=>{if(active)setError("Could not read campaign checks.");});
    void read();
    const timer=setInterval(read,10000);
    return ()=>{active=false;clearInterval(timer);};
  },[view.id,view.revision,api]);
  const run=async(toggle:boolean)=>{
    setWorking(true);setError("");
    try{
      setStatus(await api(toggle?"setWorldJobs":"checkWorldJobs",{campaignId:view.id,revision:view.revision,...(toggle?{enabled:!status?.enabled}:{})}));
    } catch(e:any){setError(e.message);}finally{setWorking(false);}
  };
  const disabled=busy||working||!status||status.waiting;
  return <section className="world-reviews" aria-label="Campaign automation">
    <h3>Campaign automation</h3>
    <p>Local checks follow this save’s game clock. Closing the app pauses all work. Only play advances the story.</p>
    <table><thead><tr><th>Review</th><th>Local</th><th>ChatGPT today</th></tr></thead>
      <tbody>{rows(status?.jobs).map(row=><tr key={row.lane}><td>{labels[row.lane]}</td><td>{words(row.local)}</td><td>{stages[row.ai]}</td></tr>)}</tbody>
    </table>
    <p className="fine" role="status">{status?.waiting?"Finish the pending reply before running checks.":status?.checkedAt?
      "Last local check at revision "+status.revision+" · "+new Date(status.checkedAt).toLocaleString():"Awaiting the first local check."}</p>
    <button type="button" disabled={disabled} className="secondary" onClick={()=>run(false)}>Recheck locally</button>
    <h4>Private DM preparation</h4>
    <p>Background AI starts automatically when ChatGPT is connected. While this save is open and idle, the selected model can receive relevant private campaign records in up to five extra requests per UTC day. This uses your plan. Turning it off for this save lasts across reconnects.</p>
    <button type="button" aria-pressed={!!status?.enabled} className="secondary" disabled={busy||working||!status?.available||(!status.enabled&&status.waiting)}
      onClick={()=>run(true)}>{status?.enabled?"Turn off background AI":"Allow background AI for this save"}</button>
    {!status?.available&&<p className="fine">Connect ChatGPT and choose a model to enable preparation.</p>}
    {error&&<p className="inline-error" role="alert">{error}</p>}
  </section>;
}

function Settings({
  theme,setTheme,
  boot,
  view,
  busy,
  api,
  refresh,
  onNotice,
  onError,
  onView,
  onDeleted,
  onManageNotes,
}: {
  boot: Row;
  view: Row | null;
  busy: boolean;
  api: (m: string, a?: Row) => Promise<any>;
  refresh: () => Promise<any>;
  onNotice: (m: string) => void;
  onError: (m: string) => void;
  onView: (v: Row) => void;
  onDeleted: () => void;
  onManageNotes: () => void;
  theme: string; setTheme: (value:string)=>void;
}) {
  const [working, setWorking] = useState(""),
    [model, setModel] = useState(boot.model || ""),
    [worldReview,setWorldReview] = useState<Row|null>(null),
    [homebrewSelection, setHomebrewSelection] = useState(() =>
      selectionFrom(view?.rules?.homebrew),
    ),
    [rollForMe, setRollForMe] = useState(view?.delegateDice === true),
    [homebrewReview, setHomebrewReview] = useState<Row | null>(null),
    [sourceReview, setSourceReview] = useState<Row | null>(null);
  useEffect(() => {
    setRollForMe(view?.delegateDice === true);
    setHomebrewSelection(selectionFrom(view?.rules?.homebrew));
    setHomebrewReview(null);
    setWorldReview(null);
  }, [view?.id, view?.revision]);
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
      <section className="appearance">
        <h3>Appearance</h3>
        <div className="segmented" aria-label="Color theme">
          {["dark","light"].map(mode=><button key={mode} className={theme===mode?"active":""} aria-pressed={theme===mode} onClick={()=>setTheme(mode)}>{mode==="dark"?"Dark mode":"Light mode"}</button>)}
        </div>
      </section>
      <details className="audio-options">
        <summary>Audio &amp; dictation</summary>
        <SpeechSettings/>
      </details>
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
                aria-label="DM model"
                value={model}
                disabled={!!working || busy}
                onChange={(e) => {
                  setModel(e.target.value);
                  run("model", () =>
                    api("setModel", { model: e.target.value }),
                  );
                }}
              >
                <option value="" disabled>Choose an available model</option>
                {model && !rows(boot.models).some((entry) => entry.slug === model) && (
                  <option value={model}>{model} · refresh catalogue to verify availability</option>
                )}
                {rows(boot.models).map((m) => (
                  <option key={m.slug || m.id} value={m.slug || m.id}>
                    {m.name || m.display_name || m.slug || m.id}
                  </option>
                ))}
              </select>
            </label>
            {boot.modelSettings?.error && (
              <p className="inline-error" role="alert">{boot.modelSettings.error.message}</p>
            )}
            {rows(boot.models).some((entry) => entry.slug === model) && (
              <label>
                Thinking
                <select
                  aria-label="Thinking effort"
                  value={boot.modelSettings?.reasoningEffort || ""}
                  disabled={!!working || busy || !boot.modelSettings?.reasoningEfforts?.length}
                  onChange={(e) => run("reasoning", () => api("setReasoning", { reasoningEffort: e.target.value || null }))}
                >
                  <option value="">Model default</option>
                  {(boot.modelSettings?.reasoningEfforts || []).map((effort: string) => <option key={effort} value={effort}>{words(effort)}</option>)}
                </select>
                <span className="fine">High is selected when the model supports it. Higher settings may take longer. The selected model and thinking setting are preserved for interrupted replies.</span>
              </label>
            )}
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
      {view && (
        <section className="homebrew-settings">
          <h3>Campaign rules</h3>
          <label>
            <input type="checkbox" disabled={!!working || busy} checked={rollForMe}
              onChange={event => { setRollForMe(event.target.checked); setHomebrewReview(null); }} />
            Let the DM roll my dice
          </label>
          <p className="fine">Clear this to roll your own dice. You always control your choices and spending.</p>
          <p>
            Review house-rule changes for this campaign. They apply to future
            actions; current resources and accepted history stay as recorded.
          </p>
          <HomebrewRulesSelector
            definitions={rows(boot.homebrew?.definitions)}
            value={homebrewSelection}
            disabled={!!working || busy}
            onChange={(value) => {
              setHomebrewSelection(value);
              setHomebrewReview(null);
            }}
          />
          <button
            type="button"
            className="secondary"
            disabled={
              !!working ||
              busy ||
              (sameSelection(homebrewSelection, view.rules?.homebrew) && rollForMe === (view.delegateDice === true))
            }
            onClick={() =>
              run("review-rules", async () => {
                setHomebrewReview(
                  await api("previewHomebrew", {
                    campaignId: view.id,
                    expectedRevision: view.revision,
                    homebrewSelection,
                    delegateDice: rollForMe,
                  }),
                );
              })
            }
          >
            Review rule changes
          </button>
          {homebrewReview && (
            <div
              className="review-box"
              role="region"
              aria-label="Rule change review"
            >
              <h4>Prospective rule changes</h4>
              <ul>
                {rows(homebrewReview.changes).map((change, index) => (
                  <li key={change.id || index}>
                    {change.label ||
                      rows(boot.homebrew?.definitions).find(
                        (item) => item.id === change.id,
                      )?.label ||
                      change.id}
                    :{" "}
                    {(change.after ?? change.enabled) ? "Enabled" : "Disabled"}
                  </li>
                ))}
              </ul>
              {rows(homebrewReview.warnings).map((warning, index) => (
                <p className="fine" key={warning.code || index}>
                  {typeof warning === "string"
                    ? warning
                    : warning.message || warning.detail}
                </p>
              ))}
              <p className="fine">
                Changing rules preserves current health and resources. Existing exceptions remain specific to their character.
              </p>
              <div className="button-row">
                <button
                  className="secondary"
                  disabled={!!working || busy}
                  onClick={() => setHomebrewReview(null)}
                >
                  Cancel rule review
                </button>
                <button
                  className="primary"
                  disabled={!!working || busy}
                  onClick={() =>
                    run("apply-rules", async () => {
                      const result = await api("applyHomebrew", {
                        campaignId: view.id,
                        expectedRevision: view.revision,
                        token: homebrewReview.token,
                      });
                      onView(result);
                      setHomebrewReview(null);
                      onNotice(
                        "House rules updated for future actions. Current resources are preserved.",
                      );
                    })
                  }
                >
                  Apply reviewed rules
                </button>
              </div>
            </div>
          )}
        </section>
      )}
      {view && (
        <section>
          <h3>Approved portraits</h3>
          <p>Choose an existing picture for a known person. It stays with this save and its backups. Ask the DM in chat to show it.</p>
          <form onSubmit={e=>{
            e.preventDefault();
            const actorId=new FormData(e.currentTarget).get("person");
            run("portrait",async()=>{
              const r=await api("addPortrait",{campaignId:view!.id,actorId});
              if(r?.saved)onNotice("Approved portrait saved with this campaign.");
            });
          }}>
            <select name="person" aria-label="Portrait subject">
              {[...new Map([view.character,...rows(view.party),...rows(view.known?.actors)].filter(a=>a?.id&&a.name).map(a=>[a.id,a.name])).entries()].map(([id,name])=><option key={id} value={id}>{name}</option>)}
            </select>
            <button type="submit" className="secondary" disabled={!!working || busy || !!view.pending?.length}>Add portrait</button>
          </form>
        </section>
      )}
      {view && (
        <section>
          <h3>DM diagnostics</h3>
          <ImageSearchStatus key={view.id} load={() => api("imageDiagnostics", { campaignId: view.id })} />
          <p>Export model settings, timings, token counts, errors and save status for up to 12 recent turns. No conversation text, campaign names, private story details or credentials. Nothing is uploaded.</p>
          <button className="secondary" disabled={!!working || busy} onClick={() => run("diagnostics", async () => {
            const r = await api("exportDiagnostics", { campaignId: view!.id });
            if (r?.saved) onNotice("Redacted DM diagnostics saved.");
          })}>Export DM diagnostics</button>
        </section>
      )}
      {view && (
        <section>
          <h3>Personal notes</h3>
          <p>
            Manage private notes without changing campaign events or character
            resources.
          </p>
          <button className="secondary" onClick={onManageNotes}>
            Manage private notes
          </button>
        </section>
      )}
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
        <button
          className="secondary source-import-button"
          disabled={!!working || busy}
          onClick={() =>
            run("review-source-import", async () => {
              const result = await api("previewSourceImport");
              if (result && !result.canceled) setSourceReview(result);
            })
          }
        >
          Import source campaign
        </button>
        {view && (
          <div className="campaign-removal">
            <div>
              <strong>{view.name}</strong>
              <small>Export a backup first if you want to keep a copy.</small>
            </div>
            <button
              className="secondary"
              disabled={!!working || busy}
              onClick={() => run("delete", async () => {
                const result = await api("deleteCampaign", { campaignId: view.id, expectedRevision: view.revision });
                if (result.deleted) onDeleted();
              })}
            >
              Delete campaign
            </button>
          </div>
        )}
        {sourceReview && (
          <SourceImportReview
            preview={sourceReview}
            busy={!!working || busy}
            onCancel={() => setSourceReview(null)}
            onConfirm={() =>
              run("source-import", async () => {
                const result = await api("confirmSourceImport", {
                  token: sourceReview.token,
                });
                onView(result);
                setSourceReview(null);
                onNotice(
                  "Source campaign imported as a separate local copy. GitHub remains unchanged.",
                );
              })
            }
          />
        )}
        <p className="fine">
          Choosing another save folder opens that folder’s campaign library.
          Existing campaigns remain in their original folder.
        </p>
      </section>
      {view&&<WorldReviews key={view.id} view={view} api={api} busy={busy||!!working}/>}
      <section aria-label="Shared world reference status">
        <h3>Shared world references</h3>
        {view && <p>{boot.worldContext?.sequence ? "Selected release " + boot.worldContext.sequence + "." : "This campaign keeps its original references."} Release 4 includes 368 accounts of local history, culture and faith. Updating references leaves past events unchanged.</p>}
        <p>The DM can look up world lore, rules and preparation across the shared repository. Retrieved sources are cached on this computer; your campaign history and saves remain local.</p>
        <p className="fine">
          {boot.worldContext?.commit ? `Cached world revision ${String(boot.worldContext.commit).slice(0, 8)}.` : "The shared reference cache is prepared when the DM needs it."}
          {boot.worldContext?.offline ? " Cached sources are available offline." : ""}
          {Number.isSafeInteger(boot.worldContext?.documents) ? ` ${boot.worldContext.cachedDocuments || 0} of ${boot.worldContext.documents} shared source files cached.` : ""}
          {boot.worldContext?.campaignCommit ? ` This campaign uses revision ${String(boot.worldContext.campaignCommit).slice(0,8)}.` : ""}
        </p>
        {view ? <>
          <button type="button" className="secondary compact" disabled={!!working||busy}
            onClick={()=>run("world",async()=>{
              setWorldReview(null);
              setWorldReview(await api("refreshWorld",{campaignId:view.id}));
            })}>{working==="world"?"Checking release…":"Check world release"}</button>
          {!(boot.worldContext?.sequence >= 4) && <button type="button" className="secondary compact" disabled={!!working||busy}
            onClick={()=>run("bundled",async()=>{
              setWorldReview(null);
              setWorldReview(await api("refreshWorld",{campaignId:view.id,bundled:true}));
            })}>Review included release 4</button>}
          {boot.worldContext?.canRollback&&<button type="button" className="text-button" disabled={!!working||busy}
            onClick={()=>run("rollback",async()=>{
              setWorldReview(null);
              setWorldReview(await api("refreshWorld",{campaignId:view.id,rollback:true}));
            })}>Review previous release</button>}
          {worldReview&&(worldReview.available?<div className="review-box">
            <p>{worldReview.rollback?"Restore":"Use"} {worldReview.sequence?"release "+worldReview.sequence:"earlier references"} for {view.name||"this campaign"}?</p>
            <p>Revision {String(worldReview.from).slice(0,8)} → {String(worldReview.to).slice(0,8)}</p>
            <p>{worldReview.changes.added} new, {worldReview.changes.changed} revised, {worldReview.changes.removed} removed.
              {worldReview.guidanceChanged?" The DM instructions will also change.":""}
              {worldReview.atlasChanged?" This also updates the DM’s atlas references.":""}</p>
            <button className="secondary compact" disabled={!!working||busy} type="button"
              onClick={()=>run("adopt-world",async()=>{
                await api("adoptWorld",{campaignId:view.id,token:worldReview.token});
                setWorldReview(null);onNotice("Updated references for future replies. Your accepted history is unchanged.");
              })}>{worldReview.rollback?"Restore previous references":"Use this release"}</button>
            <button type="button" className="text-button" disabled={!!working||busy} onClick={()=>setWorldReview(null)}>Keep current</button>
          </div>:<p role="status">{worldReview.message}</p>)}
        </>:<p className="fine">Open a campaign to review its reference updates.</p>}
        <p className="fine">Checking downloads verified references for review. Only an approved change affects future replies in this campaign. Rules, past events and the game clock stay unchanged.</p>
      </section>
      <section>
        <h3>Desktop {boot.version} · Starting package</h3>
        <p>Build <code>{boot.buildId}</code></p>
        <p>{boot.content?.name} <span className="version">v{boot.content?.version} · {boot.content?.sha256?.slice(0, 12)}</span></p>
        <p className="fine">{boot.content?.starter?.message} Existing saves keep their original starter.</p>
      </section>
      <section>
        <h3>Atlas and artwork</h3>
        <p className="fine">{boot.worldVisuals?.commit ? "Verified image collection " + boot.worldVisuals.commit.slice(0, 10) : "Image collection unavailable"}. Refreshing keeps discoveries and the game clock unchanged.</p>
        {boot.worldVisuals?.notice && <p role="status">{boot.worldVisuals.notice}</p>}
        <button type="button" className="secondary compact" disabled={!!working || busy}
          onClick={() => run("visuals", async () => { await api("refreshVisuals"); })}>
          {working === "visuals" ? "Refreshing…" : "Refresh atlas and artwork"}
        </button>
      </section>
      <p className="fine">
        Desktop development alpha · signed release and independent
        account/playtesting status are documented with this build.
      </p>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
