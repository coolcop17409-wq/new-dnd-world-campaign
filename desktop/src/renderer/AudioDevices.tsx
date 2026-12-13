import React, { useLayoutEffect, useRef, useState } from "react";
import {
  audioError, choices, playRecording, revealDevices, saveDevice,
  selectedDevice, startCapture, testOutput, type Capture, type DeviceKind
} from "./audio-devices";
import "./audio-devices.css";

type Test = "starting" | "recording" | "preview" | "output" | "refresh";
const inputKind = "audioinput";
const outputKind = "audiooutput";

export function AudioDevices({ disabled = false }: { disabled?: boolean }) {
  const [devices, setDevices] = useState<MediaDeviceInfo[] | null>(null);
  const [input, setInput] = useState(() => selectedDevice(inputKind));
  const [output, setOutput] = useState(() => selectedDevice(outputKind));
  const [stage, setStage] = useState<Test | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [level, setLevel] = useState(0);
  const job = useRef<AbortController | null>(null);
  const capture = useRef<Capture | null>(null);
  const generation = useRef(0);
  const available = !!navigator.mediaDevices?.enumerateDevices && typeof AudioContext !== "undefined";
  const route = available && "setSinkId" in AudioContext.prototype;
  const busy = disabled || !!stage;

  function updateList() {
    const request = ++generation.current;
    navigator.mediaDevices.enumerateDevices().then(list => {
      if (generation.current === request) setDevices(list);
    }).catch(() => {
      if (generation.current === request) setError("Device names are unavailable. Try Refresh devices.");
    });
  }

  function release() {
    const controller = job.current;
    job.current = null;
    controller?.abort();
    capture.current?.cancel();
    capture.current = null;
  }
  function stop(text = "") {
    release();
    setStage(null);
    setLevel(0);
    setMessage(text);
  }

  useLayoutEffect(() => {
    if (!available) return;
    updateList();
    const suspend = () => { if (job.current) stop("Audio test stopped."); };
    const escape = (e: KeyboardEvent) => {
      if (job.current && e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        suspend();
      }
    };
    navigator.mediaDevices.addEventListener("devicechange", updateList);
    window.addEventListener("blur", suspend);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("keydown", escape, true);
    return () => {
      ++generation.current;
      release();
      navigator.mediaDevices.removeEventListener("devicechange", updateList);
      window.removeEventListener("blur", suspend);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("keydown", escape, true);
    };
  }, [available]);

  useLayoutEffect(() => {
    if (disabled && job.current) stop();
  }, [disabled]);

  function failed(signal: AbortSignal, reason: unknown) {
    if (signal.aborted) return;
    stop();
    setError(audioError(reason));
  }

  async function playSample() {
    const signal = job.current?.signal;
    const recorder = capture.current;
    if (!signal || !recorder || signal.aborted) return;
    capture.current = null;
    let wav: Uint8Array | undefined;
    try {
      wav = recorder.stop();
      setStage("preview");
      await playRecording(wav, signal);
      if (!signal.aborted) stop("Microphone test finished. The recording was discarded.");
    } catch (e) {
      failed(signal, e);
    } finally {
      wav?.fill(0);
    }
  }

  async function begin(mode: "refresh" | "starting" | "output") {
    if (busy || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    setError(""); setMessage(""); setStage(mode);
    try {
      if (mode === "output") {
        await testOutput(signal);
        if (!signal.aborted) stop("Speaker test finished.");
        return;
      }
      const permission = await window.game.invoke("permitAudioInput", {});
      if (signal.aborted) return;
      if (!permission.ok) throw new Error(permission.error?.message || "Unable to open your microphone.");
      if (mode === "refresh") {
        const list = await revealDevices(signal);
        if (signal.aborted) return;
        ++generation.current;
        setDevices(list);
        stop("Device list refreshed.");
        return;
      }
      const recorder = await startCapture({
        limitSeconds: 4, signal, onLevel: setLevel, onLimit: playSample,
        onError: detail => failed(signal, new Error(detail))
      });
      if (signal.aborted) return recorder.cancel();
      capture.current = recorder;
      setStage("recording");
      updateList();
    } catch (e) {
      failed(signal, e);
    }
  }

  function chooser(kind: DeviceKind) {
    const microphone = kind === inputKind;
    const selected = microphone ? input : output;
    const rows = choices(devices || [], kind);
    const missing = selected.id && !rows.some(device => device.id === selected.id);
    const label = microphone ? "Audio input" : "Audio output";
    return <div className="audio-choice">
      <label>{label}
        <select aria-label={label} value={selected.id}
          disabled={busy || (!microphone && !route)}
          onChange={event => {
            const option = rows.find(d => d.id === event.target.value) || {id:"",label:"System default"};
            try {
              saveDevice(kind, option);
              (microphone ? setInput : setOutput)(option);
              setMessage(""); setError("");
            } catch { setError("Could not save this device selection."); }
          }}>
          <option value="">System default</option>
          {missing && <option disabled value={selected.id}>{selected.label} · check connection</option>}
          {rows.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
      </label>
      {microphone ?
        <button id="audio-test-input" className="secondary" type="button"
          disabled={busy} onClick={() => begin("starting")}>Test microphone</button> :
        <button id="audio-test-output" className="secondary" type="button"
          disabled={busy} onClick={() => begin("output")}>Test speakers</button>}
    </div>;
  }

  return <section className="audio-devices">
    <div className="heading-inline">
      <h3>Audio devices</h3>
      {available && <button id="audio-enable-devices" type="button" className="text-button"
        disabled={busy} onClick={() => begin("refresh")}>Refresh devices</button>}
    </div>
    {!available ? <p>Audio devices are unavailable on this computer.</p> : <>
      <p>Refresh briefly opens the default microphone to show device names. Your choices stay on this computer.</p>
      {chooser(inputKind)}
      {chooser(outputKind)}
      {!route && <p>Use your system settings to change the audio output.</p>}
      <p>Test microphone records four seconds and plays them back on the selected output. You can also replay a voice draft before sending.</p>
      {stage && <div className="audio-test">
        <span role="status">{({
          refresh: "Checking devices…", starting: "Opening microphone…",
          recording: "Listening…", preview: "Playing recording…", output: "Playing test tone…"
        })[stage]}</span>
        {stage === "recording" && <>
          <meter min={0} max={1} value={level} aria-label="Microphone level" />
          <button type="button" className="secondary compact" onClick={playSample}>Play now</button>
        </>}
        <button type="button" className="secondary compact" onClick={() => stop("Audio test stopped.")}>Stop test</button>
      </div>}
      {error && <p role="alert" className="inline-error">{error}</p>}
      {message && <p role="status">{message}</p>}
    </>}
  </section>;
}
