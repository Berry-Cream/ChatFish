import assert from "node:assert/strict";
import test from "node:test";
import {apply} from "./index.js";

const defs=[];
apply({tools:{register:def=>defs.push(def)}});
const def=defs[0], example={"durationMs":5000,"count":3};
async function call(args) { return JSON.parse(await def.execute(args)); }
test("只注册一个工具且示例可复现",async()=>{
  assert.equal(defs.length,1);
  assert.equal(def.name,"video_frame_times");
  assert.deepEqual(await call(example),{"timesMs":[0,2375,4750]});
  const text=await def.execute(example);
  assert.deepEqual(def.output.render(example,text),[{type:"text",text}]);
});
test("拒绝缺少或多余的参数",async()=>{
  for(const bad of [null,{},[],{...example,extra:true}])await assert.rejects(call(bad));
});
test("所有点严格递增，且不超尾帧",async()=>{
  for (const durationMs of [1,3,10,501,1500,86400000]) {
    const {timesMs}=await call({durationMs,count:Math.min(5,Math.max(1,Math.floor(durationMs/2)))});
    assert.ok(timesMs.every((v,i)=>Number.isInteger(v)&&v>=0&&v<durationMs&&(!i||v>timesMs[i-1])));
  }
});
test("自定义余量和无效时间",async()=>{
  assert.deepEqual((await call({durationMs:500,count:2,marginMs:50})).timesMs,[0,450]);
  for(const args of [{durationMs:2,count:5},{durationMs:20,count:0},{durationMs:2,count:1,marginMs:0},{durationMs:500,count:2.5}])await assert.rejects(call(args));
});
