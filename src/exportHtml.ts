import { call, type Auth } from './api'
import type { StoryData } from './components/Story'
import { findIntro, introScenes } from './intro'
import { artSrc } from './presets'
import type { Scene } from './types'

// 모둠 작품을 HTML 파일 1개로 만든다. 사진을 파일 안에 넣어 인터넷 없이도 열린다.
// 서버가 승인된 사진만 주므로(getStory) 승인 전 사진은 파일에 들어가지 않는다. 학생 별명도 넣지 않는다.

async function toDataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

const escapeHtml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export async function buildStoryHtml(story: StoryData, auth: Auth): Promise<string> {
  const ready = story.choices.filter((c) => c.ready)
  const common: Scene = {
    ...story.common_scene,
    is_ending: false,
    buttons: story.choices.map((c) => ({ label: c.label, target_scene_id: c.ready ? c.first_scene_id : null })),
  }
  const intro = findIntro(story.intro)
  const opening = intro ? introScenes(intro, common.id) : []
  const scenes = [...opening, common, ...ready.flatMap((c) => c.scenes)]

  // 쓰인 그림만 모은다.
  const imageIds = new Set<string>()
  for (const s of scenes) {
    if (s.bg.kind === 'image') imageIds.add(s.bg.id)
    if (s.char?.kind === 'image') imageIds.add(s.char.id)
  }
  const urls: Record<string, string> = {}
  if (imageIds.size) {
    const res = await call<{ images: Record<string, { url: string | null }> }>('imageUrls', { ids: [...imageIds] }, auth)
    for (const [id, v] of Object.entries(res.images)) if (v.url) urls[id] = v.url
  }
  const pics: Record<string, string> = {}
  const pic = async (key: string, url: string | undefined) => {
    if (!url) return null
    if (!pics[key]) pics[key] = await toDataUrl(url)
    return key
  }

  const out: Record<string, unknown> = {}
  for (const s of scenes) {
    const bg = s.bg.kind === 'image' ? await pic(s.bg.id, urls[s.bg.id]) : await pic('bg-' + s.bg.id, artSrc(s.bg.id))
    const char = s.char?.kind === 'image' ? await pic(s.char.id, urls[s.char.id]) : null
    out[s.id] = {
      title: s.title,
      bg,
      bgPos: s.bg.kind === 'image' ? `${s.bg.x}% ${s.bg.y}%` : '50% 50%',
      char,
      charPos: s.char_position,
      lines: s.lines.filter((l) => l.text.trim()),
      buttons: s.is_ending ? [] : s.buttons.map((b) => ({ label: b.label, to: b.target_scene_id })),
      ending: s.is_ending,
      pending: !!s.photo_pending,
      next: s.next ?? null,
      flash: s.fx === 'flash',
    }
  }

  const data = JSON.stringify({ start: scenes[0].id, home: common.id, scenes: out, pics }).replace(/</g, '\\u003c')
  const title = escapeHtml(`${story.title} · ${story.group_name}`)

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;background:#0d111e;color:#f1ead8;font-family:AppleMyungjo,'Nanum Myeongjo','Noto Serif KR',Batang,serif;word-break:keep-all;overflow-wrap:anywhere}
button{font:inherit;cursor:pointer}
#stage{--u:clamp(6.6px,1vw,9px);position:fixed;inset:0;overflow:hidden;user-select:none;cursor:pointer}
#bgs img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;animation:in 1.1s ease both,pan 36s ease-in-out infinite alternate}
@keyframes in{from{opacity:0}}
@keyframes pan{from{transform:scale(1.02)}to{transform:scale(1.1) translate(-1.5%,-1%)}}
#char{position:absolute;bottom:0;height:86%;max-width:45vw;object-fit:contain;object-position:bottom;transform:translateX(-50%)}
#char.left{left:22%}#char.center{left:50%}#char.right{left:78%}
#shade,#flash{position:absolute;inset:0;pointer-events:none}
#shade{background:linear-gradient(to top,rgba(10,13,24,.95) 0%,rgba(10,13,24,.74) 20%,rgba(10,13,24,0) 50%)}
#flash{background:#f1ead8;opacity:0}
#flash.go{animation:flash .7s ease-out both}
@keyframes flash{from{opacity:.95}to{opacity:0}}
#line{position:absolute;left:calc(var(--u)*6);right:calc(var(--u)*6);bottom:calc(var(--u)*5);max-width:860px;margin-inline:auto;min-height:calc(var(--u)*14);font-size:calc(var(--u)*2.6);line-height:1.75;text-shadow:0 1px 2px rgba(0,0,0,.6)}
#speaker{color:#f0c45a;font-size:calc(var(--u)*2);font-weight:600;letter-spacing:.08em;margin-bottom:calc(var(--u)*.4)}
#text span{opacity:0;animation:ch .12s linear forwards}
#text.done span{animation:none;opacity:1}
@keyframes ch{to{opacity:1}}
#hud{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:8px;padding:12px 14px 28px;background:linear-gradient(to bottom,rgba(10,13,24,.7),rgba(10,13,24,0));font-family:'Apple SD Gothic Neo','Malgun Gothic',system-ui,sans-serif;font-size:13px;cursor:default}
#hud span{flex:1;opacity:.85;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#hud button{background:rgba(10,13,24,.35);color:#f1ead8;border:1px solid rgba(241,234,216,.4);border-radius:999px;padding:5px 12px;white-space:nowrap}
#badge{position:absolute;top:56px;left:14px;background:rgba(10,13,24,.75);font-size:13px;padding:4px 12px;border-radius:999px;font-family:system-ui,sans-serif}
#over{position:absolute;inset:0;background:rgba(10,13,24,.66);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(var(--u)*1.5);padding:calc(var(--u)*7) calc(var(--u)*4) calc(var(--u)*4);cursor:default;animation:in .4s ease both}
.choice{width:min(calc(var(--u)*72),100%);background:rgba(20,26,46,.82);color:#f1ead8;border:1px solid rgba(241,234,216,.45);border-radius:calc(var(--u)*.5);padding:calc(var(--u)*1.6) calc(var(--u)*2.6);font-size:calc(var(--u)*2.5);line-height:1.5;text-align:left}
.choice:hover:not(:disabled){border-color:#e2703a;background:rgba(226,112,58,.22)}
.choice:disabled{opacity:.5;cursor:not-allowed}
.small{font-size:calc(var(--u)*2);color:#f0c45a}
.label{color:#f0c45a;font-size:calc(var(--u)*2.1);letter-spacing:.4em;text-indent:.4em}
.end{font-size:calc(var(--u)*5.6);font-weight:900;line-height:1.3;text-align:center}
.back{margin-top:calc(var(--u)*1.4);background:none;color:#f1ead8;border:1px solid rgba(241,234,216,.6);border-radius:999px;padding:calc(var(--u)*.9) calc(var(--u)*3);font-size:calc(var(--u)*2.2)}
[hidden]{display:none!important}
</style>
</head>
<body>
<div id="stage">
  <div id="bgs"></div>
  <img id="char" alt="" hidden>
  <div id="shade"></div>
  <div id="flash"></div>
  <div id="line" hidden><div id="speaker" hidden></div><div id="text"></div></div>
  <div id="badge" hidden>사진 확인 중</div>
  <div id="over" hidden></div>
  <div id="hud"><span>${title}</span><button id="skip" hidden>앞부분 건너뛰기</button></div>
</div>
<script>
var D=${data};
var $=function(id){return document.getElementById(id)};
var cur=D.start,idx=0,atEnd=false,seen={},typing=false,timer=0,shown='';
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function go(id){cur=id;idx=0;atEnd=false;if(id!==D.home)seen[id]=true;if(D.scenes[id].flash){$('flash').className='';void $('flash').offsetWidth;$('flash').className='go'}draw()}
function bg(s){
  var key=s.bg||'';if(key===shown)return;shown=key;var box=$('bgs');
  while(box.children.length>1)box.removeChild(box.firstChild);
  if(!key)return;var img=el('img');img.alt='';img.src=D.pics[key];img.style.objectPosition=s.bgPos;box.appendChild(img);
}
function type(text){
  var t=$('text');t.textContent='';t.className='';
  Array.from(text).forEach(function(ch,i){var sp=el('span',null,ch);sp.style.animationDelay=(i*24)+'ms';t.appendChild(sp)});
  typing=true;clearTimeout(timer);timer=setTimeout(function(){typing=false},text.length*24+250);
}
function draw(){
  var s=D.scenes[cur];bg(s);
  if(s.char){$('char').src=D.pics[s.char];$('char').className=s.charPos;$('char').hidden=false}else{$('char').hidden=true}
  $('badge').hidden=!s.pending;
  $('skip').hidden=!(cur.indexOf('intro:')===0);
  var end=atEnd||s.lines.length===0;
  var line=s.lines[Math.min(idx,s.lines.length-1)];
  $('line').hidden=!line||end;
  if(line&&!end){$('speaker').hidden=!line.speaker.trim();$('speaker').textContent=line.speaker;type(line.text)}
  var over=$('over');over.hidden=!end;over.textContent='';
  if(!end)return;
  var back=el('button','back','공통 장면으로 돌아가기');back.onclick=function(){go(D.home)};
  if(s.ending){over.appendChild(el('div','label','결말'));over.appendChild(el('div','end',s.title.trim()||'제목 없는 결말'));over.appendChild(back)}
  else if(s.buttons.length){s.buttons.forEach(function(b){
    var ok=b.to&&D.scenes[b.to];var btn=el('button','choice');
    if(seen[b.to])btn.appendChild(el('span','small','✓ '));
    btn.appendChild(document.createTextNode(b.label.trim()||'(문구 없음)'));
    if(!ok){btn.appendChild(el('span','small',cur===D.home?' · 만드는 중':' · 연결 안 됨'));btn.disabled=true}
    else btn.onclick=function(){go(b.to)};
    over.appendChild(btn)})}
  else{over.appendChild(el('div','label','이어지는 장면이 없어요'));if(cur!==D.home)over.appendChild(back)}
}
$('stage').onclick=function(){
  var s=D.scenes[cur];if(atEnd||!s.lines.length)return;
  if(typing){typing=false;clearTimeout(timer);$('text').className='done';return}
  if(idx<s.lines.length-1){idx++;draw()}else if(s.next&&D.scenes[s.next])go(s.next);else{atEnd=true;draw()}
};
$('over').onclick=function(e){e.stopPropagation()};
$('hud').onclick=function(e){e.stopPropagation()};
$('skip').onclick=function(){go(D.home)};
draw();
</script>
</body>
</html>
`
}

export function downloadText(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/html' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
