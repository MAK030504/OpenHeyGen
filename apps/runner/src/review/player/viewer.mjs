import { adjacentByTime, sourceMarkers } from './moments.mjs';
import { observePlay } from './played.mjs';

const $ = id => document.getElementById(id);
const video = document.querySelector('video');
const id = location.pathname.split('/').pop();
const base = '/video/'+id+'/';
const permalink = location.origin + location.pathname;
const visitor = crypto.randomUUID();
const stamp = time => Math.floor(time/60)+':'+String(Math.floor(time%60)).padStart(2,'0');
let active = false, feedback = [], reply = null, pending = false, timer, last = '';
let generation = 0, loading, expiry, retry;
$('external').href = permalink;
document.documentElement.classList.toggle('embed',new URLSearchParams(location.search).get('embed') === '1');

async function request(path,body) {
  const res = await fetch(base+path,body ? {
    method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'},keepalive:path === 'event',
  } : {});
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    throw Object.assign(Error(detail.error || 'Could not reach the publisher. Try again.'),{status:res.status});
  }
  return res.json();
}
function problem(error) {
  if ([401,404].includes(error.status)) {
    generation++;
    active = false;
    clearInterval(timer);
    clearTimeout(expiry);
    $('screen').hidden = true;
    feedback = [];
    last = '';
    retry = undefined;
    chooseReply(null);
    $('comments').replaceChildren();
    $('notice').textContent = '';
    $('text').value = '';
    $('download').removeAttribute('href');
    document.title = document.querySelector('h1').textContent = 'Video review';
    video.pause();
    video.removeAttribute('src');
    video.replaceChildren();
    video.load();
    $('lock').hidden = error.status !== 401;
  }
  $('status').textContent = error.status === 401 ? 'This video needs a password. If cookies are blocked, open it in another tab.' :
    (error.status ? error.message : 'Connection lost. Check your network and reload the page.');
}
function expire() {
  problem({status:404,message:'This review has expired. Ask the sender for a new link.'});
}
function jump(time) { video.pause(); video.currentTime = time; video.focus(); }
function action(label, fn) {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.onclick = fn;
  return el;
}
function chooseReply(item) {
  reply = item;
  $('clear').hidden = !item;
  if (item) {
    $('clear').textContent = 'Replying to ' + item.author + ' · Cancel reply';
    video.pause();
    video.currentTime = item.time;
    $('text').focus();
  }
}
$('clear').onclick = () => chooseReply(null);
function comment(item) {
  const article = document.createElement('article');
  const name = document.createElement('strong');
  name.textContent = item.author;
  if (item.publisher) name.className = 'publisher';
  else name.append(' · Guest reviewer');
  const message = document.createElement('p');
  message.textContent = item.text;
  article.append(action(stamp(item.time),()=>jump(item.time)),name,message);
  if (!item.reply && !item.reaction) article.append(action('Reply',()=>chooseReply(item)));
  return article;
}
function draw() {
  const canvas = $('markers').firstChild;
  const width = canvas.width = $('markers').clientWidth;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#8491dc';
  ctx.fillRect(0,15,width,2);
  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  const markers = sourceMarkers(feedback,duration,Math.max(0,width - 28));
  for (const marker of markers) {
    const x = marker.fraction * (width - 28) + 14;
    ctx.fillStyle = '#3a44c5'; ctx.beginPath(); ctx.arc(x,16,12,0,2*Math.PI); ctx.fill();
    ctx.fillStyle = 'white'; ctx.textAlign = 'center'; ctx.fillText(marker.comments.length,x,19);
  }
  canvas.onclick = event => {
    const marker = markers.find(m=>Math.abs(m.fraction * (width-28)+14-event.offsetX)<14);
    if (marker) jump(marker.time);
  };
}
const canvas = document.createElement('canvas');
canvas.height = 32;
canvas.setAttribute('aria-hidden','true');
$('markers').append(canvas);
new ResizeObserver(draw).observe($('markers'));
video.addEventListener('loadedmetadata',draw);
function controls() {
  for (const step of [-1,1]) {
    const button = $(step === 1 ? 'next':'prev');
    const item = adjacentByTime(feedback,video.currentTime,step);
    button.disabled = !item;
    button.onclick = item ? ()=>jump(item.time) : null;
  }
  $('submit').textContent = 'Send at ' + stamp(video.currentTime);
}
video.ontimeupdate = controls;
video.onerror = () => {
  if (active) $('status').textContent = 'This browser could not play the video. Reload or ask the sender for another format.';
};

