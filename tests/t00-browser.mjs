import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try {
 for(const [width,height] of [[1366,768],[390,844]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
  await page.goto('http://127.0.0.1:8111/');
  await page.waitForTimeout(600);
  await page.screenshot({path:'t00-home-'+width+'.png'});
  const keys=['snow-7-v1','snow-echo-13','snowline-trail-17'];
  const legacy=await page.evaluate(keys=>{
   profile.tutorialDone=true; start();
   profile.unknownTest=17;book.unknownTest=23;g.unknownTest=29;
   g.items[0].customTest=31;
   if(!save()||!storeBook()||!remember())throw Error('fixture creation failed');
   return keys.map(k=>localStorage.getItem('phase3:'+k))
  },keys);
  const next=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
  next.on('pageerror',e=>{errors.push(e.message);console.error(e)});
  await next.addInitScript(({keys,legacy})=>{
   keys.forEach((k,i)=>{if(localStorage.getItem(k)===null)localStorage.setItem(k,legacy[i])})
  },{keys,legacy});
  await next.goto(page.url());
  for(let i=0;i<2;i++){
   assert.deepEqual(await next.evaluate(keys=>{
    resumeTrail();
    if(!save()||!storeBook()||!remember())throw Error('checkpoint failed');
    return [profile.unknownTest,book.unknownTest,g.unknownTest,g.items[0].customTest,keys.map(k=>localStorage.getItem(k))]
   },keys),[17,23,29,31,legacy]);
   await next.waitForTimeout(650);
   assert.ok(await next.evaluate(()=>state==='run'&&g.t>0));
   await next.screenshot({path:'t00-resume-'+width+'-'+i+'.png'});
   if(!i)await next.reload()
  }
  assert.deepEqual(errors,[]);
  console.log(width,'resume passed')
 }
} finally {await browser.close()}
