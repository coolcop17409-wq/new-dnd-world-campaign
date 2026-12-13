// Audio choices are specific to this computer. They never enter a campaign,
// provider request, transcript or export.
export type DeviceKind = "audioinput" | "audiooutput";
export type DeviceChoice = { id: string; label: string };
const key = (kind: DeviceKind) => "sdnd-audio-" + kind;
const RATE = 16000;
const MAX_SECONDS = 120;
const unavailable = (kind: DeviceKind) => kind === "audioinput"
  ? "The selected microphone is unavailable. Choose another input in Audio settings."
  : "The selected speakers are unavailable. Choose another output in Audio settings.";
const aborted = () => new DOMException("Audio stopped.", "AbortError");

export function selectedDevice(kind: DeviceKind): DeviceChoice {
  const stored = localStorage.getItem(key(kind));
  if (!stored) return { id: "", label: "System default" };
  try {
    const data = JSON.parse(stored);
    if (typeof data?.id === "string" && data.id && typeof data.label === "string") return data;
  } catch { /* Do not silently revert to a different device. */ }
  return { id: "invalid-selection", label: "Select a device" };
}

export function saveDevice(kind: DeviceKind, device: DeviceChoice) {
  if (device.id) localStorage.setItem(key(kind), JSON.stringify(device));
  else localStorage.removeItem(key(kind));
}

export function choices(devices: MediaDeviceInfo[], kind: DeviceKind) {
  const rows = new Map<string, DeviceChoice>();
  for (const device of devices) {
    if (device.kind !== kind || !device.deviceId || device.deviceId === "default") continue;
    rows.set(device.deviceId, { id: device.deviceId, label: device.label ||
      (kind === "audioinput" ? "Microphone " : "Speaker ") + (rows.size + 1) });
  }
  return Array.from(rows.values());
}

function release(stream?: MediaStream) {
  stream?.getTracks().forEach(track => track.stop());
}

export function audioError(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError")
      return "Allow microphone access in your device’s privacy settings and try again.";
    if (error.name === "NotReadableError")
      return "The microphone is busy or inaccessible. Close other audio apps or select another input.";
    if (error.name === "OverconstrainedError" || error.name === "NotFoundError")
      return unavailable("audioinput");
    return "Audio is unavailable. Check your devices and permissions.";
  }
  return error instanceof Error ? error.message : "Audio is unavailable.";
}

// A browser permission prompt can outlive the window, or remain open forever.
// Stop any late stream even if the caller has already closed the dialog.
function openInput(id: string, signal?: AbortSignal): Promise<MediaStream> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(aborted());
    if (!navigator.mediaDevices?.getUserMedia)
      return reject(new Error("Microphone access is unavailable on this device."));
    let active = true;
    const cleanup = () => {
      active = false;
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    };
    const cancel = () => { cleanup(); reject(aborted()); };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Microphone access timed out. Check permissions and try again."));
    }, 15000);
    signal?.addEventListener("abort", cancel, { once: true });
    const audio: MediaTrackConstraints = {
      channelCount: { ideal: 1 }, noiseSuppression: true, autoGainControl: true,
      echoCancellation: true, ...(id ? { deviceId: { exact: id } } : {})
    };
    navigator.mediaDevices.getUserMedia({ audio, video: false }).then(stream => {
      if (!active) return release(stream);
      cleanup();
      const track = stream.getAudioTracks()[0];
      if (!track || track.readyState === "ended" || (id && track.getSettings().deviceId !== id)) {
        release(stream);
        reject(new Error(unavailable("audioinput")));
      } else resolve(stream);
    }, reason => { cleanup(); reject(new Error(audioError(reason))); });
  });
}

