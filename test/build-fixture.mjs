import { realpathSync } from "node:fs";
import { cp, mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { REPO_ROOT } from "../scripts/build.mjs";

import { newPlugin } from "../scripts/new-plugin.mjs";

export const FIXTURE_PLUGIN_IDS = ["dev.example.fixture-a", "dev.example.fixture-b"];

export const json = async file => JSON.parse(await readFile(file, "utf8"));

export async function sourceFixture(t, { empty = false } = {}) {
  const root = await mkdtemp(path.join(REPO_ROOT, ".test-tmp-"));
  const owned = realpathSync(root);
  const parent = realpathSync(REPO_ROOT);
  t.after(async () => {
    if (path.dirname(owned) !== parent || realpathSync(root) !== owned) throw new Error("Unsafe test cleanup path");
    await rm(root, { recursive: true, force: true });
  });
  for (const name of ["scripts", "schema", "LICENSE"]) {
    await cp(path.join(REPO_ROOT, name), path.join(root, name), { recursive: true });
  }
  if (!empty) {
    for (const id of FIXTURE_PLUGIN_IDS) await newPlugin(id, { root });
  }
  return root;
}
