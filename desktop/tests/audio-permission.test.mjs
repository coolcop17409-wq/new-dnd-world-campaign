import assert from "node:assert/strict";
import test from "node:test";
import { audioPermissions } from "../src/audio-permission.mjs";

const origin = "sdnd://app/";
const main = { isMainFrame: true, requestingUrl: origin + "index.html" };
const audio = { ...main, securityOrigin: origin, mediaType: "audio" };
const speakers = { ...main, embeddingOrigin: origin };
const microphone = { ...main, securityOrigin: origin, mediaTypes: ["audio"] };

function fixture() {
  let time = 1;
  const wc = { getURL: () => main.requestingUrl };
  const win = { webContents: wc, isDestroyed: () => false, isMinimized: () => false, isVisible: () => true };
  const grants = audioPermissions(() => win, () => time);
  function request(details = microphone, permission = "media", source = wc) {
    let result;
    grants.request(source, permission, allowed => { result = allowed; }, details);
    return result;
  }
  return { wc, win, grants, request, advance: () => { time += 8001; } };
}

test("device labels survive a successful microphone grant, but each new stream requires a new click", () => {
  const { wc, win, grants, request, advance } = fixture();
  assert.equal(grants.check(wc, "media", origin, audio), false);
  assert.equal(request(), false);
  grants.open();
  assert.equal(request(), true);
  assert.equal(request(), false);
  grants.clear();
  advance();
  assert.equal(grants.check(wc, "media", origin, audio), true);
  assert.equal(grants.check(wc, "media", origin, { ...audio, mediaType: "video" }), false);
  assert.equal(request(), false);
  win.webContents = { ...wc };
  assert.equal(grants.check(win.webContents, "media", origin, audio), false);
  assert.equal(grants.check(wc, "media", origin, audio), false);
});

test("grants expire, can be cancelled and cannot enable cameras, subframes or foreign windows", () => {
  const { wc, win, grants, request, advance } = fixture();
  grants.open();
  advance();
  assert.equal(request(), false);
  grants.open();
  grants.clear();
  assert.equal(request(), false);
  grants.open();
  for (const change of [
    { mediaTypes: ["audio", "video"] }, { mediaTypes: ["video"] }, { mediaTypes: [] },
    { isMainFrame: false }, { requestingUrl: "https://example.org" },
    { securityOrigin: "https://example.org/" }, { embeddingOrigin: "sdnd://other/" }
  ]) assert.equal(request({ ...microphone, ...change }), false);
  assert.equal(request(microphone, "media", { ...wc }), false);
  assert.equal(request(microphone, "notifications"), false);
  win.isVisible = () => false;
  assert.equal(request(), false);
  win.isVisible = () => true;
  assert.equal(request(), true);
});

test("speaker selection accepts Electron's top-level embedding origin and never enables capture", () => {
  const { wc, grants, request } = fixture();
  assert.equal(grants.check(wc, "speaker-selection", origin, speakers), true);
  assert.equal(request(speakers, "speaker-selection"), true);
  assert.equal(grants.check(wc, "speaker-selection", origin, { ...speakers, embeddingOrigin: "sdnd://other/" }), false);
  assert.equal(grants.check(wc, "speaker-selection", "https://example.org", speakers), false);
  assert.equal(request(), false);
});
