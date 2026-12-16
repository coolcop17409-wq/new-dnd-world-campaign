import React, { useEffect, useRef, useState } from "react";
import { isLocalVisualURL, visualSubjectLabel, type VisualRow } from "./visual-media";

function displaySubject(visual: VisualRow) {
  const label = visualSubjectLabel(visual);
  if (visual.localPortrait) return visual.caption || label;
  return label.replace(/^(?:Pinterest|ArtStation|DeviantArt)\s+(?:fantasy (?:art|landscape)\s+)?/i, "")
    .replace(/\s+(?:from |on )?(?:Pinterest|ArtStation|DeviantArt)$/i, "").trim() || label;
}

function VisualCard({ visual, enlarge, openSource }: {
  visual: VisualRow;
  enlarge: (visual: VisualRow) => void;
  openSource?: (sha256: string) => Promise<void>;
}) {
  const [failed, setFailed] = useState(false), [sourceError, setSourceError] = useState("");
  const valid = isLocalVisualURL(visual.url), title = displaySubject(visual);
  useEffect(() => setFailed(false), [visual.url]);
  return <figure className="visual-card" data-visual-id={visual.assetId}>
    {valid && !failed ? <button type="button" className="visual-image-button" aria-label={`Enlarge image: ${title}`} onClick={() => enlarge(visual)}>
      <img src={visual.url} alt={visual.alt || title} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      <span className="visual-expand" aria-hidden="true">View image</span>
    </button> : <div className="visual-missing" role="status">Image unavailable for {title}. The conversation and saved campaign remain available.
      {valid && failed && <button type="button" className="text-button" onClick={() => setFailed(false)}>Retry image</button>}
    </div>}
    <figcaption>
      <span>{title}</span>
      {openSource && !visual.localPortrait && /^[a-f0-9]{64}$/.test(visual.sha256 || "") && <button type="button" className="text-button visual-source" onClick={() => {
        setSourceError("");
        openSource(visual.sha256).catch(error => setSourceError(error?.message || "The image source could not be opened."));
      }}>Image source</button>}
    </figcaption>
    {sourceError && <p className="visual-notice" role="status">{sourceError}</p>}
  </figure>;
}

function VisualLightbox({ visual, close }: { visual: VisualRow; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    const focus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element?.showModal();
    return () => { element?.close(); focus?.focus(); };
  }, []);
  return <dialog ref={dialog} className="visual-lightbox" aria-label={`Image: ${visualSubjectLabel(visual)}`} onCancel={event => { event.preventDefault(); close(); }} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <button type="button" className="visual-close" onClick={close} autoFocus aria-label="Close image">Close image ×</button>
    <img src={visual.url} alt={visual.alt || visualSubjectLabel(visual)} />
    <p>{displaySubject(visual)}</p>
  </dialog>;
}

export function MessageVisuals({ visuals, notices, openSource }: {
  visuals?: VisualRow[];
  notices?: VisualRow[];
  openSource?: (sha256: string) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState<VisualRow | null>(null);
  const images: VisualRow[] = Array.isArray(visuals) ? visuals.map(visual => ({ ...visual, url: visual.url || visual.imageUrl })) : [], missing = Array.isArray(notices) ? notices : [];
  return <>
    {!!images.length && <div className={`message-visuals ${images.length > 1 ? "multiple" : ""}`}>
      {images.map((visual, index) => <VisualCard key={`${visual.sha256 || visual.assetId}-${index}`} visual={visual} enlarge={setExpanded} openSource={openSource} />)}
    </div>}
    {!!missing.length && <details className="visual-notice">
      <summary>Unavailable artwork · {missing.map(visualSubjectLabel).join(", ")}</summary>
      {missing.map((notice, index) => <p key={index}>{notice.reason || "No verified image was attached."}</p>)}
    </details>}
    {expanded && isLocalVisualURL(expanded.url) && <VisualLightbox visual={expanded} close={() => setExpanded(null)} />}
  </>;
}
