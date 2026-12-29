import { page } from '../common/html.ts';

export function questions(notes:string) {
  const rows = notes.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if (!rows.length || rows.length>40) throw Error('Enter between 1 and 40 FAQ lines.');
  return rows.map(line=>{
    const [topic,...rest] = line.split('|');
    const answer = rest.join('|').trim();
    if (!topic?.trim() || !answer) throw Error('Separate each topic and answer with |.');
    return {topic:topic.trim(),answer};
  });
}

interface Card {
  name:string;role:string;intro:string;email:string;img:string;
  faq:ReturnType<typeof questions>; videos:string[];
}

/** Only data passes through JSON. The standalone script inserts all user text via textContent. */
export function cardPage(card:Card) {
  return page('Personal card', `
    <article style="max-width:510px;margin:1rem auto;background:#262731;border-radius:28px;padding:24px;text-align:center">
      <img width="150" height="150" alt="Portrait" style="object-fit:cover;border-radius:50%" id="photo">
      <video id="clip" hidden playsinline controls style="max-height:280px;border-radius:18px"></video>
      <h2 id="name"></h2><p id="role"></p><p id="intro"></p>
      <button id="speak">Play greeting</button><button id="stop">Stop</button>
      <p>Ask about these topics</p><div id="topics"></div>
      <form id="form"><input placeholder="Ask about my work" aria-label="Question" id="question" maxlength="300" required><button>Ask</button></form>
      <p id="answer" aria-live="polite"></p><a id="contact">Email me</a>
      <p><small>Avatar responses use the owner's prepared answers.</small></p>
    </article>`, card, String.raw`
    for (const k of ['name','role','intro']) get(k).textContent=data[k];
    get('photo').src=data.img;
    get('contact').href='mailto:'+encodeURIComponent(data.email).replace('%40','@');
    const video=get('clip');
    function stop(){
      if('speechSynthesis' in window) speechSynthesis.cancel();
      if(!video.hidden) video.pause();
      video.hidden=true; get('photo').hidden=false;
    }
    function speak(text){
      if('speechSynthesis' in window){
        const utterance=new SpeechSynthesisUtterance(text);
        const local=speechSynthesis.getVoices().find(v=>v.localService && v.lang.startsWith(navigator.language.split('-')[0]));
        if(local) utterance.voice=local;
        speechSynthesis.speak(utterance);
      }
    }
    function say(index){
      stop();
      const text=index===0 ? data.intro : index>0 ? data.faq[index-1].answer : 'Please email me for more information.';
      get('answer').textContent=index===0 ? '' : text;
      if(data.videos[index]){
        video.src=data.videos[index]; video.hidden=false; get('photo').hidden=true;
        const src=video.src;
        video.play().catch(()=>{if(video.src===src && !video.hidden){stop(); speak(text);}});
      } else speak(text);
    }
    get('stop').onclick=stop;
    get('speak').onclick=()=>say(0);
    data.faq.forEach(({topic},i)=>{
      const button=document.createElement('button'); button.textContent=topic;
      button.onclick=()=>say(i+1); get('topics').appendChild(button);
    });
    const words=s=>new Set(s.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)||[]);
    get('form').onsubmit=e=>{
      e.preventDefault();
      const terms=words(get('question').value);
      let best=-1, score=0;
      data.faq.forEach(({topic},i)=>{
        const termsInTopic=words(topic);
        const matches=[...termsInTopic].filter(t=>terms.has(t)).length;
        const value=matches/(termsInTopic.size||1);
        if(value>score){best=i+1;score=value;}
      });
      say(best);
    };`);
}
