// Used both in Studio and in the downloaded file. Keep all visitor data local.
export function bindCard(root, data, MiniSearch, preview = false) {
  const get = id => root.getElementById(id);
  get('card').dataset.theme = data.theme || 'midnight';
  for (const key of ['name', 'role', 'intro']) get(key).textContent = data[key];
  get('photo').src = data.img;
  if (preview) get('save').hidden = true;

  const video = get('clip');
  const playback = get('playback');
  let playId = 0;
  let speaking = false;
  function stop() {
    playId++;
    if (speaking) window.speechSynthesis.cancel();
    speaking = false;
    if (!video.hidden) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    video.hidden = true;
    get('portrait').hidden = false;
    get('stop').hidden = true;
    playback.textContent = '';
  }
  function speak(text, id) {
    const speech = window.speechSynthesis;
    const language = navigator.language.split('-')[0];
    const voice = speech?.getVoices().find(v => v.localService && v.lang.split('-')[0] === language);
    const finish = () => {
      if (id !== playId) return;
      speaking = false;
      get('stop').hidden = true;
      playback.textContent = '';
    };
    const unavailable = () => {
      if (id !== playId) return;
      finish();
      playback.textContent = 'No local voice is available. You can read the text on the card.';
    };
    if (!voice || !window.SpeechSynthesisUtterance) return unavailable();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.onend = finish;
    utterance.onerror = unavailable;
    get('stop').hidden = false;
    speaking = true;
    speech.speak(utterance);
  }
  window.speechSynthesis?.getVoices();
  function say(index) {
    stop();
    const id = playId;
    const text = index === 0 ? data.intro : index > 0 ? data.faq[index - 1].answer :
      (data.email ? 'Please email me for more information.' : 'Please choose one of the topics above.');
    get('answer').textContent = index === 0 ? '' : text;
    if (!data.videos[index]) return speak(text, id);
    video.src = data.videos[index];
    video.hidden = false;
    get('stop').hidden = false;
    get('portrait').hidden = true;
    video.play().catch(() => {
      if (playId !== id) return;
      stop();
      playback.textContent = 'The video could not play. Trying a local voice.';
      speak(text, playId);
    });
  }
  get('stop').onclick = stop;
  get('speak').onclick = () => say(0);

  const common = new Set('what how where when why who do does is are the a an i your you my can me about please tell to of for and'.split(' '));
  const index = new MiniSearch({
    fields: ['topic'],
    processTerm(word) {
      const term = word.toLocaleLowerCase();
      return common.has(term) ? null : term;
    },
  });
  data.faq.forEach(({topic}, i) => {
    index.add({id: i + 1, topic});
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = topic;
    button.onclick = () => say(i + 1);
    get('topics').appendChild(button);
  });
  get('form').onsubmit = e => {
    e.preventDefault();
    e.stopPropagation();
    const question = get('question').value.trim().toLocaleLowerCase();
    const exact = data.faq.findIndex(item => item.topic.toLocaleLowerCase() === question);
    if (exact >= 0) return say(exact + 1);
    const [first, second] = index.search(question, {fuzzy: term => term.length >= 6 ? 1 : false});
    if (second && first.score === second.score) {
      stop();
      get('answer').textContent = 'Several topics match. Choose the one you meant above.';
    } else say(first?.id ?? -1);
  };

  if (data.email) {
    get('messages').hidden = false;
    get('recipient').textContent = data.email;
    const allowed = get('allow'), message = get('message'), report = get('delivery');
    message.oninput = () => { allowed.checked = false; report.textContent = ''; };
    if (preview) {
      get('compose').querySelector('button').textContent = 'Preview message';
    }
    get('compose').onsubmit = e => {
      e.preventDefault();
      e.stopPropagation();
      const body = message.value.trim();
      if (!body || !allowed.checked) {
        report.textContent = 'Write a message and check the permission box first.';
        return;
      }
      allowed.checked = false;
      if (preview) {
        report.textContent = 'Preview only. The visitor’s email draft would contain this message only.\n' + body;
        return;
      }
      const address = encodeURIComponent(data.email).replace('%40', '@');
      report.textContent = 'Send the draft in your email app. If it did not open, copy your message and email the address above.';
      document.location.href = 'mailto:' + address + '?subject=Profile%20card%20message&body=' + encodeURIComponent(body);
    };
  }
  return stop;
}
