import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome'});
try {
 for(const [width,height] of [[1366,768],[390,844]]){
  const page=await browser.newPage({recordVideo:{dir:"videos",size:{width,height}},viewport:{width,height},isMobile:width<500,hasTouch:width<500});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e)});
  // Freeze only passive economy accrual in the UI fixture, not the resume/reset pages.
  await page.addInitScript(()=>{
   const schedule=window.setInterval.bind(window);
   window.setInterval=(fn,delay,...args)=>fn?.name==='tickShop'?0:schedule(fn,delay,...args);
  });
  await page.goto('http://127.0.0.1:8111/');
  const intro=page.locator('#intro');
  const shot=name=>page.screenshot({path:'f004-'+name+'-'+width+'.png'});
  await intro.waitFor({state:'visible'});
  const actor=await page.locator('#intro use[href="#introActor"]').boundingBox();
  assert.ok(actor.height>height*.04,'intro character compressed by global icon styles');
  await shot('load');
  await page.waitForFunction(()=>getComputedStyle(document.querySelector('#intro .calendar')).opacity==='1');
  await shot('calendar');
  await intro.waitFor({state:'hidden',timeout:5000});
  await shot('mirror');
  await page.waitForTimeout(1100);
  await page.locator('#play').click({trial:true,timeout:3000});
  await shot('home');
  assert.deepEqual(errors,[]);
  await page.screenshot({path:'t00-home-'+width+'.png'});
  const clickHome=async id=>page.locator('#'+id).click({timeout:3500});
  await page.evaluate(()=>{profile.frontier=2;showStation(1)});
  await clickHome('nextSite');
  assert.equal(await page.locator('#home').getAttribute('data-view'),'2');
  await shot('hospital');
  await clickHome('nextSite');
  assert.ok(await page.locator('#play').isDisabled());
  assert.equal(await page.evaluate(()=>chapter),2);
  assert.equal(await page.locator('#lockNote').textContent(),'请在第2章解救幸存者');
  await shot('locked');
  await clickHome('prevSite');
  assert.ok(await page.locator('#play').isEnabled());
  await page.evaluate(()=>{profile.frontier=1;showStation(1)});
  assert.deepEqual(errors,[]);
  for(let n=1;n<=4;n++){
   if(n>1)await clickHome('nextSite');
   await clickHome('chapterInfo');
   const list=page.locator('#cards');
   assert.equal(await list.getAttribute('data-list'),String(2*n-2));
   assert.ok(await page.locator('#cards li').evaluateAll(rows=>rows.every(r=>getComputedStyle(r).backgroundImage.startsWith('url'))));
   assert.ok((await page.locator('#stationName').textContent()).endsWith(await page.locator('#guideTitle').textContent()));
   assert.ok(await page.locator('#guideClose').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight));
   await shot('drops'+n);
   if(width<500){
    const touch=await page.context().newCDPSession(page);
    const box=await list.boundingBox();
    for(const [i,type] of ['touchStart','touchMove','touchMove','touchEnd'].entries()){
     const point={x:box.x+box.width/2,y:box.y+box.height*(.8-i*.3)};
     await touch.send('Input.dispatchTouchEvent',{type,touchPoints:i===3?[]:[point]});
    }
    await touch.detach();
   }else{
    await list.hover();
    await page.mouse.wheel(0,900);
   }
   await page.waitForFunction(()=>document.querySelector('#cards').scrollTop>0,null,{timeout:3000});
   await list.evaluate(e=>{e.scrollTop=e.scrollHeight});
   await page.waitForFunction(()=>{const e=document.querySelector('#cards');return e.lastElementChild.getBoundingClientRect().bottom<=e.getBoundingClientRect().bottom+1});
   await shot('scroll'+n);
   await clickHome('foesTab');
   assert.equal(await list.getAttribute('data-list'),String(2*n-1));
   assert.equal(await list.evaluate(e=>e.scrollTop),0);
   await shot('foes'+n);
   await clickHome('guideClose');
  }
  await page.evaluate(()=>showStation(1));
  assert.deepEqual(errors,[]);
  const data=()=>page.evaluate(()=>JSON.stringify([profile,book,localStorage]));
  const before=await data();
  await clickHome('settingsOpen');
  for(const selector of ['#settingsTitle','#guideTitle']){
   assert.equal(await page.locator(selector).evaluate(e=>getComputedStyle(e,'::before').display),'none');
  }
  assert.ok(await page.locator('#settingsClose').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight));
  await shot('settings');
  assert.equal(await page.locator('#audioRows button:disabled').count(),2);
  for(const id of ['fxSlider','musicSlider']){
   const range=page.locator('#'+id);
   const bounds=await range.boundingBox();
   assert.ok(bounds.y+bounds.height < (await page.locator("#audioRows footer").boundingBox()).y);
   await range.click({position:{x:bounds.width*(id==='fxSlider'?.25:.6),y:bounds.height/2}});
   assert.ok(Number(await range.inputValue())<100);
   if(id==='fxSlider')assert.equal(await page.locator('#musicSlider').inputValue(),'100');
  }
  assert.ok(Number(await page.locator('#fxSlider').inputValue())<40);
  assert.ok(Number(await page.locator('#musicSlider').inputValue())>45);
  await shot('sliders');
  await clickHome('settingsClose');
  assert.ok(await page.locator('#settingsSheet').isHidden());
  await clickHome('chapterInfo');
  await clickHome('foesTab');
  await clickHome('guideClose');
  assert.equal(await data(),before);
  assert.deepEqual(errors,[]);
  // F012: all sample people are injected in this test only.
  const tap=async selector=>width<500?page.tap(selector):page.click(selector);
  const rosterShot=name=>page.screenshot({path:'roster-'+name+'-'+width+'.png'});
  const saved=await data();
  const station=await page.evaluate(()=>[chapter,document.querySelector('#home').dataset.preview]);
  await tap('#rosterOpen');
  assert.equal(await page.locator('#rosterGrid .unknown').count(),6);
  assert.ok(await page.locator('#rosterClose').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  await rosterShot('open');
  await tap('#rosterChest');
  assert.ok(await page.isVisible('#rosterTip'));
  await rosterShot('tip');
  for(let n=2;n<=4;n++){
   await tap('#rosterTabs button:nth-child('+n+')');
   assert.ok(await page.isHidden('#rosterTip'));
   assert.equal(await page.locator('#rosterGrid .sealed').count(),6);
   assert.equal(await page.textContent('#rosterName'),await page.evaluate(i=>guideTitles[i],n-1));
  }
  await rosterShot('locked');
  await tap('#rosterTabs button:first-child');
  await page.evaluate(()=>{
   const sample=rosterView(1,1);
   sample.status='测试样例 · 非实际进度';
   sample.cards=sample.cards.map((_,i)=>i<2?{kind:'person',actor:i,label:'示例 '+(i+1)}:{kind:'missing',label:'失踪中'});
   drawRoster(1,sample);
  });
  assert.equal(await page.locator('#rosterGrid .person').count(),2);
  assert.equal(await page.locator('#rosterGrid .missing').count(),4);
  await rosterShot('sample');
  const grid=page.locator('#rosterGrid');
  if(width<500){
   const session=await page.context().newCDPSession(page),box=await grid.boundingBox();
   for(const [i,type] of ['touchStart','touchMove','touchMove','touchEnd'].entries()){
    await session.send('Input.dispatchTouchEvent',{type,touchPoints:i===3?[]:[{x:box.x+box.width*.3,y:box.y+box.height*(.8-i*.31)}]});
   }
   await session.detach();
  }else{await grid.hover();await page.mouse.wheel(0,700)}
  await page.waitForFunction(()=>document.querySelector('#rosterGrid').scrollTop>0,null,{timeout:3000});
  await rosterShot('scroll');
  await tap('#rosterTabs button:nth-child(2)');
  assert.equal(await grid.evaluate(e=>e.scrollTop),0);
  await tap('#rosterClose');
  assert.ok(await page.isHidden('#roster'));
  assert.deepEqual(await page.evaluate(()=>[chapter,document.querySelector('#home').dataset.preview]),station);
  await tap('#rosterOpen');
  assert.equal(await page.locator('#rosterGrid .unknown').count(),6);
  await tap('#rosterJournal');
  await page.locator('#panel.journal .stamps').first().waitFor();
  await page.getByRole('button',{name:'关闭档案'}).click();
  await tap('#logbook');
  await page.getByRole('button',{name:'关闭档案'}).click();
  assert.equal(await data(),saved);
  assert.deepEqual(errors,[]);
  console.log(width,'F012 chapters, sample, chest, scroll, close, journal, profile/book/storage unchanged PASS');
  const keys=['snow-7-v1','snow-echo-13','snowline-trail-17'];
  const legacy=await page.evaluate(keys=>{
   profile.tutorialDone=true; start();
   profile.unknownTest=17;book.unknownTest=23;g.unknownTest=29;
   g.items[0].customTest=31;
   if(!save()||!storeBook()||!remember())throw Error('fixture creation failed');
   return keys.map(k=>localStorage.getItem('phase3:'+k))
  },keys);
  const video=page.video();
  await page.close();
  await video.saveAs('f004-'+width+'.webm');
  const next=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
  next.on('pageerror',e=>{errors.push(e.message);console.error(e)});
  await next.addInitScript(({keys,legacy})=>{
   keys.forEach((k,i)=>{if(localStorage.getItem(k)===null)localStorage.setItem(k,legacy[i])})
  },{keys,legacy});
  await next.goto('http://127.0.0.1:8111/');
  for(let i=0;i<2;i++){
   assert.deepEqual(await next.evaluate(keys=>{
    resumeTrail();
    if(!save()||!storeBook()||!remember())throw Error('checkpoint failed');
    return [profile.unknownTest,book.unknownTest,g.unknownTest,g.items[0].customTest,keys.map(k=>localStorage.getItem(k))]
   },keys),[17,23,29,31,legacy]);
   await next.waitForTimeout(650);
   await next.locator("#intro").waitFor({state:"hidden"});
   assert.ok(await next.evaluate(()=>state==='run'&&g.t>0));
   await next.screenshot({path:'t00-resume-'+width+'-'+i+'.png'});
   if(!i)await next.reload()
  }
  const context=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
  context.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e)}));
  let game=await context.newPage();
  const url=page.url();
  await game.goto(url);
  const snapshot=()=>game.evaluate(()=>[profile.bank.coins,profile.bank.diamonds,profile.hero,book.marks,savedTrail(),g?.cargo??null]);
  const initial=await snapshot();
  assert.equal(initial[4],null);
  await game.evaluate(keys=>{
   profile.tutorialDone=true;chooseCrew(1);
   profile.bank.coins=7654;profile.bank.diamonds=321;book.marks=42;
   start();takeCargo(0,1);g.gold=66;
   if(!save()||!storeBook()||!remember())throw Error('seed');
   localStorage.setItem('foreign','safe');
   for(const k of keys){
    const slot='phase3:'+k, raw=localStorage.getItem(slot);
    localStorage.setItem(k,raw);
    localStorage.setItem(slot+':previous',raw);
    localStorage.setItem(slot+':damaged','{');
   }
  },keys);
  const seeded=await snapshot();
  assert.deepEqual(seeded.slice(0,4),[7654,321,1,42]);
  assert.ok(seeded[4].cargo.length&&seeded[4].gold===66);
  await game.screenshot({path:'t00-seeded-'+width+'.png'});
  const clean=async()=>{
   assert.deepEqual(await snapshot(),initial);
   // Closing a page can save a fresh profile and rotate a clean backup.
   const storage=await game.evaluate(()=>({...localStorage}));
   assert.equal(storage.foreign,'safe');
   for(const [i,k] of keys.entries()){
    assert.equal(storage[k],undefined);
    assert.equal(storage['phase3:'+k+':damaged'],undefined);
    for(const suffix of ['',':previous']){
     const raw=storage['phase3:'+k+suffix];
     if(raw===undefined)continue;
     console.log('reset check',width,k,suffix||'current');
     if(i===2){assert.equal(raw,'');continue}
     const record=JSON.parse(raw);
     if(i===0)assert.deepEqual([record.bank.coins,record.bank.diamonds,record.hero],initial.slice(0,3));
     else assert.equal(record.marks,initial[3]);
    }
   }
  };
  for(let n=0;n<2;n++){
   await Promise.all([game.waitForEvent('load'),game.evaluate(()=>resetTestProgress())]);
   await clean();
  }
  await game.reload();await clean();
  await game.close();game=await context.newPage();await game.goto(url);await clean();
  await game.screenshot({path:'t00-reset-'+width+'.png'});
  await game.evaluate(()=>{
   profile.tutorialDone=true;profile.bank.coins=87;profile.bank.diamonds=11;book.marks=5;
   start();takeCargo(1,1);g.gold=24;
   if(!save()||!storeBook()||!remember())throw Error('save after reset');
  });
  const fresh=await snapshot();
  assert.ok(fresh[4].cargo.length&&fresh[4].gold===24);
  await game.reload();
  const loaded=await snapshot();
  assert.deepEqual(loaded.slice(0,4),[87,11,initial[2],5]);
  assert.deepEqual(loaded[4].cargo,fresh[4].cargo);
  assert.deepEqual(await game.evaluate(()=>{resumeTrail();return [g.gold,g.cargo]}),[24,fresh[4].cargo]);
  await game.waitForTimeout(500);
  await game.locator("#intro").waitFor({state:"hidden"});
  assert.ok(await game.evaluate(()=>state==='run'&&g.t>0));
  await game.screenshot({path:'t00-new-run-'+width+'.png'});
  await context.close();
  console.log(width,'double reset, reopen, new save and resume passed');
  assert.deepEqual(errors,[]);
  console.log(width,'resume passed')
 }
} finally {await browser.close()}