// Requesting input on Refresh is necessary on systems where device IDs,
// names and speaker choices remain hidden before microphone permission.
export async function revealDevices(signal: AbortSignal) {
  const stream = await openInput("", signal);
  const stop = () => release(stream);
  try {
    if (signal.aborted) throw aborted();
    signal.addEventListener("abort", stop, { once: true });
    return await navigator.mediaDevices.enumerateDevices();
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}

// Encode each input block once. Keep only 16-bit PCM, grow by a second at a
// time and hand off an exact-size, fixed buffer for playback, IPC and retry.
function wavWriter(limit: number) {
  const maxByteLength = 44 + 2 * limit;
  const buffer = new ArrayBuffer(44, { maxByteLength });
  const view = new DataView(buffer);
  let count = 0, audible = 0;
  function clear() {
    if (buffer.byteLength) new Uint8Array(buffer).fill(0);
  }
  function append(samples: Float32Array) {
    const length = Math.min(samples.length, limit - count);
    const end = 44 + (count + length) * 2;
    if (end > buffer.byteLength) {
      const seconds = Math.ceil((count + length) / RATE);
      buffer.resize(Math.min(maxByteLength, 44 + seconds * RATE * 2));
    }
    let peak = 0;
    for (let i = 0; i < length; i++) {
      const sample = Math.min(1, Math.max(-1, samples[i]));
      peak = Math.max(peak, Math.abs(sample));
      if (Math.abs(sample) > 0.001) audible++;
      view.setInt16(44 + count++ * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
    }
    return peak;
  }
  function finish() {
    try {
      if (count < RATE / 8) throw new Error("Recording was too short. Speak after Listening appears.");
      if (audible < 160) throw new Error("No sound detected. Check the selected microphone and its volume.");
      const bytes = 44 + count * 2;
      const marker = (offset: number, text: string) => {
        for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
      };
      marker(0, "RIFF"); view.setUint32(4, bytes - 8, true);
      marker(8, "WAVEfmt "); view.setUint32(16, 16, true);
      view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true);
      view.setUint16(32, 2, true); view.setUint16(34, 16, true);
      marker(36, "data"); view.setUint32(40, count * 2, true);
      return new Uint8Array(buffer.transferToFixedLength(bytes));
    } finally {
      // On success the consumer owns the detached bytes. Wipe rejected clips.
      clear();
    }
  }
  return { append, clear, finish, get count() { return count; } };
}

export function microphoneWav(samples: Float32Array): Uint8Array<ArrayBuffer> {
  if (samples.length > RATE * MAX_SECONDS) throw new Error("Recording exceeded two minutes.");
  const writer = wavWriter(samples.length);
  writer.append(samples);
  return writer.finish();
}

export type Capture = { stop: () => Uint8Array<ArrayBuffer>; cancel: () => void };
type CaptureOptions = {
  onLevel?: (level: number) => void;
  onLimit: () => void;
  onError: (message: string) => void;
  signal?: AbortSignal;
  limitSeconds?: number;
};

export async function startCapture(options: CaptureOptions): Promise<Capture> {
  const { signal, onLevel, onError, onLimit, limitSeconds = MAX_SECONDS } = options;
  if (!Number.isFinite(limitSeconds) || limitSeconds < 1 || limitSeconds > MAX_SECONDS)
    throw new Error("Recording limit must be between one second and two minutes.");
  const id = selectedDevice("audioinput").id;
  const limitSamples = Math.floor(limitSeconds * RATE);
  const writer = wavWriter(limitSamples);
  const stream = await openInput(id, signal);
  const track = stream.getAudioTracks()[0];
  let context: AudioContext | undefined, source: MediaStreamAudioSourceNode | undefined;
  let processor: AudioWorkletNode | undefined, timeout: ReturnType<typeof setTimeout> | undefined;
  let active = true, ready = false, reachedLimit = false, meterStart = 0, peak = 0;
  function cleanup() {
    if (!active) return;
    active = false;
    if (timeout !== undefined) clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
    track.removeEventListener("ended", ended);
    release(stream);
    if (processor) {
      processor.port.onmessage = null;
      processor.port.close();
      processor.disconnect();
    }
    source?.disconnect();
    void context?.close().catch(() => {});
  }
  function cancel() { cleanup(); writer.clear(); }
  function ended() {
    if (!active) return;
    cancel();
    if (ready) onError(unavailable("audioinput"));
  }
  function limit() {
    if (!active || reachedLimit) return;
    reachedLimit = true;
    // Always release the hardware at the deadline, even if the owner
    // schedules stop() from a later React callback.
    release(stream);
    onLimit();
  }
  function check() {
    if (signal?.aborted) throw aborted();
    if (!active || track.readyState === "ended") throw new Error(unavailable("audioinput"));
  }
  try {
    check();
    signal?.addEventListener("abort", cancel, { once: true });
    track.addEventListener("ended", ended, { once: true });
    context = new AudioContext({ sampleRate: RATE, sinkId: { type: "none" } } as AudioContextOptions);
    if (context.sampleRate !== RATE) throw new Error("The microphone cannot supply the required sample rate.");
    await context.audioWorklet.addModule("/audio-capture.js");
    check();
    await context.resume();
    check();
    source = context.createMediaStreamSource(stream);
    processor = new AudioWorkletNode(context, "draft-microphone", {
      channelCount: 1, channelCountMode: "explicit", outputChannelCount: [1]
    });
    processor.onprocessorerror = ended;
    processor.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (!active || reachedLimit) return;
      peak = Math.max(peak, writer.append(data));
      if (onLevel && writer.count - meterStart >= RATE / 20) {
        onLevel(Math.min(1, Math.max(0, 1 + 20 * Math.log10(peak || 1e-6) / 60)));
        peak = 0; meterStart = writer.count;
      }
      if (writer.count === limitSamples) limit();
    };
    source.connect(processor);
    processor.connect(context.destination);
    ready = true;
    timeout = setTimeout(limit, limitSeconds * 1000);
    return {
      cancel,
      stop() {
        if (!active) throw new Error("The recording has stopped.");
        cleanup();
        return writer.finish();
      }
    };
  } catch (error) {
    cancel();
    if (signal?.aborted) throw aborted();
    throw new Error(audioError(error));
  }
}