async function refresh() {
  if (loading === generation) return;
  const version = loading = generation;
  const started = performance.now();
  try {
    const data = await request('details');
    if (version !== generation) return;
    clearTimeout(expiry);
    if (data.remainingMs != null) {
      const remaining = data.remainingMs - (performance.now() - started);
      if (remaining <= 0) return expire();
      if (remaining < 2 ** 31) expiry = setTimeout(expire,remaining);
    }
    if (!active) {
      $('lock').hidden = true;
      $('screen').hidden = false;
      $('status').textContent = '';
      document.title = document.querySelector('h1').textContent = data.title;
      video.src = base+'media';
      if (data.captions) {
        const track = document.createElement('track');
        track.kind = 'captions'; track.label = 'Captions'; track.src = base+'captions'; track.default = true;
        video.append(track);
      }
      $('download').hidden = !data.download;
      if (data.download) $('download').href = base+'media?download='+crypto.randomUUID();
      $('discussion').hidden = data.comments === 'off';
      active = true;
    }
    const signature = JSON.stringify(data.feedback);
    if (signature !== last) {
      feedback = data.feedback;
      last = signature;
      if (reply && !feedback.some(f=>f.id === reply.id)) chooseReply(null);
      const threads = new Map(feedback.filter(f=>!f.reply).map(f=>[f.id,comment(f)]));
      for (const f of feedback) if (f.reply) threads.get(f.reply)?.append(comment(f));
      $('comments').replaceChildren(...threads.values());
      draw();
      controls();
    }
  } catch (e) { if (version === generation) problem(e); }
  finally { if (version === generation) loading = undefined; }
}
async function connect() {
  await refresh();
  if (active) { clearInterval(timer); timer = setInterval(refresh,5000); }
}
$('lock').onsubmit = async e => {
  e.preventDefault();
  const submit = $('lock').querySelector('button');
  submit.disabled = true;
  try {
    await request('unlock',{password:$('password').value});
    $('password').value = '';
    await connect();
  } catch (error) {
    if (error.status === 401) $('status').textContent = 'That password did not match. Try again or ask the sender.';
    else problem(error);
  } finally { submit.disabled = false; }
};
$('download').onclick = () => {
  setTimeout(()=>{ $('download').href = base+'media?download='+crypto.randomUUID(); },0);
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText(permalink); }
  catch { window.prompt('Copy the link',permalink); return; }
  $('status').textContent = 'Link copied.';
  void request('event',{kind:'copy',id:crypto.randomUUID()}).catch(problem);
};
async function post(reaction) {
  if (!active || pending) return;
  video.pause();
  const version = generation;
  const draft = {time:video.currentTime,author:$('name').value,
    reaction:!!reaction,text:reaction || $('text').value,reply:reaction ? null : reply?.id};
  if (!draft.text.trim()) {
    $('notice').textContent = 'Enter a comment before sending.';
    return;
  }
  const key = JSON.stringify(draft);
  if (retry?.key !== key) retry = {key,id:crypto.randomUUID()};
  pending = true;
  $('notice').textContent = 'Sending…';
  for (const control of $('send').elements) control.disabled = true;
  try {
    const result = await request('feedback',{id:retry.id,...draft});
    if (generation !== version) return;
    retry = undefined;
    if (!reaction) { $('text').value = ''; chooseReply(null); }
    $('notice').textContent = result.pending ? 'Sent for approval.' : 'Feedback sent.';
    void refresh();
  } catch (e) {
    if (generation !== version) return;
    if ([401,404].includes(e.status)) problem(e);
    else $('notice').textContent = e.status ? e.message : 'Could not confirm delivery. Check your connection and send again.';
  } finally {
    pending = false;
    for (const control of $('send').elements) control.disabled = false;
  }
}
$('text').onfocus = () => video.pause();
$('send').onsubmit = event => { event.preventDefault(); void post(); };
for (const [sign,label] of [['❤️','Love'],['👍','Like'],['👏','Applaud'],['🤔','Thinking'],['😂','Funny'],['👎','Dislike']]) {
  const button = action(sign,()=>post(sign));
  button.setAttribute('aria-label',label);
  $('signs').append(button);
}
observePlay(video, async frame => {
  if (!active) return;
  const data = {kind:'play',visitor,...frame};
  try { await request('event',data); }
  catch (error) {
    if (error.status) { problem(error); return; }
    setTimeout(()=>{ if (active) void request('event',data).catch(problem); },1500);
  }
});
document.addEventListener('visibilitychange',()=>{
  if (active && !document.hidden) void refresh();
});
window.addEventListener('pageshow',event=>{ if (event.persisted) void connect(); });
void connect();
