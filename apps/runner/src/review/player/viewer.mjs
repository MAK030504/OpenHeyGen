import { adjacentByTime, sourceMarkers } from './moments.mjs';
import { observePlay } from './played.mjs';

const $ = id => document.getElementById(id);
const video = document.querySelector('video');
const id = location.pathname.split('/').pop();
const base = '/video/'+id+'/';
const permalink = location.origin + location.pathname;
const visitor = crypto.randomUUID();
const stamp = time => Math.floor(time/60)+':'+String(Math.floor(time%60)).padStart(2,'0');
let active = false, feedback = [], reply = null, pending = false, timer, last = '', loading = false;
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
    active = false;
    clearInterval(timer);
    $('screen').hidden = true;
    video.pause();
    video.removeAttribute('src');
    video.replaceChildren();
    video.load();
    $('lock').hidden = error.status !== 401;
  }
  $('status').textContent = error.status === 401 ? 'This video needs a password. If cookies are blocked, open it in another tab.' :
    (error.status ? error.message : 'Connection lost. Check your network and reload the page.');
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

async function refresh() {
  if (loading) return;
  loading = true;
  try {
    const data = await request('details');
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
  } catch (e) { problem(e); }
  finally { loading = false; }
}
async function connect() {
  await refresh();
  if (active) { clearInterval(timer); timer = setInterval(refresh,5000); }
}
$('lock').onsubmit = async e => {
  e.preventDefault();
  try {
    await request('unlock',{password:$('password').value});
    $('password').value = '';
    await connect();
  } catch (error) { problem(error); }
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
  pending = true;
  $('submit').disabled = true;
  try {
    const item = {id:crypto.randomUUID(),time:video.currentTime,author:$('name').value,
      reaction:!!reaction,text:reaction || $('text').value, reply:reaction ? null : reply?.id};
    const result = await request('feedback',item);
    if (!reaction) { $('text').value = ''; chooseReply(null); }
    $('notice').textContent = result.pending ? 'Sent for approval.' : 'Feedback sent.';
    await refresh();
  } catch (e) { problem(e); }
  finally { pending = false; $('submit').disabled = false; }
}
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
void connect();
