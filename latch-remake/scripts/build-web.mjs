import { spawnSync } from "node:child_process";
import { createReadStream, createWriteStream } from "node:fs";
import { cp, mkdir, readdir, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";

const project = fileURLToPath(new URL("../", import.meta.url));
const godot = process.argv[2] ?? "godot";
const destination = path.join(project, "dist");
const wasm = path.join(destination, "index.wasm");
const pagesLimit = 25 * 1024 * 1024;

function runGodot(...args) {
  const result = spawnSync(godot, ["--headless", "--path", project, ...args], {
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Godot exited with status ${result.status}`);
}

await mkdir(destination, { recursive: true });
await writeFile(path.join(destination, ".gdignore"), "");
runGodot("--editor", "--import");
runGodot("--export-release", "Web", path.join(destination, "index.html"));

// Keep the normal URL and let the browser decode the precompressed response.
const compressed = wasm + ".tmp";
await pipeline(createReadStream(wasm), createGzip({ level: 9 }), createWriteStream(compressed));
await rename(compressed, wasm);
await writeFile(path.join(destination, "_headers"), [
  "/index.wasm",
  "  Content-Type: application/wasm",
  "  Content-Encoding: gzip",
  "  Cache-Control: no-transform",
  "",
].join("\n"));
await cp(path.join(project, "licenses"), path.join(destination, "licenses"), { recursive: true });

for (const name of await readdir(destination, { recursive: true })) {
  const file = await stat(path.join(destination, name));
  if (file.isFile() && file.size > pagesLimit) {
    throw new Error(`${name} exceeds the 25 MiB Pages asset limit (${file.size} bytes)`);
  }
}

console.log(`Web export: ${destination}`);
