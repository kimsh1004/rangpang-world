const CATS=[
 {id:"all",label:"전체"},
 {id:"edu",label:"🎓 교육행정"},
 {id:"gen",label:"🏢 일반행정"},
 {id:"dis",label:"♿ 장애인 전형"},
 {id:"exam",label:"✏️ 기출·유형"},
 {id:"news",label:"📰 소식·공고"},
 {id:"bookmark",label:"⭐ 북마크"},
];
const CAT_LABEL={edu:"교육행정",gen:"일반행정",dis:"장애인 전형",exam:"기출·유형",news:"소식·공고"};
const SUBJECTS=[
 {name:"국어",track:"공통",points:["문학·비문학 독해 속도","문법: 음운·형태소·문장성분","어휘·한자성어·표준어 규정"]},
 {name:"영어",track:"공통",points:["독해: 빈칸·순서·삽입 유형","문법: 준동사·관계사·가정법","생활영어·어휘 반복"]},
 {name:"한국사",track:"공통",points:["시대별 정치·경제·사회·문화 흐름","사료·지도·연표 문제","근현대사 비중 대비"]},
 {name:"교육학개론",track:"교육행정",points:["교육과정·교육평가·교육심리","교육행정·교육법규 기본 개념","교육사·교육철학 핵심 사상가"]},
 {name:"행정법총론",track:"교육행정·일반행정",points:["행정행위·행정절차·행정쟁송","판례 중심 사례형 문제","행정조직법·공무원법 기초"]},
 {name:"행정학개론",track:"일반행정",points:["정책학·조직론·인사행정","재무행정·지방행정","최근 행정 이슈와 연결"]},
];
const FALLBACK={updated_at:"",items:[
 {title:"사이버국가고시센터 — 국가직 공고·기출문제 확인",url:"https://www.gosi.kr",source:"사이버국가고시센터",date:"",deadline:"",categories:["edu","gen","dis","exam"],summary:"국가직 7·9급 공고, 원서접수, 기출문제와 장애인 편의제공 안내를 확인하는 공식 창구예요."},
 {title:"나라일터 — 공무원·공무직 채용 공고 모음",url:"https://www.gojobs.go.kr",source:"나라일터",date:"",deadline:"",categories:["edu","gen","dis","news"],summary:"인사혁신처 나라일터에서 기관별 채용 공고와 장애인 채용·우대 여부를 확인할 수 있어요."},
 {title:"대한민국 정책브리핑 — 채용정보",url:"https://www.korea.kr",source:"정책브리핑",date:"",deadline:"",categories:["gen","dis","news"],summary:"나라일터 공고가 함께 올라오는 정책브리핑 채용정보예요."},
]};
let DATA=FALLBACK, activeCat="all";
const $=s=>document.querySelector(s);
const bookmarks=new Set(JSON.parse(localStorage.getItem("rangpang-bookmarks")||"[]"));
function esc(s){return String(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function dday(deadline){
 if(!deadline) return "";
 const today=new Date(); today.setHours(0,0,0,0);
 const d=new Date(deadline+"T00:00:00"); if(isNaN(d)) return "";
 const diff=Math.round((d-today)/86400000);
 if(diff<0) return "마감됨"; if(diff===0) return "오늘 마감"; return "D-"+diff;
}
function card(it){
 const cats=(it.categories||[]).map(c=>`<span class="badge${c==="dis"?" dis":""}">${CAT_LABEL[c]||c}</span>`).join("");
 const dd=dday(it.deadline);
 const on=bookmarks.has(it.url);
 return `<article class="card"><div class="badges">${cats}${dd?`<span class="badge dday">${dd}</span>`:""}</div>
 <h3><a href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.title)}</a></h3>
 ${it.summary?`<p>${esc(it.summary)}</p>`:""}
 <div class="meta"><span>${esc(it.source||"")}${it.date?" · "+esc(it.date):""}${it.deadline?" · 마감 "+esc(it.deadline):""}</span>
 <button class="star${on?" on":""}" data-url="${esc(it.url)}" aria-label="북마크 ${on?"해제":"추가"}" aria-pressed="${on}">${on?"★":"☆"}</button></div></article>`;
}
function filtered(){
 const q=$("#q").value.trim().toLowerCase();
 const onlyOpen=$("#onlyOpen").checked;
 let list=DATA.items.filter(it=>{
   if(activeCat==="bookmark"&&!bookmarks.has(it.url)) return false;
   if(activeCat!=="all"&&activeCat!=="bookmark"&&!(it.categories||[]).includes(activeCat)) return false;
   if(onlyOpen&&it.deadline&&dday(it.deadline)==="마감됨") return false;
   if(q&&!(it.title+" "+(it.summary||"")+" "+(it.source||"")).toLowerCase().includes(q)) return false;
   return true;
 });
 const sort=$("#sort").value;
 list.sort((a,b)=>{
   if(sort==="title") return a.title.localeCompare(b.title,"ko");
   if(sort==="deadline") return (a.deadline||"9999").localeCompare(b.deadline||"9999");
   return (b.date||"").localeCompare(a.date||"");
 });
 return list;
}
function render(){
 const list=filtered();
 $("#grid").innerHTML=list.map(card).join("");
 $("#empty").hidden=list.length>0;
 $("#count").textContent=list.length+"건";
 $("#disabledGrid").innerHTML=DATA.items.filter(i=>(i.categories||[]).includes("dis")).slice(0,6).map(card).join("")||"<p class='empty'>아직 모인 장애인 전형 소식이 없어요. 크롤러가 돌면 여기에 채워져요.</p>";
 $("#examGrid").innerHTML=DATA.items.filter(i=>(i.categories||[]).includes("exam")).slice(0,6).map(card).join("");
 const counts={}; DATA.items.forEach(i=>(i.categories||[]).forEach(c=>counts[c]=(counts[c]||0)+1));
 $("#stats").innerHTML=`<span class="stat">전체 <b>${DATA.items.length}</b>건</span><span class="stat">🎓 교육행정 <b>${counts.edu||0}</b></span><span class="stat">🏢 일반행정 <b>${counts.gen||0}</b></span><span class="stat">♿ 장애인 전형 <b>${counts.dis||0}</b></span><span class="stat">✏️ 기출·유형 <b>${counts.exam||0}</b></span>`;
 document.querySelectorAll(".star").forEach(btn=>btn.addEventListener("click",()=>{
   const u=btn.dataset.url;
   bookmarks.has(u)?bookmarks.delete(u):bookmarks.add(u);
   localStorage.setItem("rangpang-bookmarks",JSON.stringify([...bookmarks]));
   render();
 }));
}
function initTabs(){
 $("#tabs").innerHTML=CATS.map(c=>`<button role="tab" data-cat="${c.id}" aria-selected="${c.id===activeCat}">${c.label}</button>`).join("");
 document.querySelectorAll("#tabs button").forEach(b=>b.addEventListener("click",()=>{
   activeCat=b.dataset.cat;
   document.querySelectorAll("#tabs button").forEach(x=>x.setAttribute("aria-selected",x===b));
   render();
 }));
}
$("#subjects").innerHTML=SUBJECTS.map(s=>`<article class="card subject"><div class="badges"><span class="badge">${s.track}</span></div><h3>${s.name}</h3><ul>${s.points.map(p=>`<li>${p}</li>`).join("")}</ul></article>`).join("");
["q","sort","onlyOpen"].forEach(id=>$("#"+id).addEventListener("input",render));
$("#searchBtn").addEventListener("click",()=>{$("#board").scrollIntoView({behavior:"smooth"});render();});
$("#q").addEventListener("keydown",e=>{if(e.key==="Enter")$("#searchBtn").click();});
function toggle(id,cls,key){
 const btn=$(id);
 const apply=v=>{document.body.classList.toggle(cls,v);btn.setAttribute("aria-pressed",v);localStorage.setItem(key,v?"1":"");};
 apply(localStorage.getItem(key)==="1");
 btn.addEventListener("click",()=>apply(!document.body.classList.contains(cls)));
}
toggle("#fontBtn","big","rangpang-big");
toggle("#contrastBtn","contrast","rangpang-contrast");
initTabs(); render();
fetch("data/items.json",{cache:"no-store"}).then(r=>r.ok?r.json():Promise.reject()).then(d=>{
 if(d&&Array.isArray(d.items)&&d.items.length){DATA=d;render();}
 if(d.updated_at)$("#updated").textContent="마지막 자동 수집: "+d.updated_at+" (한국 시간)";
}).catch(()=>{$("#updated").textContent="기본 바로가기를 보여주고 있어요. 크롤러가 돌면 최신 자료로 채워져요.";});
// 랑팡 모습 전환: 화이팅 / 일하는 중
(function(){
  const video=document.querySelector("#rangpangVideo");
  const caption=document.querySelector("#rangpangCaption");
  const cheer=document.querySelector("#cheerBtn");
  const working=document.querySelector("#workingBtn");
  if(!video||!cheer||!working) return;
  function show(mode){
    const isCheer=mode==="cheer";
    video.src=(window.RANGPANG_VIDEOS&&window.RANGPANG_VIDEOS[isCheer?"cheer":"working"])||(isCheer?"assets/rangpang-cheer.mp4":"assets/rangpang-working.mp4");
    video.setAttribute("aria-label",isCheer?"화이팅하는 랑팡":"지금 일하고 있는 랑팡");
    caption.textContent=isCheer?"랑팡이 화이팅 중 · 오늘도 합격까지 같이 가요!":"랑팡이 지금 일하는 중 · 공고와 기출 소식을 모으고 있어요";
    cheer.setAttribute("aria-pressed",isCheer);
    working.setAttribute("aria-pressed",!isCheer);
    video.play().catch(()=>{});
  }
  if(window.RANGPANG_VIDEOS){video.poster=window.RANGPANG_VIDEOS.poster;show("cheer");}
  cheer.addEventListener("click",()=>show("cheer"));
  working.addEventListener("click",()=>show("working"));
})();

// 승리송
(function(){const v=document.querySelector("#songVideo");if(v&&window.RANGPANG_SONG)v.src=window.RANGPANG_SONG;})();
