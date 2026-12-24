import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root),'utf8');
const catalog = JSON.parse(read('catalog.json'));
const copy = JSON.parse(read('demo/languages.json'));
const jpeg = readFileSync(new URL('assets/hood.jpg',root));
assert.equal(createHash('sha256').update(jpeg).digest('hex'),'3ff38c36a91916a67425de422010f373a70577822a9374cbf758503cb7a09426');
assert.deepEqual(Object.keys(copy),catalog.languages);
const cards = {}, source = [];
for(const lang of catalog.languages){
 const l = copy[lang];
 assert.equal(l.lang,lang);
 assert.deepEqual(Object.keys(l),Object.keys(copy.en));
 for(const [key,val] of Object.entries(l)){
  assert.equal(Array.isArray(val),Array.isArray(copy.en[key]));
  if(Array.isArray(val))assert.equal(val.length,copy.en[key].length);
  for(const text of [val].flat())assert(typeof text==='string' && text.trim().length>0);
 }
 const home = read('README'+(lang==='en'?'':'.'+lang)+'.md');
 assert(home.includes(l.quote) && home.includes(l.scope));
 cards[lang]=catalog.plugins.map(p=>{
  const m=lang==='en'?p:p.locales[lang];
  return [p.id+(p.permissions.files?' · SQLite':''),m.title,m.purpose];
 });
}
for(const id of ['thread-focus','interest-filter','plan-review','expression-check']){
 const p=catalog.plugins.find(p=>p.id===id);
 const js=read(p.path+'/index.js');
 assert.equal(createHash('sha256').update(js).digest('hex'),p.sha256['index.js']);
 assert(!/<\/script/i.test(js) && !Object.values(p.permissions).some(x=>x===true));
 source.push('(()=>{\n'+js.replace(/^export /gm,'')+'\napply(ctx);})();');
}
const json = v=>JSON.stringify(v).replaceAll('<','\\u003c');
const substitutions = {
 COPY:json(copy),CARDS:json(cards),SOURCE:source.join('\n'),VERSION:catalog.previewVersion,
 JPEG:jpeg.toString('base64'),PLAN:json(catalog.plugins.find(p=>p.id==='plan-review').example.input),
 LICENSE:read('LICENSE').trim().replaceAll('&','&amp;').replaceAll('<','&lt;')
};
const html=read('demo/template.html').replace(/@@([A-Z]+)@@/g,(_,key)=>{assert(Object.hasOwn(substitutions,key));return substitutions[key]});
if(process.argv.includes('--check'))assert(read('demo.html')===html,'Rebuild with node scripts/build-demo.mjs');
else writeFileSync(new URL('demo.html',root),html);
console.log('Offline demo · 3 languages · 4 tools · 12 cards');
