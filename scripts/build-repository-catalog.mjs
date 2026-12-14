import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { lstatIfPresent, prepareMarketplace, REPO_ROOT } from "./build.mjs";

const root = path.join(REPO_ROOT, "marketplace");
const packages = path.join(root, "packages");
const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--check")) {
  throw new Error("Usage: node scripts/build-repository-catalog.mjs [--check]");
}
const check = args.length === 1;
const built = await prepareMarketplace();
const names = new Set(built.plugins.map(plugin => plugin.zipName));

if (!check) await mkdir(root, { recursive: true });
const marketInfo = await lstatIfPresent(root);
if (marketInfo && (!marketInfo.isDirectory() || marketInfo.isSymbolicLink())) throw new Error("marketplace must be a real directory");
if (!check && names.size) await mkdir(packages, { recursive: true });
const packageInfo = await lstatIfPresent(packages);
if (packageInfo && (!packageInfo.isDirectory() || packageInfo.isSymbolicLink())) throw new Error("marketplace/packages must be a real directory");
const existing = packageInfo ? await readdir(packages, { withFileTypes: true }) : [];
for (const item of existing) {
  if (!item.isFile() || !item.name.endsWith(".ffplugin")) throw new Error(`Unexpected package asset: ${item.name}`);
}
if (check && [...names].some(name => !existing.some(item => item.name === name))) {
  throw new Error("A catalog package is missing");
}
for (const plugin of built.plugins) {
  const target = path.join(packages, plugin.zipName);
  if (existing.some(item => item.name === plugin.zipName)) {
    if (!(await readFile(target)).equals(plugin.zipBytes)) {
      throw new Error(`${plugin.zipName} already exists with different bytes; bump the plugin version`);
    }
  } else {
    await writeFile(target, plugin.zipBytes, { flag: "wx" });
  }
}

const registry = built.registry;
const registryPath = path.join(root, "registry.json");
const bytes = built.registryBytes;
if (check) {
  if (!(await readFile(registryPath)).equals(bytes)) throw new Error("Repository registry differs from the built catalog");
} else {
  await writeFile(registryPath, bytes);
}
console.log(`[marketplace] ${check ? "Checked" : "Built"} ${registry.plugins.length} repository packages`);
