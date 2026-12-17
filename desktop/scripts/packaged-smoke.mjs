// Launch the generated native executable itself. Do not route through Electron's
// development binary or the cloud singleton/provider test harness.
import { access, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verifyRuntime, verifyBundledEnglish } from "../src/local-whisper.mjs";
import { runDesktopSmoke } from "./desktop-smoke.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export function packagedExecutableCandidates(
  platform,
  architecture,
  releaseDirectory = path.join(root, "release"),
) {
  if (platform === "linux")
    return [
      path.join(
        releaseDirectory,
        architecture === "arm64" ? "linux-arm64-unpacked" : "linux-unpacked",
        "solo-dnd-world",
      ),
    ];
  if (platform === "win32")
    return [
      path.join(
        releaseDirectory,
        architecture === "arm64" ? "win-arm64-unpacked" : "win-unpacked",
        "Solo DnD World.exe",
      ),
    ];
  if (platform === "darwin")
    return [
      path.join(
        releaseDirectory,
        architecture === "arm64" ? "mac-arm64" : "mac",
        "Solo DnD World.app",
        "Contents",
        "MacOS",
        "Solo DnD World",
      ),
    ];
  throw new Error(
    `No packaged verification target is configured for ${platform}.`,
  );
}
export async function findPackagedExecutable({
  platform = process.platform,
  architecture = process.arch,
  releaseDirectory,
  executablePath = process.env.SDND_PACKAGED_EXECUTABLE,
} = {}) {
  if (executablePath) {
    const selected = await realpath(path.resolve(executablePath));
    await access(selected);
    if (!(await stat(selected)).isFile()) throw new Error('SDND_PACKAGED_EXECUTABLE must point to an actual executable file.');
    return selected;
  }
  const candidates = packagedExecutableCandidates(
    platform,
    architecture,
    releaseDirectory,
  );
  for (const candidate of candidates) {
    try {
      await access(candidate);
      return await realpath(candidate);
    } catch {}
  }
  throw new Error(
    `Build the native package before running packaged verification. Expected: ${candidates.join(", ")}`,
  );
}
export async function runPackagedSmoke() {
  const executablePath = await findPackagedExecutable();
  if(process.platform==="win32"&&process.arch==="x64"){
    if(!verifyRuntime(path.join(path.dirname(executablePath),"resources","whisper")))
      throw Error("The installed speech engine failed integrity verification.");
    console.log("Installed Whisper executable and CPU libraries verified.");
    if(!await verifyBundledEnglish(path.join(path.dirname(executablePath),"resources","speech-models")))
      throw Error("The installed English speech model failed integrity verification.");
    console.log("Installed Whisper English model verified.");
  }
  return runDesktopSmoke({
    packaged: true,
    executablePath,
    outputPrefix: "packaged",
  });
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await runPackagedSmoke();
