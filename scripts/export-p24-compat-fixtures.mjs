/** Local-only cross-repo compatibility fixture generator. Never touches marketplace artifacts. */
import {mkdtemp,readFile,writeFile} from "node:fs/promises";
import path from "node:path";import os from "node:os";
import {sourceFixture,FIXTURE_PLUGIN_IDS} from "../test/build-fixture.mjs";
import {prepareMarketplace} from "./build.mjs";
const cleanup=[];const root=await sourceFixture({after:fn=>cleanup.push(fn)});
try {
 const dir=await mkdtemp(path.join(os.tmpdir(),"firefly-p24-archives-"));
 const file=path.join(root,"plugins",FIXTURE_PLUGIN_IDS[0],"firefly.plugin.json");
 const manifest=JSON.parse(await readFile(file,"utf8"));
 for(const [kind,sdk,target] of [["legacy","^1.2.0","legacy"],["modern","^1.2.0","modern"],["floor",">=2.0.0","legacy"]]){
   await writeFile(file,JSON.stringify({...manifest,sdk,recommendedSkills:["diagram"]}));
   const result=await prepareMarketplace({root,manifestTarget:target});
   await writeFile(path.join(dir,kind+".ffplugin"),result.plugins[0].zipBytes);
 }
 console.log(dir);
}finally{for(const fn of cleanup)await fn();}
