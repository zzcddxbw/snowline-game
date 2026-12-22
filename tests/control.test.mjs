import test from 'node:test'
import assert from 'node:assert/strict'
import {branch,load,plan,transition,verify} from '../tools/control.mjs'
const fixture=()=>{
 const s=load()
 s.status={enabled:true,active:null}
 s.tasks.forEach(t=>{t.state='READY';t.authorized=true})
 s.record=s.record.replace(/^(\|F00[1-4]\|).*$/gm,'$1PASS|PENDING|fixture|')
 return s
}
const claim=s=>({id:'F001',type:'claim',summary:'comparison',reviewed:true,difference:'fixture',source:s.tasks[0].source})
test('current control files valid',()=>plan(load()))
test('disabled never claims',()=>{const s=fixture();s.status.enabled=false;assert.equal(plan(s).action,'DISABLED');assert.throws(()=>transition(s,claim(s)))})
test('authorization cannot be skipped',()=>{const s=fixture();s.tasks[0].authorized=false;assert.equal(plan(s).action,'UNAUTHORIZED');assert.throws(()=>transition(s,claim(s)))})
test('wrong task, incorrect dependencies and unknown IDs rejected',()=>{
 const s=fixture();assert.throws(()=>transition(s,{...claim(s),id:'F002'}))
 s.tasks[1].after='T00';assert.throws(()=>plan(s));assert.throws(()=>plan({...fixture(),tasks:[...fixture().tasks,{id:'F005'}]}))
})
test('missing review cannot claim and block persists',()=>{
 const s=fixture();assert.throws(()=>transition(s,{...claim(s),reviewed:false}))
 assert.equal(transition(s,{type:'block',id:'F001',summary:'no video'}).action,'STOP')
 assert.throws(()=>transition(s,claim(s)))
})
test('exclusive claim, no automatic acceptance',()=>{
 const s=fixture();assert.equal(transition(s,claim(s)).action,'BUSY');assert.throws(()=>transition(s,claim(s)))
 assert.equal(transition(s,{type:'review',id:'F001',summary:'ok',sha:'a'.repeat(40),run:1,files:['index.html'],visualChecked:true}).action,'WAIT_ACCEPTANCE')
 s.tasks[0].state='ACCEPTED';assert.throws(()=>plan(s))
 s.record=s.record.replace('|F001|PASS|PENDING|','|F001|PASS|ACCEPTED|')
 assert.deepEqual(plan(s),{action:'VERIFY_SOURCE',id:'F002'})
})
test('bad CI identity, failure or missing artifact rejected',()=>{
 const r={head_sha:'abc',head_branch:branch,path:'.github/workflows/t00.yml',event:'push',conclusion:'success'}
 const a=[{name:'t00-browser',size_in_bytes:10,expired:false}]
 verify(r,a,'abc')
 for(const change of [{head_branch:'main'},{conclusion:'failure'},{head_sha:'stale'},{path:'other'},{event:'pull_request'}])assert.throws(()=>verify({...r,...change},a,'abc'))
 assert.throws(()=>verify(r,[],'abc'));a[0].expired=true;assert.throws(()=>verify(r,a,'abc'))
})
