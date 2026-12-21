import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import test from "node:test";
const json=async url=>JSON.parse(await readFile(new URL(url,import.meta.url),"utf8"));
test("offline inventory distinguishes interchangeable read queues from independent mutation authorities",async()=>{
  const {cases}=await json("./aci-history.fixture.json");
  const names=new Set();
  for (const source of cases){
    for(const tool of source.tools){
      const name=source.plugin+"_"+tool.name;
      assert.equal(names.has(name),false);names.add(name);
      if(Object.hasOwn(source.legacyReadAliases,tool.name))assert.equal(tool.effect,"read");
    }
  }
  assert.equal(names.size,11);
  assert.deepEqual(Object.values(cases[0].legacyReadAliases).sort(),["all","due","new"]);
  assert.deepEqual(cases[1].semanticFields,{id:"elementId",ids:"elementIds"});
  for(const inventory of ["../registry.json","../marketplace/registry.json"]){
    const {plugins}=await json(inventory);
    assert.ok(!plugins.some(entry=>cases.some(sample=>sample.plugin===entry.id)));
  }
});
