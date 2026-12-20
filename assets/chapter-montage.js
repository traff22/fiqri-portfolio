/* Chapter One V1.6 — actual video excerpts from published portfolio films.
   Source: the existing YouTube video IDs in Selected Work (+ event extras),
   mixed with four clips from the owner's own "Know More Bout Me" film served
   as plain <video> (assets/reel/about-*.mp4|webm). The first of those, his
   animated intro, always opens the chapter; the YouTube cut of the same film
   only comes up now and then.
   No photo-animation assets are used. The official IFrame API remains inside
   YouTube's player and its branding cannot be disabled in every browser. */
(()=>{"use strict";
const scene=document.getElementById("cinema-wrap");
const shell=scene?.querySelector(".showreel-shell");
const stage=shell?.querySelector(".showreel-montage");
// Satellite cards: request the sharpest real project poster with safe fallbacks.
for(const img of scene?.querySelectorAll(".float-reel-card__poster")||[]){
 const id=img.getAttribute("src")?.match(/\/vi\/([\w-]{11})\//)?.[1];
 if(!id)continue;
 const qualities=["maxresdefault","sddefault","hqdefault"];
 let index=0;
 const apply=()=>{img.src="https://i.ytimg.com/vi/"+id+"/"+qualities[index]+".jpg"};
 const fallback=()=>{if(index<qualities.length-1){index++;apply()}else img.hidden=true}; // no broken-image icon
 img.addEventListener("error",fallback);
 img.addEventListener("load",()=>{
  if(img.naturalWidth<600&&index<qualities.length-1)fallback();
 });
 apply();
}

const panels=stage?[...stage.querySelectorAll(".montage-stream")]:[];
const title=shell?.querySelector(".montage-title");
const clock=shell?.querySelector(".montage-timestamp");
const bar=shell?.querySelector(".montage-progress");
const skip=shell?.querySelector(".montage-skip");
const skipText=skip?.querySelector("span");
const pauseButton=shell?.querySelector(".montage-pause");
const pauseText=pauseButton?.querySelector("span");
if(!scene||!stage||panels.length!==2||!title||!clock||!bar||!skip)return;

const ID=/^[A-Za-z0-9_-]{11}$/;
const OPENING_VIDEO_ID="hEhRkIbH-Pg";
const FIVE_SECONDS=5000, FADE_MS=580, REVEAL_TIMEOUT=11000;
const extraFilms=[
 {id:"ytYOsh3ZcWc",title:"Counter Trend: Speaker",category:"event",format:"event"},
 {id:"AH1l-VdQj1I",title:"Counter Trend: Talkshow",category:"event",format:"event"},
 {id:"Vk4Me3JrLng",title:"Heavenly Whisper: Tuhan Pengharapanku",category:"event",format:"landscape"}
];
const fromCards=[...document.querySelectorAll("#work .work-card[data-status='published']")].map(card=>{
 const media=card.querySelector(".work-media[data-youtube-id]");
 const id=media?.dataset.youtubeId||"";
 if(!ID.test(id))return null;
 const categories=(card.dataset.categories||"").split(/\s+/);
 // Chapter One uses cinematic widescreen footage only. Reels (even motion
 // projects cross-tagged as Reels) remain available in their gallery filter.
 if(card.dataset.format==="portrait"||categories.includes("reels"))return null;
 return {
  id,
  title:card.dataset.title||"Selected work",
  category:categories.includes("event")?"event":categories.includes("motion")?"motion":"longform",
  format:card.dataset.format||"landscape",
  earliest:Math.max(0,Number(media.dataset.youtubeStart)||0)
 };
}).filter(Boolean);
const catalog=[...new Map([...fromCards,...extraFilms].map(x=>[x.id,x])).values()]
 .filter(item=>item.format!=="portrait"&&item.category!=="reels");
// The sampler follows an intentional editorial order instead of shuffling projects.
// Portrait-only projects stay in the gallery because the sampler frame is widescreen.
const CURATED_SEQUENCE=[
 "c7GCJP2GcEE", // Cinematic Mancing
 "kEtoqcHMs1c", // Logistics 9: Product Showcase
 "c9wCgrjlUhk", // Age of Chaos
 "e4LDw8UeBVM", // Counter Trend
 "ydwCKwjdPHI", // Heavenly Whisper
 "X4biFwBPwRg", // Logistics 9: Yiwu Market Tour
 "a4KcABEH4XI", // IHSG The Movie
 "CNrT59yeqJo", // Podtrade: Suli
 "GPOzjdHp2xA"  // Talking Head: Matarakyat
];
// The owner's own clips (10 s each, no audio). They count as the Know More
// Bout Me film: same title, same YouTube id for the voxel monitor and the link.
const NATIVE=[
 {id:"about-1",category:"longform",intro:true},
 {id:"about-2",category:"motion"},
 {id:"about-3",category:"longform"},
 {id:"about-4",category:"longform"}
].map(c=>({...c,title:"Know More Bout Me (2024)",youtube:OPENING_VIDEO_ID,native:true,format:"landscape",earliest:0,
 src:"assets/reel/"+c.id+".mp4",webm:"assets/reel/"+c.id+".webm",poster:"assets/reel/"+c.id+".jpg"}));
const openingFilm=catalog.find(item=>item.id==="c7GCJP2GcEE")||NATIVE.find(c=>c.intro)||catalog.find(item=>item.id===OPENING_VIDEO_ID)||null;
const TOTAL=catalog.length+NATIVE.length;
if(!catalog.length)return;
stage.dataset.sourceCount=String(catalog.length);
stage.dataset.nativeCount=String(NATIVE.length);
stage.dataset.sourceFormat="landscape-only";
stage.dataset.sourceIds=catalog.map(item=>item.id).join(",");
stage.dataset.previewMode="original-video-embed";

const slots=panels.map(()=>({player:null,ready:false,request:null}));
const failed=new Set();
let visible=false,enabled=false,apiReady=false,apiLoading=false,blocked=false;
let activeIndex=-1,current=null,bag=[],lastId="",lastCategory="",openingPending=true;
let currentTimer=0,preloadTimer=0,watchdog=0,fadeTimer=0,clockRaf=0;
let timeStart=0,playhead=0,requestId=0,pendingPreload=null;
let userPaused=false; // the visitor pressed Pause (R-39: no endless motion without control)
let lastNative=false;
// one muted inline <video> per panel for the owner's own clips
const canWebm=document.createElement("video").canPlayType('video/webm; codecs="vp9"')!=="";
const nativeVideos=panels.map(panel=>{
 const v=document.createElement("video");
 v.className="montage-native";v.muted=true;v.playsInline=true;v.preload="auto";
 v.setAttribute("muted","");v.setAttribute("playsinline","");v.setAttribute("aria-hidden","true");
 panel.appendChild(v);return v;
});
const isNative=index=>panels[index].classList.contains("is-native");

function safe(fn){try{return fn()}catch(_){return undefined}}
// Tell the Chapter One blueprint which kind of film is on screen
// (motion | longform | event), or that no real footage is playing.
function announce(category,item){
 if(category)scene.dataset.activeCategory=category;
 else delete scene.dataset.activeCategory;
 // id/title let other scenes (the voxel room's monitor) show the same film.
 scene.dispatchEvent(new CustomEvent("fq:shot",{detail:{category:category||null,id:item?.youtube||item?.id||null,title:item?.title||null}}));
}
function clearTime(){
 clearTimeout(currentTimer);clearTimeout(preloadTimer);clearTimeout(watchdog);clearTimeout(fadeTimer);
 cancelAnimationFrame(clockRaf);clockRaf=0;
 currentTimer=preloadTimer=watchdog=fadeTimer=0;
}
function setProgress(ms){
 playhead=Math.max(0,Math.min(FIVE_SECONDS,ms));
 bar.style.setProperty("--segment-progress",(playhead/FIVE_SECONDS).toFixed(4));
 bar.setAttribute("aria-valuenow",String(Math.round(playhead/1000)));
 clock.textContent="00:"+String(Math.floor(playhead/1000)).padStart(2,"0")+" / 00:05";
}
function tick(now){
 if(!enabled||activeIndex<0)return;
 setProgress(now-timeStart);
 if(playhead>=FIVE_SECONDS){clockRaf=0;return}
 clockRaf=requestAnimationFrame(tick);
}
function reshuffle(){
 const candidates=[...catalog,...NATIVE].filter(item=>!failed.has(item.id));
 const byId=new Map(candidates.map(item=>[item.id,item]));
 const ordered=CURATED_SEQUENCE.map(id=>byId.get(id)).filter(Boolean);
 const used=new Set(ordered.map(item=>item.id));
 // Any additional published work follows the featured sequence in source order.
 bag=[...ordered,...candidates.filter(item=>!used.has(item.id))];
}
function pick(){
 // Open on the strongest featured widescreen project, then follow the curated edit.
 if(openingPending){
  openingPending=false;
  if(openingFilm&&!failed.has(openingFilm.id)){
   if(!bag.length)reshuffle();
   bag=bag.filter(item=>item.id!==openingFilm.id);
   lastId=openingFilm.id;lastCategory=openingFilm.category;lastNative=Boolean(openingFilm.native);
   return {...openingFilm,isOpening:true};
  }
 }
 if(!bag.length)reshuffle();
 if(!bag.length)return null;
 const result=bag.shift();
 lastId=result.id;lastCategory=result.category;lastNative=Boolean(result.native);
 return result;
}
function offsetFor(item,duration){
 if(item.isOpening)return 0;
 if(!Number.isFinite(duration)||duration<=10)return Math.max(0,item.earliest||0);
 const minimum=Math.min(duration-6,Math.max(2,item.earliest||0));
 const upper=Math.max(minimum,duration-6.25);
 return Math.round(minimum+Math.random()*(upper-minimum));
}
function safePause(index){
 nativeVideos[index]?.pause();
 const player=slots[index]?.player;
 if(player)safe(()=>{player.mute();player.pauseVideo()});
}
// Resume whatever the panel holds: the owner's clip or the YouTube player.
function resumePanel(index,req){
 if(req?.item?.native||(!req&&isNative(index))){
  nativeVideos[index].play().then(()=>{if(req)settle(index,req)}).catch(()=>{if(req)onFailure(index,"native resume blocked")});
 }else safe(()=>slots[index].player.playVideo());
}
function onFailure(index,error){
 const req=slots[index]?.request;
 if(!req)return;
 failed.add(req.item.id);
 if(pendingPreload?.index===index)pendingPreload=null;
 slots[index].request=null;
 if(req.mode==="activate"){
  clearTimeout(watchdog);
  if(failed.size>=TOTAL){
   enabled=false;
   title.textContent="Preview unavailable";
   clock.textContent="View selected work below";
   stage.dataset.playback="unavailable";
   announce(null);setBusy(false);
   skip.setAttribute("aria-label","Retry video previews");
   return;
  }
  if(enabled)nextVideo();
 }
}
// Next shows it is working while the following shot loads.
function setBusy(on){skip.classList.toggle("is-busy",on);skip.setAttribute("aria-busy",String(on))}
function show(index,req){
 if(!enabled||slots[index].request!==req||req.shown)return;
 setBusy(false);
 req.shown=true;req.mode="current";
 clearTimeout(watchdog);
 const previous=activeIndex;
 activeIndex=index;
 current=req.item;
 stage.dataset.playback="playing";
 stage.classList.add("is-playing");
 shell.classList.add("is-playing");
 if(skipText)skipText.textContent="Next";
 title.textContent=req.item.title;
 stage.dataset.currentId=req.item.id;
 stage.dataset.currentSource=req.item.native?"native":"youtube";
 announce(req.item.category,req.item);
 panels[index].dataset.format=req.item.format;
 panels[index].classList.add("is-current");
 if(previous>=0&&previous!==index){
  panels[previous].classList.remove("is-current");
  // pause the old shot after the crossfade, but only if that panel has not
  // already started loading the next one (a quick Next would freeze it)
  const leaving=slots[previous].request;
  fadeTimer=setTimeout(()=>{if(slots[previous].request===leaving)safePause(previous)},FADE_MS+75);
 }
 setProgress(0);
 timeStart=performance.now();
 cancelAnimationFrame(clockRaf);
 clockRaf=requestAnimationFrame(tick);
 clearTimeout(currentTimer);clearTimeout(preloadTimer);
 currentTimer=setTimeout(switchToNext,FIVE_SECONDS);
 preloadTimer=setTimeout(prebufferNext,1400);
 if(userPaused)holdCurrent();
}
// Freeze on the current shot: timers stop, the player pauses, the frame stays.
function holdCurrent(){
 clearTime();
 if(activeIndex>=0)safePause(activeIndex);
 if(pendingPreload)safePause(pendingPreload.index);
}
function setUserPaused(on){
 userPaused=on;
 shell.classList.toggle("is-user-paused",on);
 if(pauseButton){
  pauseButton.setAttribute("aria-pressed",String(on));
  pauseButton.setAttribute("aria-label",on?"Play the previews":"Pause the previews");
  if(pauseText)pauseText.textContent=on?"Play":"Pause";
 }
 if(on){
  // A paused YouTube player shows its own play button and title. Show our
  // own still of the same project instead and keep the player out of sight.
  const fallback=stage.querySelector(".montage-fallback");
  if(fallback&&current?.native){
   // the owner's clip: hold the exact frame it stopped on
   const v=nativeVideos[activeIndex],c=document.createElement("canvas");c.width=640;c.height=360;
   let still=current.poster;
   try{c.getContext("2d").drawImage(v,0,0,640,360);still=c.toDataURL("image/jpeg",.82)}catch(_){}
   fallback.style.backgroundImage=`url("${still}")`;
  }else if(fallback&&current?.id)fallback.style.backgroundImage=`url("https://i.ytimg.com/vi/${current.id}/maxresdefault.jpg"),url("https://i.ytimg.com/vi/${current.id}/hqdefault.jpg")`;
  holdCurrent();return}
 if(!enabled){visible=true;start();return}
 if(activeIndex<0){nextVideo();return}
 resumePanel(activeIndex,null);
 timeStart=performance.now()-playhead;
 cancelAnimationFrame(clockRaf);clockRaf=requestAnimationFrame(tick);
 currentTimer=setTimeout(switchToNext,Math.max(400,FIVE_SECONDS-playhead));
 preloadTimer=setTimeout(prebufferNext,900);
}
function handlePlaying(index){
 if(!enabled)return;
 const slot=slots[index],req=slot.request;
 if(!req||!slot.player)return;
 safe(()=>{slot.player.mute();slot.player.setVolume(0)});
 if(!req.seeked){
  req.seeked=true;
  const seconds=offsetFor(req.item,Number(safe(()=>slot.player.getDuration()))||0);
  if(seconds>0){
   req.seekValue=seconds;
   safe(()=>slot.player.seekTo(seconds,true));
   // Some players continue PLAYING without another state event after seek.
   setTimeout(()=>{
    if(safe(()=>slot.player.getPlayerState())===1)settle(index,req);
   },450);
   return;
  }
 }
 settle(index,req);
}
function settle(index,req){
 if(!enabled||slots[index].request!==req||req.settled)return;
 req.settled=true;
 if(req.mode==="preload"){
  req.mode="prepared";
  safePause(index);
  if(pendingPreload?.index===index)pendingPreload.ready=true;
 }else if(req.mode==="activate"){
  show(index,req);
 }
}
function prepareNative(index,item,mode){
 const slot=slots[index],v=nativeVideos[index];
 const req={id:++requestId,item,mode,seeked:true,settled:false,shown:false};
 slot.request=req;
 panels[index].dataset.format=item.format;
 panels[index].classList.add("is-native");
 if(slot.player)safe(()=>slot.player.pauseVideo());
 const src=canWebm&&item.webm?item.webm:item.src;
 if(v.dataset.src!==src){v.dataset.src=src;v.poster=item.poster||"";v.src=src;v.load()}
 const go=()=>{
  if(slot.request!==req)return;
  // the intro starts at its first frame; other clips at a random moment
  const d=Number.isFinite(v.duration)?v.duration:10;
  try{v.currentTime=item.isOpening?0:Math.random()*Math.max(0,d-5.4)}catch(_){}
  if(req.mode==="preload"){settle(index,req);return}
  v.play().then(()=>settle(index,req)).catch(()=>{if(slot.request===req)onFailure(index,"native playback blocked")});
 };
 v.onerror=()=>{if(slot.request===req)onFailure(index,"native clip unavailable")};
 v.onended=()=>{if(slot.request===req&&req.mode==="current")switchToNext()};
 if(v.readyState>=1)go();else v.addEventListener("loadedmetadata",go,{once:true});
 if(mode==="activate"){
  clearTimeout(watchdog);
  watchdog=setTimeout(()=>{if(enabled&&slot.request===req&&!req.shown)onFailure(index,"timeout")},REVEAL_TIMEOUT);
 }
 return true;
}
// Pick the next shot for a panel. A YouTube film picked before the player is
// ready waits in the bag; one of the owner's clips plays meanwhile.
function launch(index,mode){
 const onScreen=current?.id;
 let item=pick();
 if(!item)return null;
 if(!item.native&&!(slots[index].ready&&slots[index].player)){
  bag.push(item);
  // never the clip already on screen, or Next would look like it did nothing
  const spare=NATIVE.filter(x=>!failed.has(x.id)&&x.id!==onScreen);
  const alt=bag.find(x=>x.native&&x.id!==onScreen)||spare[Math.floor(Math.random()*spare.length)];
  if(!alt)return null;
  if(bag.includes(alt))bag.splice(bag.indexOf(alt),1);
  item=alt;lastId=alt.id;lastCategory=alt.category;lastNative=true;
 }
 return prepare(index,item,mode)?item:null;
}
function prepare(index,item,mode){
 if(item.native)return prepareNative(index,item,mode);
 const slot=slots[index];
 if(!slot.ready||!slot.player)return false;
 panels[index].classList.remove("is-native");nativeVideos[index].pause();
 const req={id:++requestId,item,mode,seeked:false,settled:false,shown:false};
 slot.request=req;
 panels[index].dataset.format=item.format;
 safe(()=>slot.player.mute());
 safe(()=>slot.player.setVolume(0));
 safe(()=>slot.player.loadVideoById({videoId:item.id,startSeconds:Math.max(0,item.earliest||0),suggestedQuality:"hd1080"}));
 if(mode==="activate"){
  clearTimeout(watchdog);
  watchdog=setTimeout(()=>{
   if(enabled&&slot.request===req&&!req.shown)onFailure(index,"timeout");
  },REVEAL_TIMEOUT);
 }
 return true;
}
function prebufferNext(){
 if(!enabled||activeIndex<0||pendingPreload||TOTAL<2)return;
 const other=1-activeIndex;
 const item=launch(other,"preload");
 if(item)pendingPreload={index:other,item,ready:Boolean(slots[other].request?.settled)};
}
function switchToNext(){
 clearTimeout(currentTimer);clearTimeout(preloadTimer);
 if(!enabled)return;
 const next=activeIndex<0?0:1-activeIndex;
 const queued=pendingPreload;
 pendingPreload=null;
 if(queued&&queued.index===next&&slots[next].request?.item===queued.item){
  const req=slots[next].request;
  req.mode="activate";
  if(req.settled){
   req.settled=false;
   resumePanel(next,req);
  }
  // still buffering or resuming: it shows when it plays, or is skipped if it never does
  clearTimeout(watchdog);
  watchdog=setTimeout(()=>{
   if(enabled&&slots[next].request===req&&!req.shown)onFailure(next,"resume blocked");
  },REVEAL_TIMEOUT);
 }else{
  launch(next,"activate");
 }
}
function nextVideo(){
 if(!enabled)return;
 clearTimeout(currentTimer);clearTimeout(preloadTimer);clearTimeout(watchdog);
 const next=activeIndex<0?0:1-activeIndex;
 // Next uses the shot already being prepared in the other panel: it shows at
 // once if it is buffered, or as soon as it is. Reloading it would stall.
 if(pendingPreload&&pendingPreload.index===next&&slots[next].request?.item===pendingPreload.item){switchToNext();return}
 pendingPreload=null;
 launch(next,"activate");
}
function initAPI(){
 if(apiReady||!window.YT?.Player)return;
 apiReady=true;
 for(let i=0;i<2;i++){
  const root=document.getElementById(i===0?"montage-real-a":"montage-real-b");
  if(!root)continue;
  try{
   slots[i].player=new window.YT.Player(root,{
    host:"https://www.youtube-nocookie.com",
    width:"100%",height:"100%",
    playerVars:{
     controls:0,autoplay:0,mute:1,playsinline:1,rel:0,disablekb:1,fs:0,
     iv_load_policy:3,cc_load_policy:0,origin:location.origin
    },
    events:{
     onReady:e=>{
      slots[i].ready=true;
      safe(()=>{e.target.mute();e.target.setVolume(0)});
      // the montage may already be playing the owner's intro clip
      if(enabled&&slots.every(s=>s.ready)&&activeIndex<0&&!slots.some(s=>s.request))nextVideo();
     },
     onStateChange:e=>{
      if(e.data===window.YT.PlayerState.PLAYING)handlePlaying(i);
      else if(e.data===window.YT.PlayerState.ENDED&&slots[i].request?.mode==="current")switchToNext();
     },
     onError:()=>onFailure(i,"embedding or playback unavailable"),
     onAutoplayBlocked:()=>{
      blocked=true;
      stage.dataset.playback="blocked";
      skip.setAttribute("aria-label","Click to enable previews");
      if(skipText)skipText.textContent="Play";
     }
    }
   });
  }catch(_){stage.dataset.playback="unavailable";announce(null)}
 }
}
// Native clips (assets/reel-native.js) win when the owner has supplied them;
// until that is known, the YouTube montage waits.
let reelDecided=!window.fqReel,nativeMode=false,wantAPI=false,wantStart=false;
window.fqReel?.ready.then(ok=>{
 reelDecided=true;nativeMode=ok;
 if(ok)return;
 if(wantAPI)loadAPI();
 if(wantStart)start();
});
window.addEventListener("fq:reel-fallback",()=>{nativeMode=false;reelDecided=true;stage.dataset.previewMode="original-video-embed";loadAPI();if(visible)start()});
function loadAPI(){
 if(!reelDecided){wantAPI=true;return}
 if(nativeMode)return;
 if(apiLoading)return;
 apiLoading=true;
 if(window.YT?.Player){initAPI();return}
 const prior=window.onYouTubeIframeAPIReady;
 window.onYouTubeIframeAPIReady=()=>{
  if(typeof prior==="function")safe(()=>prior());
  initAPI();
 };
 const script=document.createElement("script");
 script.src="https://www.youtube.com/iframe_api";
 script.async=true;
 // YouTube blocked: the owner's own clips keep playing, so only say so if nothing is on screen
 script.onerror=()=>{if(current?.native&&enabled)return;stage.dataset.playback="unavailable";title.textContent="Preview unavailable";announce(null)};
 document.head.appendChild(script);
}
function start(){
 if(!reelDecided){wantStart=true;return}
 if(nativeMode)return;
 if(enabled||!visible||document.hidden)return;
 enabled=true;stage.dataset.playback="loading";
 loadAPI();
 // the intro is the owner's own clip: it can start before YouTube is ready
 if(openingFilm?.native||(apiReady&&slots.every(s=>s.ready)))nextVideo();
}
function stop(){
 if(!enabled)return;
 enabled=false;clearTime();pendingPreload=null;
 slots.forEach((s,i)=>{safePause(i);s.request=null});
 activeIndex=-1;
 openingPending=true;
 bag=[];
 lastId="";lastCategory="";
 shell.classList.remove("is-playing");
 panels.forEach(p=>p.classList.remove("is-current"));
 stage.dataset.playback="paused";
 setBusy(false);
 announce(null);
}
pauseButton?.addEventListener("click",e=>{
 if(nativeMode)return;
 e.preventDefault();e.stopPropagation();
 setUserPaused(!userPaused);
});
skip.addEventListener("click",e=>{
 if(nativeMode)return;
 e.preventDefault();e.stopPropagation();
 if(blocked){blocked=false;stage.dataset.playback="loading"}
 if(!enabled){visible=true;start();return}
 // The next shot is already on its way (YouTube takes a second or two):
 // another press must not restart it, or Next seems to do nothing.
 const next=activeIndex<0?0:1-activeIndex,req=slots[next]?.request;
 setBusy(true);
 if(activeIndex>=0&&req&&req.mode==="activate"&&!req.shown)return;
 nextVideo();
});
if("IntersectionObserver"in window){
 const io=new IntersectionObserver(entries=>{
  visible=entries.some(e=>e.isIntersecting);
  if(visible)start();else stop();
 },{threshold:.04,rootMargin:"180px 0px"});
 io.observe(shell);
 // Prewarm the official player API during the preceding hero section.
 const preloader=new IntersectionObserver(entries=>{
  if(entries.some(e=>e.isIntersecting)){loadAPI();preloader.disconnect()}
 },{rootMargin:"950px 0px"});
 preloader.observe(scene);
}else{
 const onScroll=()=>{
  const b=shell.getBoundingClientRect();
  visible=b.bottom>0&&b.top<innerHeight;
  if(visible)start();else stop();
 };
 window.addEventListener("scroll",onScroll,{passive:true});onScroll();loadAPI();
}
document.addEventListener("visibilitychange",()=>document.hidden?stop():start());
window.addEventListener("pagehide",stop);
})();
