import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, realpath } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  packagedExecutableCandidates,
  findPackagedExecutable,
} from "../scripts/packaged-smoke.mjs";
import { runDesktopSmoke } from "../scripts/desktop-smoke.mjs";

test("packaged smoke selects native app executables rather than installers or development Electron", () => {
  const release = path.join(os.tmpdir(), "example-sdnd-release");
  assert.deepEqual(packagedExecutableCandidates("linux", "x64", release), [
    path.join(release, "linux-unpacked", "solo-dnd-world"),
  ]);
  assert.deepEqual(packagedExecutableCandidates("win32", "x64", release), [
    path.join(release, "win-unpacked", "Solo DnD World.exe"),
  ]);
  assert.deepEqual(packagedExecutableCandidates("darwin", "arm64", release), [
    path.join(
      release,
      "mac-arm64",
      "Solo DnD World.app",
      "Contents",
      "MacOS",
      "Solo DnD World",
    ),
  ]);
  assert.deepEqual(packagedExecutableCandidates("darwin", "x64", release), [
    path.join(
      release,
      "mac",
      "Solo DnD World.app",
      "Contents",
      "MacOS",
      "Solo DnD World",
    ),
  ]);
  assert.throws(
    () => packagedExecutableCandidates("unsupported", "x64", release),
    /No packaged verification target/,
  );
});
test("package discovery fails explicitly before a build, then resolves the actual artifact", async () => {
  const directory = await mkdtemp(
    path.join(os.tmpdir(), "sdnd-package-discovery-"),
  );
  try {
    await assert.rejects(
      () =>
        findPackagedExecutable({
          platform: "linux",
          architecture: "x64",
          releaseDirectory: directory,
        }),
      /Build the native package/,
    );
    const file = path.join(directory, "linux-unpacked", "solo-dnd-world");
    await mkdir(path.dirname(file));
    await writeFile(file, "fixture path only; never executed");
    assert.equal(
      await findPackagedExecutable({
        platform: "linux",
        architecture: "x64",
        releaseDirectory: directory,
      }),
      await realpath(file),
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
test("packaged verification refuses the cloud singleton override instead of silently bypassing it", async () => {
  const before = process.env.SDND_CLOUD_TCP_ONLY;
  try {
    process.env.SDND_CLOUD_TCP_ONLY = "1";
    await assert.rejects(
      () =>
        runDesktopSmoke({
          packaged: true,
          executablePath: "/unused-fixture-path",
        }),
      /override is not permitted/,
    );
  } finally {
    if (before === undefined) delete process.env.SDND_CLOUD_TCP_ONLY;
    else process.env.SDND_CLOUD_TCP_ONLY = before;
  }
});
