import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, consult } from './index.js';
const args = { question: 'Does the route have steps?', context: ['A lift is listed.'] };
const ok = { ok: true, speak: true, reply: 'The entrance still needs checking.', notes: ['discard'] };
const yes = () => true;
test('the DSH tool only prepares a question', async () => {
  let tool;
  apply({ tools: { register(t) { tool = t; } } });
  assert.equal(tool.name, 'second_role_request');
  assert.deepEqual(JSON.parse(await tool.execute(args)), { ...args, role:'reviewer', reason:'invite' });
  for (const bad of [null, [], { ...args, send:true }, { ...args, question:' ' },
      { ...args, context:Array(5).fill('x') }, { ...args, context:['x'.repeat(501)] }]) {
    await assert.rejects(tool.execute(bad));
  }
});
test('deny before dispatch or after access changes', async () => {
  let count = 0;
  const ask = () => { count++; return ok; };
  assert.deepEqual(await consult(args, { authorize:()=>false, ask }), {state:'blocked'});
  assert.equal(count,0);
  assert.deepEqual(await consult(args, { authorize:phase=>phase==='submit', ask }), {state:'blocked'});
  assert.equal(count,1);
});
test('a draft omits provider notes and silence is valid', async () => {
  assert.deepEqual(await consult(args, { authorize:yes, ask:()=>ok }), {state:'draft',reply:ok.reply});
  assert.deepEqual(await consult(args, { authorize:yes, ask:()=>({...ok,speak:false}) }), {state:'declined'});
});
test('transport faults, unexpected commands and malformed answers fail closed', async () => {
  for (const ask of [()=>{throw Error('upstream detail')}, ()=>({...ok,send:true}), ()=>({...ok,reply:' '}),
    ()=>({...ok,ok:false}), ()=>({...ok,speak:1})]) {
    assert.deepEqual(await consult(args, { authorize:yes, ask }), {state:'unavailable'});
  }
});
