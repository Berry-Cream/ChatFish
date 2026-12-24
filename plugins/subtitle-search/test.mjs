import assert from "node:assert/strict";
import test from "node:test";
import {apply} from "./index.js";

const defs=[];
apply({tools:{register:def=>defs.push(def)}});
const def=defs[0], example={"query":"月亮","cues":[{"startMs":900,"text":"抬头看月亮"}]};
async function call(args) { return JSON.parse(await def.execute(args)); }
test("Registers one tool and reproduces the example",async()=>{
  assert.equal(defs.length,1);
  assert.equal(def.name,"subtitle_find");
  assert.deepEqual(await call(example),{"matches":[{"startMs":900,"text":"抬头看月亮"}],"truncated":false});
  const text=await def.execute(example);
  assert.deepEqual(def.output.render(example,text),[{type:"text",text}]);
});
test("Rejects missing and extra arguments",async()=>{
  for(const bad of [null,{},[],{...example,extra:true}])await assert.rejects(call(bad));
});
test("Matches literal text and limits the result count",async()=>{
  const cues=Array.from({length:11},(_,i)=>({startMs:i,text:"a.Be"}));
  assert.equal((await call({query:".b",cues})).truncated,true);
  assert.equal((await call({query:"A",cues})).matches.length,10);
  assert.equal((await call({query:"a.*",cues})).matches.length,0);
});
test("Rejects invalid timestamps, blank queries and long cues",async()=>{
  for (const cue of [null,{startMs:-1,text:"a"},{startMs:0,text:"b".repeat(501)}])
    await assert.rejects(call({query:"a",cues:[cue]}));
  await assert.rejects(call({query:"  ",cues:[]}));
});
