import { lstat, readFile } from "node:fs/promises";
import path from "node:path";

export const PACKAGE_BASE_FILES = ["LICENSE", "README.md", "firefly.plugin.json"];
export const MAX_PACKAGE_BYTES = 50 * 1024 * 1024;
export const lf = (text) => text.replace(/\r\n/g, "\n");

export async function regularFile(file) {
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || info.nlink > 1) {
    throw new Error(`Expected a regular file, not a link: ${file}`);
  }
  if (info.size > MAX_PACKAGE_BYTES) {
    throw new Error(`File exceeds the 50 MiB package limit: ${file}`);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(await readFile(file));
}

function validateRelativeAssetPath(name, id) {
  if (
    typeof name !== "string"
    || name.length > 240
    || !/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(name)
    || name.split("/").some(
      (part) =>
        part === "."
        || part === ".."
        || part.startsWith(".")
        || /[. ]$/.test(part)
        || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
    )
  ) {
    throw new Error(`Unsafe asset path: ${id}/${name}`);
  }
  if (/\.(node|dll)$/i.test(name)) {
    throw new Error(`Online catalog rejects native binaries: ${id}/${name}`);
  }
}

export async function readPackageAssets(dir, id, manifest) {
  const files = new Map();
  const requiredAssets = [manifest.main];
  if (manifest.ui?.settings?.entry) requiredAssets.push(manifest.ui.settings.entry);
  for (const win of manifest.ui?.windows ?? []) {
    if (win.entry) requiredAssets.push(win.entry);
  }

  const extraAssets = [];
  const descriptor = path.join(dir, "package-files.json");
  try {
    const raw = await regularFile(descriptor);
    if (Buffer.byteLength(raw) > 65_536) throw new Error(`Oversized asset list: ${id}`);
    const extra = JSON.parse(raw);
    if (!extra || Object.keys(extra).join() !== "files" || !Array.isArray(extra.files) || extra.files.length > 128) {
      throw new Error(`Invalid asset list: ${id}`);
    }
    extraAssets.push(...extra.files);
  } catch (failure) {
    if (failure?.code !== "ENOENT" || failure?.path !== descriptor) throw failure;
  }

  const seen = new Set(PACKAGE_BASE_FILES.map((name) => name.toLowerCase()));
  const allAssets = [...new Set([...requiredAssets, ...extraAssets])].sort();
  for (const name of allAssets) {
    validateRelativeAssetPath(name, id);
    if (seen.has(name.toLowerCase()) || name.toLowerCase() === "package-files.json") {
      throw new Error(`Unsafe or duplicate asset: ${id}/${name}`);
    }
    seen.add(name.toLowerCase());
    let target = dir;
    for (const part of name.split("/")) {
      target = path.join(target, part);
      const metadata = await lstat(target);
      if (metadata.isSymbolicLink()) throw new Error(`Linked asset rejected: ${id}/${name}`);
    }
    const text = lf(await regularFile(target));
    if (Buffer.byteLength(text) > 2 * 1024 * 1024 || text.includes("\0")) {
      throw new Error(`Asset must be bounded UTF-8 text: ${id}/${name}`);
    }
    files.set(name, Buffer.from(text, "utf8"));
  }

  // Also ensure duplicate case-variants were not provided in package-files.json itself.
  const extraLower = new Set();
  for (const name of extraAssets) {
    const lower = String(name).toLowerCase();
    if (extraLower.has(lower)) throw new Error(`Duplicate asset in package-files.json: ${id}/${name}`);
    extraLower.add(lower);
  }

  return files;
}
