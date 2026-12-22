import {readFileSync,writeFileSync,appendFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

export const repo='zzcddxbw/snowline-game',branch='dev/phase3-t00-6587af1'
const ids=['F001','F002','F003','F004']
const read=name=>readFileSync(name+'.md','utf8')
const block=/^```json\n([\s\S]*?)\n```$/gm
function field(name){
 const matches=[...read(name).matchAll(block)]
 assert.equal(matches.length,1,name)
 return JSON.parse(matches[0][1])
}
function update(name,value){
 writeFileSync(name+'.md',read(name).replace(block,()=>'```json\n'+JSON.stringify(value,null,2)+'\n```'))
}
export function load(){
 for(const f of ['AUTONOMOUS_RULES','BLOCKERS','DEVELOPMENT_LOG'])assert.ok(read(f).trim())
 return {status:field('PROJECT_STATUS'),tasks:field('PROJECT_TASKS'),record:read('ACCEPTANCE_RECORD')}
}
export function plan({status,tasks,record}){
 assert.equal(typeof status.enabled,'boolean')
 assert.deepEqual(tasks.map(t=>t.id),ids)
 const rows=record.split('\n').filter(l=>/^\|(T00|F\d{3})\|/.test(l)).map(l=>l.split('|'))
 assert.deepEqual(rows.map(r=>r[1]),['T00',...ids])
 assert.deepEqual(rows[0].slice(2,4),['PASS','ACCEPTED'])
 let first=null
 for(const [i,t] of tasks.entries()){
  assert.equal(t.after,ids[i-1]||'T00')
  assert.equal(typeof t.authorized,'boolean')
  assert.ok(t.source?.startsWith(i?'V2 ':'V55 ')&&t.scope)
  assert.equal(t.hold,['Q001','Q002','Q002','Q003'][i])
  assert.ok(['READY','RUNNING','REVIEW','BLOCKED','ACCEPTED'].includes(t.state))
  const row=rows[i+1]
  if(t.state==='ACCEPTED'){
   assert.ok(!first && t.authorized && row[2]==='PASS' && row[3]==='ACCEPTED' && row[4]?.trim())
  }else{
   assert.equal(row[3],'PENDING')
   if(t.state==='REVIEW')assert.equal(row[2],'PASS')
   first??=t
  }
 }
 const running=tasks.filter(t=>t.state==='RUNNING')
 assert.ok(running.length<=1)
 assert.equal(status.active,running[0]?.id??null)
 if(running.length)assert.equal(first.id,status.active)
 const action=!status.enabled?'DISABLED':!first?'DONE':!first.authorized?'UNAUTHORIZED':
  ({READY:'VERIFY_SOURCE',REVIEW:'WAIT_ACCEPTANCE',BLOCKED:'STOP',RUNNING:'BUSY'})[first.state]
 return {action,id:first?.id??null}
}
const required=(s)=>{assert.ok(typeof s==='string'&&s.trim()&&!/[\n\r`<>]/.test(s));return s}
export function transition(state,event){
 const p=plan(state),{status,tasks}=state
 assert.ok(status.enabled&&p.id&&event.id===p.id)
 const t=tasks.find(t=>t.id===p.id)
 const info=required(event.summary)
 if(event.type==='block'){
  assert.ok(['VERIFY_SOURCE','BUSY'].includes(p.action))
  t.state='BLOCKED'
 }else if(event.type==='claim'){
  assert.equal(p.action,'VERIFY_SOURCE')
  assert.equal(event.source,t.source)
  assert.equal(event.reviewed,true)
  required(event.difference)
  t.state='RUNNING'
 }else{
  assert.equal(event.type,'review')
  assert.equal(p.action,'BUSY')
  assert.match(event.sha,/^[a-f0-9]{40}$/)
  assert.match(String(event.run),/^[1-9][0-9]*$/)
  assert.ok(event.visualChecked===true&&event.files?.length)
  event.files.forEach(required)
  t.state='REVIEW'
  state.record=state.record.replace(new RegExp('^\\|'+t.id+'\\|.*$','m'),()=> '|'+t.id+'|PASS|PENDING|'+event.sha+' [CI](https://github.com/'+repo+'/actions/runs/'+event.run+')|')
 }
 status.active=t.state==='RUNNING'?t.id:null
 status.last=t.id+' '+t.state+' '+info
 return plan(state)
}
const cmd=(bin,...args)=>execFileSync(bin,args,{encoding:'utf8'}).trim()
const git=(...args)=>cmd('git',...args)
const api=path=>JSON.parse(cmd('gh','api','repos/'+repo+'/'+path))
function guard(){
 assert.equal(git('branch','--show-current'),branch)
 assert.ok(['https://github.com/'+repo,'git@github.com:'+repo].includes(git('remote','get-url','origin').replace(/\.git$/,'')))
 assert.equal(git('remote','get-url','--push','origin'),git('remote','get-url','origin'))
 assert.equal(git('status','--porcelain'),'')
 const sha=git('rev-parse','HEAD')
 assert.equal(api('branches/'+branch).commit.sha,sha)
 return sha
}
export function verify(run,artifacts,sha){
 assert.equal(run.head_sha,sha)
 assert.equal(run.head_branch,branch)
 assert.equal(run.event,'push')
 assert.equal(run.path,'.github/workflows/t00.yml')
 assert.equal(run.conclusion,'success')
 assert.ok(artifacts.some(a=>a.name==='t00-browser'&&!a.expired&&a.size_in_bytes>0))
}
function main(){
 const state=load(),p=plan(state)
 if(!process.argv[2])return console.log(JSON.stringify(p))
 assert.equal(process.argv[2],'event')
 const event=JSON.parse(readFileSync(0,'utf8'))
 const next=transition(state,event)
 const sha=guard()
 const url='https://github.com/'+repo
 let details='基线 '+sha+'，下一步 '+next.action
 if(event.type==='claim')details+='，差异 '+event.difference
 if(event.type==='review'){
  assert.equal(event.sha,sha)
  const run=api('actions/runs/'+event.run)
  verify(run,api('actions/runs/'+event.run+'/artifacts').artifacts,sha)
  const commit=api('commits/'+sha)
  assert.ok(commit.commit.message.startsWith(event.id+' '))
  assert.ok(commit.files.every(f=>['modified','added'].includes(f.status)&&['index.html','chapter-cards.css','tests/t00-browser.mjs','tests/game-smoke.test.mjs'].includes(f.filename)))
  assert.deepEqual(commit.files.map(f=>f.filename).sort(),event.files.sort())
  const prs=api('pulls?state=open&base=main&head=zzcddxbw:'+branch)
  const pr=prs[0]?.html_url??cmd('gh','pr','create','--repo',repo,'--base','main','--head',branch,'--draft','--title','雪线失联 · T01 待人工验收','--body','仅供审阅。测试及阻塞记录见 DEVELOPMENT_LOG.md。禁止自动合并。')
  details+='，'+event.files.join('、')+'，[通过的测试和截图录屏]('+url+'/actions/runs/'+event.run+')，[PR]('+pr+')'
 }
 const task=state.tasks.find(t=>t.id===event.id)
 const line='\n- '+new Date().toISOString()+' '+state.status.last+'。'+task.source+'。'+details+'。关联 '+task.hold+'。\n'
 if(event.type==='block')appendFileSync('BLOCKERS.md',line)
 appendFileSync('DEVELOPMENT_LOG.md',line)
 update('PROJECT_STATUS',state.status)
 update('PROJECT_TASKS',state.tasks)
 writeFileSync('ACCEPTANCE_RECORD.md',state.record)
 if(process.argv[3]==='--publish'){
  assert.equal(git('branch','--show-current'),branch)
  assert.equal(git('rev-parse','HEAD'),sha)
  assert.equal(api('branches/'+branch).commit.sha,sha)
  const docs=['PROJECT_STATUS.md','PROJECT_TASKS.md','DEVELOPMENT_LOG.md','ACCEPTANCE_RECORD.md','BLOCKERS.md']
  git('add','--',...docs)
  git('commit','--only','-m',event.id+' control '+event.type,'--',...docs)
  git('push','origin','HEAD:refs/heads/'+branch)
 }
 console.log(JSON.stringify(next))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main()
