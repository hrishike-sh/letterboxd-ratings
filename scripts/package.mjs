import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { unzipSync, zipSync } from "fflate";
import { origin } from "./store.mjs";

execFileSync(process.execPath, ["build.mjs", "--store"], { stdio: "inherit" });
const { version } = JSON.parse(await readFile("package.json", "utf8"));
const base = "release/build/";
const manifest = JSON.parse(await readFile(base + "manifest.json", "utf8"));
assert.equal(manifest.version, version);
assert.match(version, /^\d+\.\d+\.\d+$/);
if (process.env.GITHUB_REF_TYPE === "tag") assert.equal(process.env.GITHUB_REF_NAME, "v" + version);
assert.deepEqual(manifest.host_permissions, ["https://letterboxd.com/*", "https://www.netflix.com/*", origin + "/*"]);
const files = {};
for (const name of ["manifest.json", "background.js", "netflix.js", "letterboxd.js", "content.css",
  "popup.html", "popup.js", "icons/16.png", "icons/32.png", "icons/48.png", "icons/128.png"]) {
  const data = await readFile(base + name);
  assert.ok(data.length, name);
  if (!name.endsWith(".png")) assert.doesNotMatch(data.toString(), /localhost|127\.0\.0\.1|mongodb(?:\+srv)?:\/\//i);
  // A Windows checkout can use CRLF for copied CSS and HTML.
  files[name] = name.endsWith(".png") ? data : Buffer.from(data.toString().replaceAll("\r\n", "\n"));
}
assert.ok(files["background.js"].includes(origin));
for (const [size, path] of Object.entries(manifest.icons)) {
  assert.equal(files[path].readUInt32BE(16), Number(size));
  assert.equal(files[path].readUInt32BE(20), Number(size));
}
const zip = zipSync(files, { mtime: new Date(2020, 0, 1) });
const unpacked = unzipSync(zip);
for (const [name, data] of Object.entries(files)) assert.ok(data.equals(unpacked[name]), name);
const name = "letterboxd-ratings-" + version + ".zip";
await writeFile("release/" + name, zip);
const checksum = createHash("sha256").update(zip).digest("hex") + "  " + name;
await writeFile("release/" + name + ".sha256", checksum + "\n");
console.log(checksum);
console.log("Candidate only. Run npm run check:release before submission.");
