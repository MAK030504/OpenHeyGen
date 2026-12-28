import type { Project } from '@openheygen/contracts';
import { buildTimeline } from '@openheygen/studio-core';

function webLink(raw: string, at: string) {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && /^https:\/\//i.test(raw) && !url.username && !url.password) return url.href;
  } catch { /* report the scene below */ }
  throw Error(at + 'needs a valid HTTPS link without account information.');
}

export function branches(project: Project) {
  const { sceneStarts, duration } = buildTimeline(project);
  const indices = new Map(project.scenes.map((scene, i) => [scene.id, i]));
  return project.scenes.map((scene, i) => {
    const at = 'Scene ' + (i + 1) + ' ';
    const quiz = scene.quiz;
    if (quiz) {
      if (!quiz.question.trim() || quiz.answers.length < 2 || quiz.answers.some(a => !a.label.trim()))
        throw Error(at + 'needs a question and at least two complete answers.');
      if (!quiz.answers.some(a => a.correct)) throw Error(at + 'needs at least one correct answer.');
    }
    const actions = (scene.interactions ?? []).map(action => {
      if (!action.label.trim()) throw Error(at + 'has a blank button.');
      const url = action.url === undefined ? null : webLink(action.url.trim(), at);
      const destination = url ? i : indices.get(action.target);
      if (destination === undefined)
        throw Error(at + 'has a missing destination. Choose another scene or delete the button.');
      return { label: action.label, question: action.question, url, destination, seek: sceneStarts[destination]! };
    });
    return {
      start: sceneStarts[i]!,
      end: sceneStarts[i + 1] ?? duration,
      quiz,
      actions,
      wait: actions.some(a => !a.url) || (!!(actions.length || quiz) && scene.waitForClick !== false),
    };
  });
}

/** All user content is serialized as inert data. Only the fixed player below runs. */
export function interactivePage(project: Project, video: string) {
  if (!/^data:video\/(webm|mp4);base64,[A-Za-z0-9+/=]+$/.test(video)) throw Error('Unsupported video format.');
  const data = JSON.stringify(branches(project)).replaceAll('<', '\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Interactive video</title><style>
 body{margin:0;background:#111216;color:white;font:16px system-ui;display:grid;justify-items:center;min-height:100vh}
 main{width:min(100%,1040px);text-align:center;align-self:center}video{width:100%;max-height:55vh}section{padding:16px;overflow-wrap:anywhere}
 button,a{display:inline-block;background:#88e2ff;color:#0a1822;border:none;border-radius:30px;padding:10px 20px;margin:5px;font:inherit;cursor:pointer;text-decoration:none}
 button:hover,a:hover{background:#c6f3ff}button:disabled{opacity:.6}label{display:flex;gap:10px;align-items:center;text-align:left;background:#272930;padding:12px;border-radius:12px;margin:6px auto;max-width:520px}
 input{accent-color:#61d7ff}h2{font-size:20px;margin:4px 0 14px}p{margin:8px}
 </style>
 <main><video controls playsinline src="${video}"></video><section aria-live="polite"></section></main>
 <script>
 const scenes=${data},v=document.querySelector('video'),box=document.querySelector('section');
 let current=null,held=false;
 function add(tag,text){
   const el=document.createElement(tag);el.textContent=text;box.append(el);return el
 }
 function jump(position){current=null;v.currentTime=position;update();v.play().catch(()=>{})}
 function actions(scene){
   if(scene.actions.length){
     add('h2',scene.actions[0].question||'What would you like to see next?');
     for(const action of scene.actions){
       if(action.url){
         const a=add('a',action.label+' ↗');a.href=action.url;a.target='_blank';a.rel='noopener noreferrer'
       }else add('button',action.label).onclick=()=>jump(action.seek)
     }
   }
   if((scene.quiz||scene.actions.length)&&scene.actions.every(a=>a.url)){
     const next=scenes[scenes.indexOf(scene)+1];
     add('button',next?'Continue':'Restart').onclick=()=>jump(next?next.start:0)
   }
 }
 function show(scene){
   box.replaceChildren();
   const quiz=scene.quiz;
   if(!quiz){actions(scene);return}
   add('h2',quiz.question);
   const multi=quiz.answers.filter(a=>a.correct).length>1;
   add('p',multi?'Select all correct answers':'Choose one answer');
   const choices=quiz.answers.map(answer=>{
     const label=add('label',answer.label),el=document.createElement('input');
     el.type=multi?'checkbox':'radio';el.name='answer';label.prepend(el);return el
   });
   const check=add('button','Check answer'),feedback=add('p','');
   check.onclick=()=>{
     if(!choices.some(c=>c.checked)){feedback.textContent='Select an answer first.';return}
     const ok=choices.every((c,i)=>c.checked===quiz.answers[i].correct);
     feedback.textContent=(ok?'Correct. ':'Try again. ')+quiz.explanation;
     if(ok){check.disabled=true;choices.forEach(c=>c.disabled=true);actions(scene)}
   }
 }
 function update(){
   const scene=scenes.find(s=>v.currentTime<s.end)||scenes.at(-1);
   if(scene!==current){current=scene;held=false;show(scene)}
   if(scene.wait&&v.currentTime>=scene.end-Math.min(.1,(scene.end-scene.start)/2)&&!held){held=true;v.pause()}
 }
 function tick(){update();if(!v.paused)requestAnimationFrame(tick)}
 v.onplay=tick;v.onseeked=update;v.onended=update;update()
 </script></html>`;
}
