import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { buildMarketplace, prepareMarketplace, REPO_ROOT } from "../scripts/build.mjs";
import { checkPluginsGuardrail, scanSourceForGuardrailViolations } from "../scripts/static-guardrail.mjs";
import { FIXTURE_PLUGIN_IDS, sourceFixture } from "./build-fixture.mjs";

const FORBIDDEN_SNIPPETS = [
  { label: 'import "node:fs"', code: 'import "node:fs";\nexport default {};\n' },
  { label: 'require("child_process")', code: 'const cp = require("child_process");\nmodule.exports = cp;\n' },
  { label: 'import("net")', code: 'export async function run() { return import("net"); }\n' },
  { label: "process.dlopen", code: 'process.dlopen({}, "bad.node");\n' },
  { label: "createRequire", code: 'import { createRequire } from "node:module";\nconst req = createRequire(import.meta.url);\n' },
];

const ALLOWED_SNIPPET = `
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const p = require("path");
const u = require("node:url");
const c = require("crypto");
export function ok() {
  return [path.basename("a/b"), typeof fileURLToPath, typeof createHash, p, u, c];
}
`;

test("static-guardrail --check passes on empty plugins/ and prints Checked 0 plugins", async t => {
  const root = await sourceFixture(t, { empty: true });
  const cli = spawnSync(process.execPath, [path.join(root, "scripts/static-guardrail.mjs"), "--check"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /\[guardrail\] Checked 0 plugins/);

  const res = await checkPluginsGuardrail({ root });
  assert.equal(res.checkedCount, 0);
});

test("static-guardrail allows path, url, and crypto built-ins", async t => {
  assert.deepEqual(scanSourceForGuardrailViolations(ALLOWED_SNIPPET, "index.mjs"), []);

  const root = await sourceFixture(t);
  const entry = path.join(root, "plugins", FIXTURE_PLUGIN_IDS[0], "index.cjs");
  await writeFile(entry, ALLOWED_SNIPPET);

  const cli = spawnSync(process.execPath, [path.join(root, "scripts/static-guardrail.mjs"), "--check"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /\[guardrail\] Checked 2 plugins/);

  const marketplace = await prepareMarketplace({ root });
  assert.equal(marketplace.plugins.length, FIXTURE_PLUGIN_IDS.length);
});

for (const { label, code } of FORBIDDEN_SNIPPETS) {
  test(`static-guardrail CLI and prepareMarketplace block ${label}`, async t => {
    const root = await sourceFixture(t);
    const entry = path.join(root, "plugins", FIXTURE_PLUGIN_IDS[0], "index.cjs");
    await writeFile(entry, code);

    const cli = spawnSync(process.execPath, [path.join(root, "scripts/static-guardrail.mjs"), "--check"], {
      cwd: root,
      encoding: "utf8",
    });
    assert.notEqual(cli.status, 0, `CLI should reject ${label}`);
    assert.match(cli.stderr, /Static guardrail check failed/);

    await assert.rejects(
      prepareMarketplace({ root }),
      /Static guardrail failed/,
      `prepareMarketplace should reject ${label}`,
    );
  });
}

test("npm run check executes static-guardrail and blocks forbidden imports", async t => {
  const root = await sourceFixture(t);
  await cp(path.join(REPO_ROOT, "package.json"), path.join(root, "package.json"));
  await buildMarketplace({ root });

  const entry = path.join(root, "plugins", FIXTURE_PLUGIN_IDS[0], "index.cjs");
  await writeFile(entry, 'import "node:fs";\n');

  const npmRun = spawnSync("npm", ["run", "check"], {
    cwd: root,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  assert.notEqual(npmRun.status, 0, "npm run check should fail when guardrail detects forbidden import");
  assert.match(npmRun.stderr, /Static guardrail check failed/);
});

test("standalone guardrail scans a development script only when packaged", async t => {
  const root = await sourceFixture(t);
  const dir = path.join(root, "plugins", FIXTURE_PLUGIN_IDS[0]);
  await writeFile(path.join(dir, "plugin.test.mjs"), 'import "node:fs/promises";\n');
  await prepareMarketplace({ root });
  await checkPluginsGuardrail({ root });

  await writeFile(path.join(dir, "package-files.json"), JSON.stringify({ files: ["plugin.test.mjs"] }));
  await assert.rejects(checkPluginsGuardrail({ root }), /plugin\.test\.mjs/);
  await assert.rejects(prepareMarketplace({ root }), /plugin\.test\.mjs/);
});

test("CLI and build accept regex statements after control headers", async t => {
  const root = await sourceFixture(t);
  const entry = path.join(root, "plugins", FIXTURE_PLUGIN_IDS[0], "index.cjs");
  await writeFile(entry, [
    '"#"',
    "if (text) /process.binding/.test(text);",
    "if (ok(nested(text))) /* comment */ /process.binding/.test(text);",
    "while (next()) /process.binding/.test(text);",
    "for (const text of lines) /process.binding/.test(text);",
    "async function scan() { for await (const text of lines) /process.binding/.test(text); }",
    "with (scope) /process.binding/.test(text);",
  ].join("\n"));

  const cli = spawnSync(process.execPath, [path.join(root, "scripts/static-guardrail.mjs"), "--check"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(cli.status, 0, cli.stderr);
  await prepareMarketplace({ root });
});

test("division after grouping or a call still scans the right operand", () => {
  for (const lhs of ["(n)", "size()", "obj.if(n)", "obj?.while(n)", "obj.for(n)"]) {
    const errors = scanSourceForGuardrailViolations(`${lhs} / process.binding.length;`, "index.mjs");
    assert.deepEqual(errors.map(error => error.code), ["guardrail_forbidden_api"], lhs);
  }
});

test("CLI and build accept a read of a known local data object's process field", async t => {
  const root = await sourceFixture(t);
  const entry = path.join(root, "plugins", FIXTURE_PLUGIN_IDS[0], "index.cjs");
  await writeFile(entry, [
    "const data = { process: { binding: 42 } };",
    "const settings = { 'process': { 'binding': 'ready' } };",
    "module.exports = [data.process.binding, settings?.process['binding']];",
  ].join("\n"));

  const cli = spawnSync(process.execPath, [path.join(root, "scripts/static-guardrail.mjs"), "--check"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(cli.status, 0, cli.stderr);
  await prepareMarketplace({ root });
});

test("process guardrail keeps checking global access and receivers of unknown origin", () => {
  for (const code of [
    "process.binding;",
    "globalThis.process.binding;",
    "global?.process['binding'];",
    "getViewModel().process.binding;",
    "const data = { process: { binding: 42 } }; function show(data) { return data.process.binding; }",
    "const data = { process: { binding: 42 } }; updateViewModel(data); data.process.binding;",
  ]) {
    const errors = scanSourceForGuardrailViolations(code, "index.mjs");
    assert.deepEqual(errors.map(error => error.code), ["guardrail_forbidden_api"], code);
  }
});
