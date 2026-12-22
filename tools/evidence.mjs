import {statSync,writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {load,plan} from './control.mjs'
const files=[]
for(const width of [1366,390]){
 const names=['load','calendar','mirror','home','hospital','locked','settings','sliders']
 for(let i=0;i<2;i++)files.push("t00-resume-"+width+"-"+i+".png")
 for(let n=1;n<=4;n++)names.push('drops'+n,'scroll'+n,'foes'+n)
 files.push(...names.map(n=>'f004-'+n+'-'+width+'.png'),'f004-'+width+'.webm')
 for(const name of ['home','seeded','reset','new-run'])files.push('t00-'+name+'-'+width+'.png')
}
for(const name of files)assert.ok(statSync(name).size>0,name)
const output=readFileSync('node-results.txt','utf8')
assert.match(output,/ok \d+ - R001:/)
assert.match(output,/# fail 0/)
const state=load()
const info={commit:process.env.GITHUB_SHA,run:process.env.GITHUB_RUN_ID,branch:process.env.GITHUB_REF_NAME,
 active:state.status.active,last:state.status.last,next:plan(state),files,tests:output.match(/# pass \d+/)?.[0]}
writeFileSync('round.json',JSON.stringify(info,null,2))
console.log(info.next,files.length,'screenshots and videos checked')
