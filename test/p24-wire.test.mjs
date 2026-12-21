import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import {readFile,writeFile} from "node:fs/promises";
import JSZip from "jszip";
import {prepareMarketplace} from "../scripts/build.mjs";
import {sourceFixture,FIXTURE_PLUGIN_IDS} from "./build-fixture.mjs";
test("optional hints never become mandatory legacy fields or weaken sdk",async t=>{
 const root=await sourceFixture(t); const id=FIXTURE_PLUGIN_IDS[0], file=path.join(root,"plugins",id,"firefly.plugin.json");
 const old=JSON.parse(await readFile(file,"utf8")), source={...old,sdk:">=2.0.0",recommendedSkills:["diagram"]};
 await writeFile(file,JSON.stringify(source));
 const wire=async opts=>{const result=await prepareMarketplace({root,...opts}); const zip=await JSZip.loadAsync(result.plugins[0].zipBytes);return JSON.parse(await zip.file("firefly.plugin.json").async("string"));};
 assert.deepEqual(await wire({}),{...old,sdk:">=2.0.0"});
 assert.deepEqual(await wire({manifestTarget:"modern"}),source);
 for(const bad of [["bad name"],["diagram","diagram"],Array.from({length:33},(_,i)=>"s"+i)]){ await writeFile(file,JSON.stringify({...source,recommendedSkills:bad})); await assert.rejects(wire({}),/Invalid/); }
});