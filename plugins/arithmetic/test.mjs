import assert from "node:assert/strict";
import test from "node:test";
import {apply} from "./index.js";

const defs=[];
apply({tools:{register:def=>defs.push(def)}});
const def=defs[0], example={"expression":"(12 + 3) * 2.5"};
async function call(args) { return JSON.parse(await def.execute(args)); }
test("只注册一个工具且示例可复现",async()=>{
  assert.equal(defs.length,1);
  assert.equal(def.name,"bounded_arithmetic");
  assert.deepEqual(await call(example),{"value":37.5});
  const text=await def.execute(example);
  assert.deepEqual(def.output.render(example,text),[{type:"text",text}]);
});
test("拒绝缺少或多余的参数",async()=>{
  for(const bad of [null,{},[],{...example,extra:true}])await assert.rejects(call(bad));
});
test("优先级、负号和左结合",async()=>{
  for (const [expression,value] of [["2+3*4",14],["9/3/3",1],["-(2+.5)*2",-5],["1--2",3]])assert.equal((await call({expression})).value,value);
});
test("拒绝零除、空算式、过深嵌套、未知字符和越界",async()=>{
  for (const expression of ["1/0"," ","(2","3 4","2**3","cos(1)","-".repeat(26)+"1","1".repeat(30)])await assert.rejects(call({expression}));
});