type RoutedAudio = AudioContext & {
  setSinkId: (id: string) => Promise<void>;
  sinkId?: string | object;
};

async function playSound(bytes: Uint8Array | null, signal?: AbortSignal) {
  if (signal?.aborted) throw aborted();
  const id = selectedDevice("audiooutput").id;
  const context = new AudioContext() as RoutedAudio;
  let source: AudioBufferSourceNode | undefined;
  let lostOutput = false;
  const cancel = () => {
    if (source) source.stop();
    void context.close().catch(() => {});
  };
  const changed = () => {
    if (id && context.sinkId !== undefined && context.sinkId !== id) {
      lostOutput = true;
      cancel();
    }
  };
  try {
    signal?.addEventListener("abort", cancel, { once: true });
    if (id) {
      try { await context.setSinkId(id); }
      catch { throw new Error(unavailable("audiooutput")); }
      if (context.sinkId !== undefined && context.sinkId !== id)
        throw new Error(unavailable("audiooutput"));
      context.addEventListener("sinkchange", changed);
    }
    let buffer: AudioBuffer;
    if (bytes) {
      buffer = await context.decodeAudioData(new Uint8Array(bytes).buffer);
    } else {
      // A short, quiet two-note test with tapered edges to avoid clicks.
      buffer = context.createBuffer(1, Math.round(context.sampleRate * 0.7), context.sampleRate);
      const out = buffer.getChannelData(0);
      for (let i = 0; i < out.length; i++) {
        const t = i / context.sampleRate;
        const p = t % 0.35;
        out[i] = 0.11 * Math.sin(2 * Math.PI * (t < 0.35 ? 440 : 660) * p)
          * Math.max(0, Math.min(1, p * 60, (0.33 - p) * 20));
      }
    }
    if (signal?.aborted) throw aborted();
    if (lostOutput) throw new Error(unavailable("audiooutput"));
    await context.resume();
    if (signal?.aborted) throw aborted();
    if (lostOutput) throw new Error(unavailable("audiooutput"));
    source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    const player = source;
    await new Promise<void>((resolve, reject) => {
      const finish = () => { clearTimeout(timer); resolve(); };
      const timer = setTimeout(finish, (buffer.duration + 1) * 1000);
      player.onended = finish;
      signal?.addEventListener("abort", finish, { once: true });
      try { player.start(); } catch (e) { clearTimeout(timer); reject(e); }
    });
    if (lostOutput) throw new Error(unavailable("audiooutput"));
    if (signal?.aborted) throw aborted();
  } catch (error) {
    if (signal?.aborted) throw aborted();
    if (error instanceof DOMException) throw new Error(unavailable("audiooutput"));
    throw error;
  } finally {
    signal?.removeEventListener("abort", cancel);
    context.removeEventListener("sinkchange", changed);
    source?.disconnect();
    if (context.state !== "closed") await context.close().catch(() => {});
  }
}

export const playRecording = (wav: Uint8Array, signal?: AbortSignal) => playSound(wav, signal);
export const testOutput = (signal?: AbortSignal) => playSound(null, signal);
