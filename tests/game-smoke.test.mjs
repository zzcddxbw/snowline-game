import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];

const slots=html.slice(html.indexOf('function readSlot('),html.indexOf('let profile={fund:'));
test('the game document contains a runnable inline game script', () => {
  assert.equal(scripts.length, 1, 'expected one self-contained game script');
  assert.ok(scripts[0][1].trim().length > 1000, 'game script should not be empty');
  assert.doesNotThrow(() => new Script(scripts[0][1]), 'inline JavaScript must parse');
});

test('mobile viewport and safe-area support remain present', () => {
  assert.match(html, /name="viewport"[^>]*viewport-fit=auto/);
  assert.match(html, /env\(safe-area-inset-top/);
  assert.match(html, /env\(safe-area-inset-bottom/);
});

test('the game loop caps frame delta and uses animation frames', () => {
  assert.match(html, /function sceneDelta\(ms\)[\s\S]{0,180}clamp\(\(ms-prev\)\/1000,0,\.22\)/);
  assert.match(html, /requestAnimationFrame\(frame\)/);
});

test('touch controls clean up interrupted pointer gestures', () => {
  assert.match(html, /onpointercancel=el\.onlostpointercapture=e=>endStick\(e,false\)/);
  assert.ok(html.includes("window.addEventListener('blur',releaseInput)"));
  assert.ok(html.includes('function releaseInput(){held={};resetStick()}'));
});

test('an app switch pauses an active rescue run', () => {
  assert.match(html, /document\.addEventListener\('visibilitychange',[\s\S]{0,100}if\(document\.hidden&&state==='run'\)pause\(\)/);
});

test('special vault copy matches its one-choice high-quality reward', () => {
  assert.match(html, /从最多三项高品质强化中选择一项/);
  assert.doesNotMatch(html, /获得全部可用强化各一次/);
  assert.match(html, /slice\(0,Math\.min\(3,pool\.length\)\)/);
  assert.match(html, /选择一项高品质强化/);
});

function fullBag(wide = false) {
  const code = scripts[0][1];
  const section = (start, end) => {
    const from = code.indexOf(start);
    const to = code.indexOf(end, from);
    assert.ok(from >= 0 && to > from, start);
    return code.slice(from, to);
  };
  const g = { t: 10, packWide: wide, cargo: [], pending: [] };
  const take = new Script([
    section('const goods=', 'profile.bank='),
    section('const capBag=', 'function restorePack('),
    'takeCargo'
  ].join('\n')).runInNewContext({ g,randomArt:q=>q });
  take(7, (wide ? 35 : 21) * 16);
  return { g, take };
}

test('diamond replaces the lowest rarity pending stack in either bag size', () => {
  for (const wide of [false, true]) {
    const { g, take } = fullBag(wide);
    take(6, 2); // purple shards
    take(4);    // green shard
    take(5);    // blue shard
    const packed = JSON.stringify(g.cargo);
    assert.equal(take(1), 0);
    assert.deepEqual(Array.from(g.pending, o => [o.k, o.n]), [[6, 2], [1, 1], [5, 1]]);
    assert.equal(JSON.stringify(g.cargo), packed);
    assert.equal(g.acquired, 0);
  }
});

test('pending items stack first and equal or lower rarity cannot evict them', () => {
  const { g, take } = fullBag();
  take(6, 2);
  take(1);
  take(2);
  take(6, 2); // one fits, the surplus must not replace another purple
  take(4);
  assert.deepEqual(Array.from(g.pending, o => [o.k, o.n]), [[6, 3], [1, 1], [2, 1]]);
});

test('the background fills the viewport and only content reserves system insets', () => {
  const css = html.split('</style>')[0];
  assert.match(css, /main\{position:fixed;inset:0;width:100%;height:100%;/);
  assert.match(css, /main\{height:100dvh\}/);
  assert.match(css, /#art\{inset:0;width:100%;height:100%;/);
  assert.match(css, /#home,#game,#overlay\{top:var\(--safe-t\);bottom:var\(--safe-b\);left:var\(--safe-l\);right:var\(--safe-r\);width:auto;height:auto\}/);
  assert.doesNotMatch(css, /height:calc\(100(?:dvh|%) - env\(safe-area-inset-top/);
});

test('viewport uses actually visible dimensions as browser toolbars change', () => {
  const src=scripts[0][1];
  const viewportBox = new Script(src.slice(src.indexOf('function viewportBox('),src.indexOf('function fitViewport('))+'\nviewportBox').runInNewContext({});
  const rect=v=>[v.x,v.y,v.width,v.height];
  assert.deepEqual(rect(viewportBox({width:390,height:684,scale:1,offsetTop:0,offsetLeft:0},390,844)),[0,0,390,684]);
  assert.deepEqual(rect(viewportBox({width:390,height:844,scale:1,offsetTop:0,offsetLeft:0},390,844)),[0,0,390,844]);
  assert.deepEqual(rect(viewportBox({width:844,height:340,scale:1,offsetTop:12,offsetLeft:8},844,390)),[8,12,844,340]);
  assert.deepEqual(rect(viewportBox(null,390,844)),[0,0,390,844]);
  assert.match(src,/visualViewport\?\.addEventListener\('resize',scheduleResize\)/);
});

test('portrait rescue framing follows stairs continuously in both directions', () => {
  const code = scripts[0][1];
  const camera = code.slice(code.indexOf('function camera('), code.indexOf('const zoneNames='));
  const run = new Script(camera + '\ncamera(true); floor(levelAtFeet)-cy');
  const feet = (f, to, progress = 0) => run.runInNewContext({
    g: { x: 500, f, climb: to == null ? null : { to, time: progress * .57 } },
    portrait: true, vw: 274, vh: 562, cam: 0, cy: 0, extent: () => 1520,
    floor: level => 380 - level * 96, clamp: (v, a, b) => Math.max(a, Math.min(v, b)),
    levelAtFeet: f + ((to ?? f) - f) * progress
  });
  assert.ok(feet(0) > 350 && feet(0) < 410);
  assert.ok(feet(3) > 210 && feet(3) < 300);
  for (let f = 0; f < 3; f++) {
    assert.equal(feet(f, f+1, 1), feet(f+1));
    assert.equal(feet(f+1, f, 1), feet(f));
    assert.equal(feet(f, f+1, .5), feet(f+1, f, .5));
  }
});

test('rescue framing changes smoothly across tablet and phone aspect ratios', () => {
  const code = scripts[0][1];
  const scaleFor = new Script(code.slice(code.indexOf('const rescueViewGain='), code.indexOf('function resize()')) +
    '\nrescueScale').runInNewContext({});
  const span = (w,h) => w/scaleFor(w,h);
  assert.ok(Math.abs(span(390,844)-390/844*520*1.08) < .001);
  assert.ok(span(750,369)>600 && span(750,369)<760);
  assert.equal(span(750,369),span(1500,738));
  for(let w=321;w<=2400;w++){
    const step = span(w,800)-span(w-1,800);
    assert.ok(step >= -1e-8 && step < 1, 'abrupt zoom at width '+w);
    assert.ok(800/scaleFor(w,800) >= 302);
  }
});

function wallEncounter() {
  const src = scripts[0][1];
  const g = { f:0, x:90, walls:[100,150], foes:[], flits:[], glints:[],
    drone:1, droneCD:0, droneBeam:0, fire:0 };
  const foe = { f:0, x:110, hp:30, seen:true, mint:true, cast:.05, aim:90, timer:0 };
  g.foes.push(foe);
  const scope = {g, cam:0, vw:240, abs:Math.abs, floor:()=>380,
    hit:(e,n)=>{e.hp-=n}, takeHit:n=>{g.damageTaken=n}, burst:()=>{},
    reach:()=>200, shoot:group=>{g.selected=group[0]}};
  const names = ['roomId','shared','visibleEnemy','canTargetEnemy','inFrame','assist','pressure','targetRange','shootElsewhere'];
  const functions = names.map(name=>{
    const start = src.indexOf('function '+name+'(');
    if (start < 0) return '';
    const line = src.slice(start,src.indexOf('\n',start));
    return line.endsWith('}') ? line : src.slice(start,src.indexOf('\n}',start)+2);
  });
  const api = new Script(functions.join('\n')+'\n;({assist,pressure,visibleEnemy,shootElsewhere})').runInNewContext(scope);
  return {g,foe,...api};
}

test('a visible enemy behind a permanent wall cannot hit or be hit by the drone', () => {
  const {g,foe,assist,pressure,visibleEnemy}=wallEncounter();
  assert.ok(visibleEnemy(foe));
  assist(.1);
  pressure(.1);
  assert.equal(foe.hp,30);
  assert.equal(g.damageTaken,undefined);
  assert.equal(foe.cast,0);
  assert.ok(foe.timer>=1);
});

test('same-room combat and ranged shots on another floor still work', () => {
  const {g,foe,assist,pressure,shootElsewhere}=wallEncounter();
  foe.x=80;
  assist(.1);
  pressure(.1);
  assert.equal(foe.hp,20);
  assert.equal(g.damageTaken,9);
  foe.f=1;
  g.blade=true;
  shootElsewhere();
  assert.equal(g.selected,undefined);
  g.blade=false;
  shootElsewhere();
  assert.equal(g.selected,foe);
});

test('vault choice checkpoints the reward and chest together exactly once', () => {
  const source = scripts[0][1];
  const section = (start, end) => source.slice(source.indexOf(start), source.indexOf(end, source.indexOf(start)));
  const vault = {f:1, open:true, claimed:false};
  const chest = {f:1, x:400, done:true, kind:'chest'};
  const g = {hp:90, t:66, arm:{id:0}, tag:0, items:[chest], foes:[], vaults:[vault], mods:[]};
  const writes = [];
  const context = {
    g, state:'run', choices:[], tactics:()=>[], allowed:()=>true,
    activeVault:()=>vault, lootAt:()=>{}, close:()=>{}, arms:[{}], tags:[{}],
    localStorage:{setItem:(_,value)=>writes.push(value), getItem:()=>writes.at(-1)},
    modal(mode,title,description,buttons){context.state=mode;context.buttons=buttons}
  };
  g.arm.spec='Test perk';
  const api = new Script(slots+section('const runKey=', 'function resumeTrail(') +
    section('function allUpgrades(', 'function rewardArt(') +
    '\n;({allUpgrades,remember,savedTrail})').runInNewContext(context);
  api.allUpgrades(chest);
  assert.equal(api.remember(),false);
  const choose=context.buttons[0][1];
  choose();
  choose();
  assert.equal(writes.length,1);
  const saved=api.savedTrail();
  assert.equal(saved.spec,true);
  assert.deepEqual(Array.from(saved.mods),['Test perk']);
  assert.equal(saved.vaults[0].claimed,true);
  assert.equal(saved.items[0].done,true);
  assert.equal(g.mods.length,1);
});

test('rescue warning prioritizes the earliest reachable cast and prompts dodging', () => {
  const src = scripts[0][1];
  const ui = {};
  const late = {f:0,x:80,hp:10,cast:1.3,elite:true};
  const soon = {f:0,x:75,hp:10,cast:.5};
  const g = {f:0,t:10,foes:[
    {...late,x:150,cast:.1}, {...late,climb:{},cast:.2},
    {...late,hp:0,cast:.3}, {...late,f:1,cast:.4}, late, soon
  ]};
  const ctx = {g, round:Math.round, canTargetEnemy:e=>e.x<100,
    $:id=>ui[id]??={style:{},dataset:{},setAttribute(){}}};
  const start = src.indexOf('function skillUI(');
  const refresh = new Script(src.slice(start,src.indexOf('function dropped(',start)) +
    '\nskillUI').runInNewContext(ctx);
  refresh();
  assert.match(ui.signal.textContent,/薄荷怪.*0\.5s/);
  assert.match(ui.signal.textContent,/离开红区/);
  soon.cast=0;
  refresh();
  assert.match(ui.signal.textContent,/疫潮领主.*1\.3s/);
  g.climb={};
  refresh();
  assert.equal(ui.signal.className,'boss');
});

function relics(ctx){
  const src=scripts[0][1];
  return new Script(src.slice(src.indexOf('function pieces(id)'),src.indexOf('function randomArt('))+src.slice(src.indexOf('const schools='),src.indexOf('function linkSummary('))+
    '\n;({gainArt,levelOf,artRate,relicReach,castLink,comboInfo})')
    .runInNewContext({profile:{},save(){},unlocked:()=>true,...ctx});
}

test('relic shards, milestones and level cap',()=>{
  const profile={pieces:{19:4,0:300}};
  const r=relics({profile}), a={id:19,range:200,rate:1};
  assert.equal(r.gainArt(19),false);
  profile.pieces[19]=500;
  assert.ok(r.gainArt(19));
  assert.equal(profile.pieces[19],495);
  profile.sigils[19]='swift';
  assert.equal(profile.pieces[0],300);
  assert.equal(r.artRate(a),1);
  while(r.levelOf(19)<15)assert.ok(r.gainArt(19));
  assert.equal(r.relicReach(a),215);
  assert.equal(r.artRate(a),.92*.88);
  while(r.levelOf(19)<20)assert.ok(r.gainArt(19));
  assert.equal(r.gainArt(19),false);
});

test('ten symmetric resonances require both weapons and respect walls and cooldown',()=>{
  const target={hp:999,x:10,f:0}, blocked={...target,x:40};
  const g={arm:{id:19,rate:.83},mainId:19,side:{id:21,level:1},t:10,foes:[target,blocked]};
  const r=relics({g,abs:Math.abs,shared:(f,x,y)=>y<30,hit:(e,n)=>e.hp-=n,burst(){},tone(){}});
  const names=new Set();
  for(let i=0;i<27;i++)for(let j=0;j<27;j++){
    assert.equal(r.comboInfo(i,j),r.comboInfo(j,i));
    names.add(r.comboInfo(i,j)[0]);
  }
  assert.equal(names.size,10);
  for(let i=0;i<9;i++)r.castLink(target);
  assert.equal(target.hp,999);
  g.arm.id=21;
  r.castLink(target);
  assert.equal(g.links,1);
  assert.ok(target.hp<999 && target.stun>0 && target.markUntil>10);
  assert.equal(blocked.hp,999);
  for(let i=0;i<9;i++){g.arm.id=i%2?19:21;r.castLink(target)}
  assert.equal(g.links,1);
  g.t+=3;
  r.castLink(target);
  assert.equal(g.links,2);
});

test('multi-cell cargo cannot wrap or overlap and can rotate into a gap',()=>{
 const s=scripts[0][1],g={cargo:[],pending:[]};
 const b=new Script(s.slice(s.indexOf('const goods='),s.indexOf('profile.bank='))+
   s.slice(s.indexOf('const capBag='),s.indexOf('function restorePack('))+
   s.slice(s.indexOf('function moveLoot('),s.indexOf('function drawPack('))+
   ';({takeCargo,used,moveLoot})').runInNewContext({g,randomArt:q=>q,arms:Array(26).fill({name:"test"})});
 b.takeCargo(0,60);b.takeCargo(6,1,10);b.takeCargo(6,1,11);
 assert.equal(b.used(),10);
 assert.equal(g.cargo.length,3);
 const bag=g.cargo[0];
 assert.equal(b.moveLoot(bag,6,false),false);
 assert.equal(b.moveLoot(bag,2,true),false);
 assert.equal(b.moveLoot(bag,6,true),true);
 assert.equal(b.moveLoot(bag,20,true),false);
 assert.equal(bag.pos,6);
});

test('background time is excluded, midnight resets, rewards pay once, and chest prices are enforced',()=>{
 const document={hidden:false};
 const src=scripts[0][1],profile={pieces:{},bank:{coins:70,diamonds:18}},arms=[0,1,2,3].map(id=>({id}));
 let now=new Date(2026,1,1,22).getTime();
 class Clock extends Date{constructor(t=now){super(t)}static now(){return now}}
 const api=new Script(src.slice(src.indexOf('function pieces(id)'),src.indexOf('function chestPic('))+
  ';({claim,openChest,chestTier,tickShop,daily,totalPieces})').runInNewContext({
  Date:Clock,profile,arms,rarityOf:id=>id,document,save(){},$:id=>id==='market'?{classList:{toggle(){}}}:null});
 assert.equal(api.claim(0),false);
 now+=30000;document.hidden=true;api.tickShop();
 now+=300000;api.tickShop();
 now+=300000;document.hidden=false;api.tickShop();
 assert.equal(api.daily().ms,30000);
 assert.equal(api.claim(0),false);
 now+=30000;api.tickShop();
 assert.equal(api.daily().ms,60000);
 assert.ok(api.claim(0));assert.equal(api.claim(0),false);
 assert.ok(api.openChest(false));assert.ok(api.openChest(true));
 assert.equal(api.openChest(false),null);assert.equal(api.openChest(true),null);
 assert.equal(api.totalPieces(),11);
 for(const rare of [false,true]){
  const bins=[0,0,0,0];
  for(let i=0;i<100;i++)bins[api.chestTier(rare,i/100)]++;
  assert.deepEqual(bins,rare?[42,32,20,6]:[65,25,9,1]);
 }
 now=new Date(2026,1,2,0,0,12).getTime();api.tickShop();
 assert.equal(api.daily().ms,12000);assert.equal(api.claim(0),false);
});

test('the offline document stays lightweight and embeds distinct vector characters for each encounter',()=>{
  assert.ok(Buffer.byteLength(html,'utf8')<650*1024,'embedded artwork should not block slow connections');
  const assets=JSON.parse(scripts[0][1].match(/const sheet=(\{[^}]+\})/)[1]);
  const names=['scout','medic','cat','walker','runner','maul','herb','flash','ram','shell','mint','lord'];
  assert.equal(new Set(names.map(n=>assets[n])).size,names.length);
  for(const name of names){
    assert.match(assets[name],/^data:image\/svg\+xml;base64,/);
    const svg=Buffer.from(assets[name].split(',')[1],'base64').toString();
    assert.match(svg,/viewBox="0 0 120 150"/);
    assert.ok(svg.endsWith('</svg>'));
    assert.doesNotMatch(svg,/<image|<script|href=/);
  }
  assert.ok(html.includes(Buffer.from(assets.scout.split(',')[1],'base64').toString().split('150">')[1].replace('</svg>','')));
});

test('every third depleted rescue crate grants two matching pieces only once',()=>{
 const s=scripts[0][1],g={t:2},drops=[];
 const finish=new Script(s.slice(s.indexOf('function finishSearch('),s.indexOf('function crateLight('))+';finishSearch').runInNewContext({
  g,arms:[{name:'test'}],hues:['green'],randomArt:()=>0,chestTier:()=>0,takeCargo:(...args)=>{drops.push(args);return 2}
 });
 finish({done:false});
 for(let i=1;i<=6;i++){
  const box={done:true};finish(box);finish(box);
  assert.equal(g.clearedBoxes,i);assert.equal(drops.length,Math.floor(i/3))
 }
 assert.deepEqual(drops,[[4,2,0],[4,2,0]]);
});

test('rescue lobby keeps the five navigation tabs and removes night defence',()=>{
  const menu=html.split('<nav id="dock">')[1].split('</nav>')[0];
  assert.deepEqual([...menu.matchAll(/id="(\w+)"/g)].map(m=>m[1]),['market','gear','battle','collection','logbook']);
  assert.doesNotMatch(html,/守夜|watchNext|id="watch"|resumeWatch|sendWave\(/);
  assert.match(html,/\$\('play'\)\.onclick=rescueEntry/);
});

test('journal scrolls its contents separately from the close button',()=>{
  assert.match(html,/#panel\.journal\{[^}]*flex-direction:column/);
  assert.match(html,/\.journalBody\{[^}]*overflow-y:auto/);
  assert.match(html,/\.stamps,\.journalRow\{/);
  assert.match(html,/搜救档案','<div class="journalBody">.*<\/div>',\[\['关闭档案',menu,'primary'/);
});

test('station selection survives browsing the shop and collection and respects locks and saved runs',()=>{
 const src=scripts[0][1],nodes={},profile={frontier:8,bank:{coins:160,diamonds:2},fund:12};
 const $=id=>nodes[id]??={firstElementChild:{setAttribute(){}},style:{setProperty(){}},setAttribute(){},classList:{toggle(){}},children:[],parentElement:{}};
 let saved=null;
 const api=new Script('let chapter=1;'+src.slice(src.indexOf('const crew='),src.indexOf('function chooseCrew('))+src.slice(src.indexOf('function dashboard('),src.indexOf("$('prevSite').onclick"))+
  src.slice(src.indexOf('function rescueEntry('),src.indexOf('function stash('))+
  ';({showStation,browseStation,dashboard,rescueEntry,current:()=>chapter})').runInNewContext({
   surveyTrack:()=>"",$,profile,g:null,sector:n=>Math.floor((n-1)/6),stations:Array.from({length:6},(_,i)=>['站'+i]),
   clamp:(n,l,h)=>Math.max(l,Math.min(n,h)),savedTrail:()=>saved,loadout:()=>{},arms:[{name:'测试'}],
   timeStr:()=>'',resumeTrail(){},menu(){},modal:mode=>{$('test').mode=mode}
  });
 api.showStation(99);assert.equal($('nextSite').disabled,true);
 api.showStation(7);api.dashboard('shop');api.dashboard('loadout');api.dashboard('home');
 assert.match($('stationName').textContent,/第 7 关 · 站0/);
 assert.equal($('money').textContent,160);
 api.showStation(0);assert.equal($('prevSite').disabled,true);
 const names=['逃离深山老宅','逃离寂静医院','逃离大昌一中','逃离幽灵古堡'];
 for(let n=1;n<=4;n++){
  api.showStation(n);
  assert.equal($('stationName').textContent,'第'+'一二三四'[n-1]+'章 · '+names[n-1]);
 }
 profile.frontier=2;api.showStation(2);
 for(const [n,note] of [[3,'请在第2章解救幸存者'],[4,'请先解锁上一章']]){
  api.browseStation(n);
  assert.ok($('stationName').textContent.endsWith(names[n-1]));
  assert.equal($('lockNote').textContent,note);
  assert.equal($('play').disabled,true);
  assert.equal(api.current(),2);
  assert.equal(profile.frontier,2);
 }
 api.browseStation(2);assert.equal($('play').disabled,false);
 saved={weapon:0};api.showStation(2);api.rescueEntry();
 assert.equal($('test').mode,'savedTrail');
});

function supplyEconomy(){
 const profile={pieces:{},camp:{bed:0,lab:0,grid:0,kennel:0},fund:0,bank:{coins:0,diamonds:0}};
 const arms=Array.from({length:16},(_,id)=>({id,name:'tool'+id}));
 const src=scripts[0][1];
 const api=new Script(src.slice(src.indexOf('function pieces(id)'),src.indexOf('function chestPic('))+
 ';({produce,collectStock,stock,cycleMs,assortment,daily,buyOffer,rotateOffers,totalPieces,pieces})').runInNewContext({
  profile,arms,rarityOf:id=>id%4,bases:[['bed'],['lab'],['grid'],['kennel']],save(){},document:{hidden:false}
 });
 return {profile,...api}
}

test('facility stores cap at five batches, preserve partial work, gate companion and pay once',()=>{
 const a=supplyEconomy(),p=a.profile;
 a.produce(90000);a.collectStock();
 assert.equal(p.bank.coins,15);assert.equal(a.stock()[0],.5);
 p.camp.bed=1;
 assert.equal(a.cycleMs(0),48000);
 a.produce(24000);a.collectStock();assert.equal(p.bank.coins,30);
 a.produce(3600000);a.collectStock();
 assert.equal(p.bank.coins,105);assert.equal(p.bank.diamonds,5);assert.equal(p.fund,10);
 assert.equal(a.totalPieces(),0);assert.equal(a.collectStock().length,0);
 p.reunions=1;a.produce(180000);a.collectStock();assert.equal(a.totalPieces(),1);
});

test('shop enforces funds, daily limits, individual fragments, one timed swap and day rollover',()=>{
 const a=supplyEconomy(),d=a.daily(),offers=a.assortment(d);
 assert.equal(new Set(offers.map(o=>o.id)).size,5);
 assert.equal(a.buyOffer(d,0),false);
 assert.equal(a.buyOffer(d,-1),true);assert.equal(a.buyOffer(d,-1),false);
 assert.equal(a.buyOffer(d,0),true);assert.equal(a.pieces(offers[0].id),2);
 assert.equal(a.totalPieces(),2);assert.equal(a.profile.bank.coins,0);
 a.profile.bank.coins=200;
 assert.equal(a.buyOffer(d,0),false);assert.equal(a.rotateOffers(d),false);
 d.ms=600000;assert.equal(a.rotateOffers(d),true);assert.equal(a.rotateOffers(d),false);
 assert.equal(a.buyOffer(d,-1),false);assert.notEqual(d.offers[0].id,offers[0].id);
 d.key='yesterday';assert.equal(a.buyOffer(d,1),false);
 assert.equal(a.buyOffer(a.daily(),-1),true);
});

test('lobby wallet starts at the browser edge and shares its bottom with the shop',()=>{
 const css=html.split('</style>')[0];
 assert.match(css,/main\{--lobby-inset:0px\}/);
 assert.match(css,/display-mode:fullscreen.*--lobby-inset:var\(--safe-t\)/);
 assert.doesNotMatch(css,/#home\{top:var\(--safe-t\)/);
 for(const rule of ['.wallet{height:', '#overlay.lobby{top:', '#expedition{position:absolute;inset:']){
  assert.ok(css.includes(rule+'calc(var(--lobby-inset) + var(--wallet))'));
 }
});

test('exploration is per stage, requires emptying unique boxes and pays each milestone once',()=>{
 const src=scripts[0][1],profile={bank:{coins:0,diamonds:0},weapon:1},drops=[];
 const {survey,surveyScore,logBox,redeemSurvey}=new Script(
  src.slice(src.indexOf('const milePrizes='),src.indexOf('function surveyTrack('))+
  ';({survey,surveyScore,logBox,redeemSurvey})').runInNewContext({
   profile,arms:[{}, {name:'test'}],grant:(id,n)=>drops.push([id,n]),save(){}
  });
 const run={level:1},box={kind:'box',done:true,f:0,x:22};
 assert.equal(logBox(run,{...box,done:false}),false);
 assert.equal(logBox(run,{...box,kind:'chest'}),false);
 for(let i=0;i<8;i++){
  const o={...box,f:Math.floor(i/2),x:22+i%2};
  assert.ok(logBox(run,o));assert.equal(logBox(run,{...o}),false);
  if(i===1)assert.equal(redeemSurvey(1,0),'');
 }
 assert.equal(surveyScore(survey(1)),80);
 assert.equal(surveyScore(survey(7)),0);
 assert.equal(redeemSurvey(1,2),'');
 survey(1).escaped=true;
 assert.equal(surveyScore(survey(1)),100);
 for(let i=0;i<3;i++){assert.ok(redeemSurvey(1,i));assert.equal(redeemSurvey(1,i),'')}
 assert.deepEqual(profile.bank,{coins:100,diamonds:10});assert.deepEqual(drops,[[1,5]]);
});

test('three sealed crates activate once, defeat loses the find, and extraction binds one weapon and discipline',()=>{
 const src=scripts[0][1],profile={},drops=[];
 const {wake,secure}=new Script(src.slice(src.indexOf('const keepsakes='),src.indexOf('function relicCard('))+
  ';({wake:wakeKeepsake,secure:secureKeepsake})').runInNewContext({
  profile,arms:[{name:'A'},{name:'B'}],grant:(id,n)=>drops.push([id,n])
 });
 const run=(tag,id=0)=>({arm:{id},tag,hp:55,max:100,damage:50,rate:1,circuit:0});
 for(const tag of [0,1,2]){
  let r=run(tag);
  r.circuit=2;assert.equal(wake(r),false);
  r.circuit=3;assert.equal(wake(r),true);
  const snapshot=JSON.stringify(r);
  r=JSON.parse(snapshot);assert.equal(wake(r),false);assert.equal(JSON.stringify(r),snapshot);
  assert.equal(r.max,tag===0?120:100);assert.equal(r.hp,tag===0?75:55);
  assert.ok(Math.abs(r.damage-(tag===1?56:50))<1e-6);assert.equal(r.rate,tag===2?.9:1);
  secure(r,false);assert.equal(wake(run(tag)),false);
  const win=run(tag);win.circuit=4;wake(win);secure(win,true);secure(win,true);
  assert.equal(wake(run(tag)),true);assert.equal(wake(run(tag,1)),false)
 }
 assert.deepEqual(drops,[[0,2],[0,2],[0,2]]);
});

test('relic volleys respect rooms, freeze and repeat only once per bolt',()=>{
 const src=scripts[0][1], tick=src.slice(src.indexOf('function tickRelics('),src.indexOf('function statusTick('));
 const foe=x=>({x,f:0,hp:100,stun:0}),a=foe(50),b=foe(75),blocked=foe(80);
 const g={foes:[a,b,blocked],x:0,fx:[]};
 const run=new Script(tick+';tickRelics').runInNewContext({g,Math:{...Math,max:Math.max,random:()=>0},abs:Math.abs,canTargetEnemy:e=>e!==blocked,shared:()=>true,targetRange:e=>e.x,floor:()=>0,burst(){},hit(e,n){e.hp-=n}});
 const cast={x:50,f:0,wait:0,count:3,dmg:5,point:0,lv:10,range:350};
 g.casts=[{...cast,wood:true}];
 for(let i=0;i<3;i++)run(.28);
 assert.deepEqual([a.hp,b.hp,a.stun,b.chill,blocked.hp],[90,95,2,2,100]);
 g.casts=[{...cast,count:2}];
 for(let i=0;i<5;i++)run(.33);
 assert.deepEqual([a.hp,b.hp,blocked.hp,g.casts.length],[70,75,100,0]);
});

test('five coin marks amplify damage by 30 percent until expiry',()=>{
 const src=scripts[0][1],g={t:1},e={hp:100,coins:5,coinUntil:3};
 const hit=new Script(src.slice(src.indexOf('function hit(e,n)'),src.indexOf('function burst(x,f,color'))+';hit').runInNewContext({g});
 hit(e,10);assert.equal(e.hp,87);g.t=3;hit(e,10);assert.equal(e.hp,77)
});

test('three independent secondary timers preserve primary weapon and skip dead targets',()=>{
 const src=scripts[0][1],g={side:{id:1,fire:0,level:0},reserves:[{id:2,fire:1,level:0},{id:3,fire:0,level:0}],arm:{id:0},fire:.6,x:0,rate:1,damage:10};
 const fired=[],one=()=>1;
 const tick=new Script(src.slice(src.indexOf('function sideTeam('),src.indexOf('function sidePick('))+';sideShot').runInNewContext({g,arms:[0,1,2,3].map(id=>({id})),mastery:one,isBlade:()=>false,powerOf:one,artRate:one,reach:one,abs:Math.abs,shoot(group){fired.push([g.arm.id,group.length]);group[0].hp--;g.fire=2}});
 tick(.1,[{x:0,hp:1},{x:0,hp:2}]);
 assert.deepEqual(fired,[[1,2],[3,1]]);
 assert.equal(g.reserves[0].fire,.9);
 assert.equal(g.arm.id,0);assert.equal(g.fire,.6);assert.equal(g.damage,10);
});

test('overlapping poison pools give warning, respect walls, expire and never stack',()=>{
 const src=scripts[0][1],g={t:0,x:0,f:0,acid:[0,1,2].map(x=>({x,f:0,start:0}))};
 let hits=0,open=false;
 const tick=new Script(src.slice(src.indexOf('function acidTick('),src.indexOf('function battle(dt)'))+';acidTick').runInNewContext({g,abs:Math.abs,shared:()=>open,takeHit(){hits++},toast(){}});
 for(const t of [.5,1,2,2.5,3,5]){g.t=t;open=t!==1;tick()}
 assert.equal(hits,2);assert.equal(g.acid.length,0)
});

test('gold exchange rejects insufficient balances and debits once',()=>{
 const src=scripts[0][1],bank={diamonds:45,coins:20};
 const buy=new Script(src.slice(src.indexOf('const goldPacks='),src.indexOf('function shop(receipt'))+';exchangeGold').runInNewContext({});
 assert.ok(buy(bank,1));assert.equal(buy(bank,1),false);
 assert.deepEqual(bank,{diamonds:0,coins:520})
});

test('rescue waits for game time, survives leaving the station and requires a safe return',()=>{
 const src=scripts[0][1],g={returning:true,batteries:9,rescue:2,hp:1,f:3,x:10,exitX:10,t:50};
 let saves=0,open=false;
 const call=new Script(src.slice(src.indexOf('const rescueWait='),src.indexOf('function shiftTick('))+';callRescue').runInNewContext({g,NEED:9,abs:Math.abs,shared:()=>open,remember(){saves++},toast(){},tone(){}});
 assert.equal(call(),false);assert.equal(saves,0);
 open=true;assert.equal(call(),false);assert.equal(g.arrival,71);
 g.t=70.99;assert.equal(call(),false);
 g.t=71;g.f=2;assert.equal(call(),false);
 g.f=3;g.climb=true;assert.equal(call(),false);
 g.climb=false;assert.equal(call(),true);assert.equal(saves,1);
});

test('quick pack prefers higher rarity and keeps overflow intact',()=>{
 const src=scripts[0][1],g={pending:[{k:1,n:5},{k:2,n:3}],cargo:[]};
 const pack=new Script(src.slice(src.indexOf('function packWaiting('),src.indexOf('function drawPack('))+';packWaiting').runInNewContext({g,byQuality:(a,b)=>b.k-a.k,capBag:()=>1,packSync(){},fillSlots(list,k,n){if(list.length)return n;list.push(k);return n-2}});
 assert.equal(pack(),2);assert.deepEqual(g.cargo,[2]);assert.deepEqual(g.pending.map(o=>o.n),[5,1]);assert.equal(pack(),0);
});

test('damage labels merge bursts after mitigation without changing health or leaking off-floor hits',()=>{
 const src=scripts[0][1],g={fx:[],f:2,t:1},e={hp:100,f:2,x:5,armor:2};
 const hit=new Script(src.slice(src.indexOf('function hit(e,n)'),src.indexOf('function burst(x,f,color'))+';hit').runInNewContext({g});
 hit(e,10);hit(e,2);assert.equal(e.hp,93.5);assert.equal(g.fx.length,1);assert.equal(g.fx[0].amount,6.5);
 g.fx[0].ttl=.3;hit(e,1);assert.equal(g.fx.length,2);
 e.f=3;hit(e,1);assert.equal(g.fx.length,2);
 for(let i=0;i<24;i++)hit({hp:10,f:2,x:i},1);
 assert.equal(g.fx.length,16)
});

test('rescue aircraft descends to the beacon and stays after the countdown',()=>{
 const src=scripts[0][1],path=new Script(src.slice(src.indexOf('function approach(seconds)'),src.indexOf('function airRescue('))+';approach').runInNewContext({});
 assert.ok(path(5).dx>path(2).dx);assert.ok(path(2).lift>0);assert.equal(path(5).dust,0);
 for(const t of [0,-5])assert.deepEqual({...path(t)},{dx:0,lift:0,dust:1})
});

test('save status recovers independently for profile and archive writes',()=>{
 const src=scripts[0][1],failed=new Set(),stored=new Map();
 const profile={fund:42},book={marks:3};
 const code=slots+src.slice(src.indexOf('let persistent=true'),src.indexOf('let audio,bgmClock'))+'\n'+src.slice(src.indexOf('function storeBook()'),src.indexOf('function timeStr('))+'\n({save,storeBook,status:()=>persistent})';
 const api=new Script(code).runInNewContext({profile,book,localStorage:{getItem:k=>stored.get(k),setItem(k,v){if(failed.has(k.slice(7)))throw Error('storage unavailable');stored.set(k,v)}}});
 failed.add('snow-7-v1');assert.equal(api.save(),false);assert.equal(api.status(),false);
 assert.equal(api.storeBook(),true);assert.equal(api.status(),false);
 failed.delete('snow-7-v1');assert.equal(api.save(),true);assert.equal(api.status(),true);
 failed.add('snow-echo-13');assert.equal(api.storeBook(),false);assert.equal(api.save(),true);assert.equal(api.status(),false);
 failed.clear();assert.equal(api.storeBook(),true);assert.equal(api.status(),true);
 assert.deepEqual(JSON.parse(stored.get('phase3:snow-7-v1')),profile);assert.deepEqual(JSON.parse(stored.get('phase3:snow-echo-13')),book);
});


test('failed trail autosave warns the player and retries without changing the previous checkpoint',()=>{
 const src=scripts[0][1],g={arm:{id:'test'},items:[],hp:10,t:40},messages=[];
 let fail=true,stored='previous checkpoint';
 const remember=new Script(slots+src.slice(src.indexOf("const runKey='snowline-trail-17'"),src.indexOf('function savedTrail()'))+';remember').runInNewContext({g,state:'run',toast:m=>messages.push(m),localStorage:{getItem:()=>stored,setItem(k,v){if(fail)throw Error('storage unavailable');stored=v}}});
 assert.equal(remember(),false);assert.equal(g.autoTime,70);assert.equal(stored,'previous checkpoint');assert.match(messages[0],/保存失败/);
 fail=false;g.t=70;assert.equal(remember(),true);assert.equal(g.autoTime,85);assert.equal(JSON.parse(stored).weapon,'test');assert.equal(messages.length,1);
});

test('all 13 relics use unique scalable silhouettes in the inventory and battle',()=>{
 const src=scripts[0][1];
 const art=new Script(src.slice(src.indexOf('function inkArt('),src.indexOf('function paintIcon('))+';({inkArt,gunPic})').runInNewContext({});
 const ids=[0,19,12,15,26,22,25,21,7,23,10,20,24],icons=ids.map(i=>art.gunPic(i));
 assert.equal(new Set(icons).size,13);
 for(const [id,svg] of icons.entries()){
  assert.ok(svg.includes(art.inkArt(ids[id])));
  assert.match(svg,/viewBox="0 0 64 64"/);
  assert.doesNotMatch(svg,/NaN|undefined|crispEdges/);
 }
 assert.match(src,/art\['arm'\+a.id\]=inkArt\(a.id\)/);
 assert.match(src,/paintIcon\('arm'\+g.arm.id/);
 assert.match(src,/paintIcon\('arm'\+a.id/)
});

test('side relics reselect nearest living target after preceding knockback',()=>{
 const src=scripts[0][1],g={side:{id:1,fire:0,level:0},reserves:[{id:2,fire:0,level:0}],arm:{id:0},fire:.6,x:0,rate:1,damage:10};
 const near={x:5,hp:10},other={x:10,hp:10},fired=[],one=()=>1;
 const tick=new Script(src.slice(src.indexOf('function sideTeam('),src.indexOf('function sidePick('))+';sideShot').runInNewContext({g,arms:[0,1,2].map(id=>({id})),mastery:one,isBlade:()=>false,powerOf:one,artRate:one,reach:()=>g.arm.id===1?30:15,abs:Math.abs,shoot(group){fired.push([g.arm.id,group[0].x]);if(g.arm.id===1)near.x=40;g.fire=2},shootElsewhere(){}});
 tick(.1,[near,other]);
 assert.deepEqual(fired,[[1,5],[2,10]]);
 assert.equal(g.arm.id,0);assert.equal(g.fire,.6);
});

test('six station themes render on every floor without leaking transforms',()=>{
 const src=scripts[0][1],shapes=new Set();
 let depth=0;
 const ctx=new Proxy({save(){depth++},restore(){assert.ok(depth>0);depth--}},{
  get(target,key){return target[key]??(()=>{})}
 });
 const api=new Script(src.slice(src.indexOf('function inkShape('),src.indexOf('const outdoors='))+';room').runInNewContext({
  ctx,Path2D:class{constructor(d){shapes.add(d)}},floor:f=>380-96*f,stations:Array(6).fill(['','#ffffff']),
  line(){},disc(){},shade(){},glow(){},label(){},box(){},g:{get zone(){return zone}}
 });
 let zone;const themes=new Set();
 for(zone=0;zone<6;zone++){
  shapes.clear();
  for(let f=0;f<4;f++){api(f);assert.equal(depth,0)}
  themes.add([...shapes].join('|'))
 }
 assert.equal(themes.size,6)
});

test('crew choices persist distinct starting weapons and portraits, with a safe legacy default',()=>{
 const src=scripts[0][1],profile={};let writes=0;
 const api=new Script(src.slice(src.indexOf('const crew='),src.indexOf('function crewMenu('))+';({crew,crewIndex,chooseCrew,likeness,crewBonus})').runInNewContext({profile,save(){writes++}});
 const weapons=[0,19,12,15,26,22,25,21,23,24];
 assert.equal(api.crew.length,10);
 assert.equal(new Set(weapons.map((_,i)=>api.likeness(i))).size,10);
 weapons.forEach((id,i)=>{
  api.chooseCrew(i);assert.equal(profile.hero,i);assert.equal(profile.weapon,id);
  const run={hero:i,arm:{id},hp:100,max:100,energy:0,shield:0,reach:0};
  api.crewBonus(run);
  assert.equal(run.max,i===3?125:100);assert.equal(run.hp,run.max);
  assert.equal(run.shield,i===0?1:0);assert.equal(run.reach,i===4?16:0);assert.equal(run.energy,i===5?3:0)
 });
 assert.equal(writes,10);assert.equal(api.crewIndex(undefined),0);assert.equal(api.crewIndex(99),0)
});

test('compact shelves keep all 27 items reachable and clamp stale page selections',()=>{
 const src=scripts[0][1];
 const page=new Script(src.slice(src.indexOf('function shelfPage('),src.indexOf('function pager('))+';shelfPage').runInNewContext({});
 for(const n of [0,1,12,13,23,24,27]){
  const list=Array.from({length:n},(_,i)=>i),last=page(list,9);
  assert.equal(last.index,Math.max(0,Math.ceil(n/12)-1));
  assert.equal(page(list,-1).index,0);
  const all=[];
  for(let i=0;i<last.pages;i++){
   const {items}=page(list,i);assert.ok(items.length<=12);all.push(...items)
  }
  assert.deepEqual(all,list)
 }
});

test('reference roster, character starters, loot tiers and legacy inventories stay consistent',()=>{
 const src=scripts[0][1],part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
 const api=new Script(part('const crew=','function chooseCrew(')+part('const catalog=','profile.pieces??=')+
  part('function rarityOf(','function artTile(')+part('function migrateTrail(','function savedTrail(')+
  part('function randomArt(','// Store progress')+';({crew,catalog,arms,updateInventory,migrateTrail,randomArt,rarityOf})').runInNewContext({});
 const names='手枪 金钱剑 斩妖刀 昊天镜 霰弹枪 录像带 十字架 神乐铃 焰炎镯 木雕像 堕落圣杯 铜钱面罩 如来神掌'.split(' ');
 assert.deepEqual(Array.from(api.catalog,a=>a.name),names);
 assert.deepEqual(Array.from(api.catalog,a=>api.rarityOf(a.id)),[0,0,0,1,1,1,2,2,2,2,2,1,3]);
 for(const [,id] of api.crew)assert.ok(api.arms[id]);
 for(let i=0;i<100;i++)assert.equal(api.rarityOf(api.randomArt(i%4)),i%4);
 const p={hero:1,weapon:3,pieces:{19:3,3:7,14:2},shopDay:{offers:[2,3,4,5,16].map(id=>({id,sold:true}))}};
 api.updateInventory(p);api.updateInventory(p);
 assert.equal(p.weapon,19);assert.equal(p.pieces[19],10);assert.equal(p.pieces[26],2);
 assert.equal(new Set(p.shopDay.offers.map(o=>o.id)).size,5);
 assert.ok(p.shopDay.offers.every(o=>api.arms[o.id]&&o.sold));
 const d=api.migrateTrail({hero:2,weapon:1,side:{id:12},reserves:[{id:6}],cargo:[{id:3}],pending:[{id:14}],hp:70});
 assert.equal(d.weapon,12);assert.notEqual(d.side.id,12);assert.equal(d.reserves[0].id,20);
 assert.equal(d.cargo[0].id,19);assert.equal(d.pending[0].id,26);assert.equal(d.hp,70)
});

test('collection badges reflect the fragment threshold, cap and lock state',()=>{
 const src=scripts[0][1];
 const render=new Script(src.slice(src.indexOf('function artTile('),src.indexOf('function shelfPage('))+';artTile');
 function tile(level,count,owned=true){
  return render.runInNewContext({unlocked:()=>owned,levelOf:()=>level,artCost:()=>5,forgeCosts:{8:60},pieces:()=>count,profile:{weapon:0},rarityOf:()=>3,gunPic:()=>'',schools:['火'],elements:()=>0})({id:24,name:'如来神掌'})
 }
 assert.match(tile(1,4),/fragmentMark.*4\/5/);
 assert.doesNotMatch(tile(1,4),/class="rise"/);
 assert.match(tile(1,5),/class="rise"/);
 assert.match(tile(0,59,false),/locked.*59\/60/);
 assert.doesNotMatch(tile(20,100),/fragmentMark|class="rise"/);
});

function bladeFixture(id){
 const src=scripts[0][1],noop=()=>{};
 const g={x:100,f:0,t:1,arm:{id},hero:0,damage:20,rate:1,shots:0,charge:0,crit:0,energy:0,point:0,cuts:[],foes:[],doors:[{hp:0}]};
 const api=new Script(src.slice(src.indexOf('function coinOrbit('),src.indexOf('function slashArt('))+';({coinOrbit,bladeAttack,cutTick})')
 .runInNewContext({g,abs:Math.abs,levelOf:()=>1,reach:()=>62,hit:(e,n)=>e.hp-=n,castLink:noop,burst:noop,tone:noop,heal:noop,floor:()=>100,shared:()=>true,blocked:(f,x,to)=>to});
 const enemy=(x,f=0)=>({x,f,hp:100,stun:0});
 g.foes=[enemy(140),enemy(60),enemy(170),enemy(135,1)];
 return {g,...api,hp:()=>g.foes.map(e=>e.hp)}
}

test('coin sword keeps orbiting without targets and strikes only on the matching half turn',()=>{
 const {g,coinOrbit,hp}=bladeFixture(19);
 coinOrbit(g,.1,[]);
 assert.ok(g.turn>0);
 coinOrbit(g,.3,g.foes);
 assert.deepEqual(hp(),[100,100,100,100]);
 coinOrbit(g,.12,g.foes);
 assert.deepEqual(hp(),[100,80,100,100]);
 coinOrbit(g,.5,g.foes);
 assert.deepEqual(hp(),[80,80,100,100]);
 g.spec=true;
 coinOrbit(g,.5,g.foes);
 assert.deepEqual(hp(),[60,60,100,100]);
 assert.equal(g.foes[0].coins,2)
});

test('forward slash sweeps once, respects floors and delays the hero follow-up',()=>{
 const {g,bladeAttack,cutTick,hp}=bladeFixture(12);
 g.hero=2;g.shots=2;g.spec=true;
 bladeAttack(g.foes);
 const tick=dt=>g.cuts.forEach(q=>cutTick(q,dt));
 tick(.01);assert.deepEqual(hp(),[100,100,100,100]);
 tick(.05);assert.deepEqual(hp(),[60,100,60,100]);
 tick(.06);tick(.06);tick(.04);
 assert.deepEqual(hp(),[46,100,46,100]);
 g.cuts=[];g.hero=0;bladeAttack([g.foes[1]]);tick(.1);
 assert.deepEqual(hp(),[46,80,46,100])
});


test('movement aliases remain active until both physical keys are released', () => {
  const src = scripts[0][1];
  const start = src.indexOf('function input(e,on){');
  const end = src.indexOf('window.onkeydown=', start);
  assert.ok(start >= 0 && end > start);
  const run = new Script('let state="run",held={};\n' + src.slice(start,end) +
    '\n({input, read:()=>[!!held.left,!!held.right], reset:()=>{held={}}})').runInNewContext({});
  const send = (code,on) => run.input({code,repeat:false,preventDefault(){}},on);
  for (const [keys, direction] of [[['KeyA','ArrowLeft'],0],[['KeyD','ArrowRight'],1]]) {
    for (const order of [keys,[...keys].reverse()]) {
      send(order[0],true); send(order[1],true);
      send(order[0],false);
      assert.equal(run.read()[direction],true);
      send(order[1],false);
      assert.equal(run.read()[direction],false);
    }
    send(keys[0],true); run.reset();
    send(keys[1],true); send(keys[1],false);
    assert.equal(run.read()[direction],false);
  }
});

test('R001: NPC ignores damage and Q008 cannot complete from use or complete',()=>{
 const src=scripts[0][1],o={kind:'npc',f:2,x:80,hp:1};
 const g={f:2,x:80,rescue:0,items:[o],doors:[,,{x:200}]};
 const api=new Script(src.slice(src.indexOf('function use(o)'),src.indexOf('function damagePop('))+';({hit,use,complete})').runInNewContext({
  g,state:'run',shared:()=>true,behindVault:()=>false,abs:Math.abs,interact:null,tone(){},heal(){},toast(){}
 });
 api.hit(o,1000);assert.equal(o.hp,1);
 g.x=1;api.use(o);assert.equal(g.rescue,0);
 g.x=80;api.use(o);api.use(o);api.complete(o);assert.equal(g.rescue,0);assert.equal(o.done,undefined);
 assert.equal(g.reinforce,undefined);
 assert.doesNotMatch(src,/insideCircle|rescueZone|protection\(o\)|回到绿区|保护中|g\.rescuing=g\.items/);
 assert.ok(src.includes("!['npc','up','down'].includes(o.kind)"));
});
test('phase3: legacy values survive writes, empty checkpoints and readback errors',()=>{
 const m=new Map(),api=new Script(slots+';({readSlot,writeSlot})').runInNewContext({localStorage:{
 getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v==='bad'?'partial':v)}});
 for(const k of ['snowline-trail-17','snow-7-v1','snow-echo-13']){
  m.set(k,'{"npc":2,"unknown":1}');assert.equal(api.readSlot(k),m.get(k));
  api.writeSlot(k,'');assert.equal(api.readSlot(k),'');
  assert.throws(()=>api.writeSlot(k,'bad'),/mismatch/);
  assert.equal(m.get(k),'{"npc":2,"unknown":1}');
 }
});
test('scene delta limits resume spikes and input release clears touch and keys',()=>{
 const src=scripts[0][1],ctx={prev:0,clamp:(x,a,b)=>Math.max(a,Math.min(x,b)),held:{a:true},finger:4,axis:1,stick:{hidden:false}};
 const api=new Script(src.slice(src.indexOf('function sceneDelta'),src.indexOf('function frame(ms)'))+src.slice(src.indexOf('function releaseInput'),src.indexOf('function stair(sign)'))+';({sceneDelta,releaseInput})').runInNewContext(ctx);
 assert.equal(api.sceneDelta(1000),.22);assert.equal(api.sceneDelta(1010),.01);
 api.releaseInput();assert.equal(ctx.axis,0);assert.equal(ctx.finger,null);assert.equal(ctx.stick.hidden,true);assert.equal(Object.keys(ctx.held).length,0);
});
for(const key of ['snow-7-v1','snow-echo-13','snowline-trail-17']){
 test(key+' missing, empty, damaged, quota, denied write and recovery',()=>{
  const m=new Map(),slot='phase3:'+key;
  let failure;
  const api=new Script(slots+';({readSlot,writeSlot})').runInNewContext({localStorage:{
   getItem:k=>m.get(k)??null,setItem(k,v){if(failure&&k===slot)throw Error(failure);m.set(k,v)}
  }});
  assert.equal(api.readSlot(key),null);
  for(const raw of ['','{','null','[]']){
   m.set(key,raw);assert.equal(api.readSlot(key),raw===''?'':null);assert.equal(m.get(key),raw)
  }
  const old='{"custom":8,"items":[{"unknown":3}]}';
  m.set(key,old);assert.equal(api.readSlot(key),old);
  api.writeSlot(key,'{"v":1}');
  for(failure of ['QuotaExceededError','SecurityError']){
   assert.throws(()=>api.writeSlot(key,'{"v":2}'),new RegExp(failure));
   assert.equal(api.readSlot(key),'{"v":1}')
  }
  failure=null;api.writeSlot(key,'{"v":2}');m.set(slot,'{');
  assert.equal(api.readSlot(key),'{"v":1}');
  api.writeSlot(key,'');assert.equal(m.get(slot+':damaged'),'{');
  assert.equal(api.readSlot(key),'');assert.equal(m.get(key),old)
 })
}
test('reset fails closed, retries, ignores legacy fallback and blocks stale writers',()=>{
 const data=new Map([['snow-7-v1','{"hero":2}'],['foreign','safe']]);
 let deny=true,reloads=0;
 const context={window:{},crypto:{randomUUID:()=>String(reloads+1)},location:{reload(){reloads++}},
 localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem(k){if(deny)throw Error('denied');data.delete(k)}}};
 const open=()=>new Script(slots+';({readSlot,writeSlot,resetTestProgress})').runInNewContext({...context});
 const a=open(),stale=open();
 assert.throws(()=>a.resetTestProgress(),/denied/);
 assert.equal(reloads,0);assert.equal(open().readSlot('snow-7-v1'),null);
 deny=false;a.resetTestProgress();assert.equal(reloads,1);
 assert.throws(()=>stale.writeSlot('snow-7-v1','{}'),/reload/);
 data.set('snow-7-v1','{"hero":3}');
 assert.equal(open().readSlot('snow-7-v1'),null);
 assert.equal(data.get('foreign'),'safe');
});

test('F012 roster distinguishes chapter locks from unknown personal records',()=>{
 const src=scripts[0][1];
 const view=new Script(src.slice(src.indexOf('const guideTitles='),src.indexOf('const guideNames='))+
  src.slice(src.indexOf('function rosterView('),src.indexOf('function rosterHint('))+';rosterView').runInNewContext({});
 for(let n=1;n<=4;n++){
  const open=view(n,n),locked=view(n,n-1);
  assert.ok(open.title && open.title===locked.title);
  assert.ok(open.cards.length>=6 && open.cards.every(c=>c.kind==='unknown' && c.label==='待确认'));
  assert.ok(locked.cards.every(c=>c.kind==='sealed' && c.label==='未解锁'));
  open.cards[0].label='失踪中';
  assert.equal(view(n,n).cards[0].label,'待确认');
 }
});
