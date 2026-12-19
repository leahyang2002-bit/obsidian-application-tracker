const assert=require('node:assert/strict'), fs=require('fs'),Module=require('module')
const original=Module._load
Module._load=function(id,...args){if(id==='obsidian')return {Plugin:class{},FileView:class{},Notice:class{}};return original.call(this,id,...args)}
const {Tracker,parse,query,week,valid,states}=require('./main.js').helpers
Module._load=original
const raw=fs.readFileSync('example.jobs','utf8')
const {rows}=parse(raw)
const get=(v,q='',f='')=>query(rows,v,q,f,'company',1)
assert.equal(rows.length,3)
assert.equal(get('AIE').length,1);assert.equal(get('MLE').length,2)
assert.equal(get('All Jobs','robotics').length,1);assert.equal(rows.filter(r=>valid(r.jobUrl)).length,3)
assert(!valid('javascript:alert(1)'));assert.throws(()=>parse('{"version":1,"rows":[{}]}'))
assert.deepEqual(week(new Date(2026,11,20)),['2026-12-14','2026-12-20'])
for(const n of [1000,3000]){
 const jobs=Array.from({length:n},(_,i)=>({...rows[i%rows.length],id:String(i)}))
 const a=performance.now()
 assert.equal(query(parse(JSON.stringify({version:1,rows:jobs})).rows,'All Jobs','','','company',1).length,n)
 console.log(n,'rows parse and sort ms',Math.round(performance.now()-a))
}
async function check(){
 let disk=raw
 const t=new Tracker();t.file={};t.app={vault:{read:async()=>disk,process:async(f,fn)=>{disk=fn(disk)}}};t.draw=()=>{}
 await t.reload()
 const ids=new Set(rows.slice(0,3).map(x=>x.id))
 for(const applicationStatus of states){
  assert(await t.patch(ids,{applicationStatus,appliedOn:'2026-12-20',followUp:'QA'}))
  assert.equal(query(parse(disk).rows,'Submitted','',applicationStatus,'role',1).length,3)
 }
 assert.equal(query(t.rows,'Submitted','','','role',1).length,3)
 for(const s of states)assert(await t.save(null,true))
 assert.equal(disk,raw)
 disk=raw+' ';assert.equal(await t.patch(ids,{followUp:'stale'}),false);assert.equal(disk,raw+' ')
 console.log('Views, dates, dropdown values, batch, undo and stale write protection passed')
}
check()
