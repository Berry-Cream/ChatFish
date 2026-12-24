import assert from "node:assert/strict";
import test from "node:test";
import {apply} from "./index.js";

const defs=[];
apply({tools:{register:def=>defs.push(def)}});
const def=defs[0], example={"before":"春风过桥","after":"春风吹过桥"};
async function call(args) { return JSON.parse(await def.execute(args)); }
test("Registers one tool and reproduces the example",async()=>{
  assert.equal(defs.length,1);
  assert.equal(def.name,"text_change_span");
  assert.deepEqual(await call(example),{"start":2,"beforeEnd":2,"afterEnd":3,"removed":"","added":"吹"});
  const text=await def.execute(example);
  assert.deepEqual(def.output.render(example,text),[{type:"text",text}]);
});
test("Rejects missing and extra arguments",async()=>{
  for(const bad of [null,{},[],{...example,extra:true}])await assert.rejects(call(bad));
});
test("Handles deletions, identical strings and Unicode", async () => {
  assert.deepEqual(await call({before:"🍃春夏",after:"🍃夏"}),{start:1,beforeEnd:2,afterEnd:1,removed:"春",added:""});
  assert.equal((await call({before:"ABC",after:"ABC"})).start,3);
  assert.equal((await call({before:"",after:"a"})).added,"a");
});
test("Includes disjoint edits in one span", async () => {
  assert.equal((await call({before:"a1b2c",after:"a3b4c"})).added,"3b4");
  await assert.rejects(call({before:"a".repeat(20001),after:""}));
});
