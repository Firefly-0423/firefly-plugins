import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { access, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { json, sourceFixture } from "./build-fixture.mjs";

const origin = "https://raw.githubusercontent.com/Firefly-0423/firefly-plugins/main/marketplace/";
const script = path.join("scripts", "build-repository-catalog.mjs");
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const packageName = entry => `${entry.id}-${entry.version}.ffplugin`;

function run(root, ...args) {
  return execFileSync(process.execPath, [script, ...args], { cwd: root, encoding: "utf8" });
}

function expectRejected(root, args, message) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: "utf8" });
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stderr || result.stdout);
  assert.match(result.stderr, message);
}

async function built(t) {
  const root = await sourceFixture(t);
  run(root);
  const market = path.join(root, "marketplace");
  const registryPath = path.join(market, "registry.json");
  const registry = await json(registryPath);
  const packages = path.join(market, "packages");
  const firstPackage = path.join(packages, packageName(registry.plugins[0]));
  return { root, registryPath, registry, packages, firstPackage };
}

test("repository catalog URLs resolve to the emitted packages with matching SHA-256", async t => {
  const { root, registry, packages } = await built(t);
  assert.equal(registry.apiVersion, 2);
  assert.ok(registry.plugins.length > 0);
  const entries = registry.plugins.map(packageName);
  assert.deepEqual((await readdir(packages)).sort(), entries.sort());
  for (const entry of registry.plugins) {
    const expected = new URL(`packages/${packageName(entry)}`, origin).href;
    assert.equal(entry.package, expected);
    assert.equal(entry.sha256, sha256(await readFile(path.join(packages, packageName(entry)))));
  }
  run(root, "--check");
});

test("repository build preserves an older package without indexing it as current", async t => {
  const { root, registryPath, packages } = await built(t);
  const legacy = "dev.example.fixture-a-0.0.1.ffplugin";
  const cachePath = path.join(packages, legacy);
  const bytes = Buffer.from("previously published fixture");
  await writeFile(cachePath, bytes);
  const registryBefore = await readFile(registryPath);
  run(root);
  run(root, "--check");
  assert.deepEqual(await readFile(cachePath), bytes);
  assert.deepEqual(await readFile(registryPath), registryBefore);
});

test("check fails when an indexed package is missing and does not recreate it", async t => {
  const { root, firstPackage } = await built(t);
  await unlink(firstPackage);
  expectRejected(root, ["--check"], /catalog package is missing/i);
  await assert.rejects(readFile(firstPackage), { code: "ENOENT" });
});

test("repository build does not overwrite an existing version when its package bytes differ", async t => {
  const { root, registryPath, firstPackage } = await built(t);
  const registryBefore = await readFile(registryPath);
  const bytes = Buffer.from("different fixture bytes");
  await writeFile(firstPackage, bytes);
  expectRejected(root, [], /bump the plugin version/i);
  assert.deepEqual(await readFile(firstPackage), bytes);
  assert.deepEqual(await readFile(registryPath), registryBefore);
});

test("check rejects a stale repository registry without rewriting it", async t => {
  const { root, registryPath, registry } = await built(t);
  registry.plugins[0].sha256 = "0".repeat(64);
  const stale = JSON.stringify(registry, null, 2) + "\n";
  await writeFile(registryPath, stale);
  expectRejected(root, ["--check"], /repository registry differs/i);
  assert.equal(await readFile(registryPath, "utf8"), stale);
});

test("blank checkout validates an empty market without creating package directories, then accepts the first plugin", async t => {
  const root = await sourceFixture(t, { empty: true });
  const registryPath = path.join(root, "marketplace", "registry.json");
  const packages = path.join(root, "marketplace", "packages");
  run(root);
  assert.deepEqual(await json(registryPath), { apiVersion: 2, plugins: [] });
  await assert.rejects(access(packages), { code: "ENOENT" });
  run(root, "--check");
  await assert.rejects(access(path.join(root, "plugins")), { code: "ENOENT" });
  await assert.rejects(access(packages), { code: "ENOENT" });
  execFileSync(process.execPath, [path.join("scripts", "new-plugin.mjs"), "dev.example.first"], { cwd: root });
  run(root);
  const [first, ...rest] = (await json(registryPath)).plugins;
  assert.equal(first.id, "dev.example.first");
  assert.equal(rest.length, 0);
  assert.equal(first.sha256, sha256(await readFile(path.join(packages, packageName(first)))));
  run(root, "--check");
});

test("committed marketplace/registry.json is empty and passes repository catalog check", async () => {
  const repoRoot = path.resolve(import.meta.dirname, "..");
  const committed = await json(path.join(repoRoot, "marketplace", "registry.json"));
  assert.deepEqual(committed, { apiVersion: 2, plugins: [] });
  run(repoRoot, "--check");
});
