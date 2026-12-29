// This module is also embedded verbatim in the downloaded page.
export function bindChoices(root, data) {
  const v = root.querySelector('video');
  const box = root.querySelector('section');
  const restart = root.querySelector('[data-restart]');
  let asked = false;
  function show() {
    if (asked) return;
    asked = true;
    v.pause();
    v.controls = false;
    box.hidden = false;
    box.querySelector('button')?.focus();
  }
  function begin() {
    asked = false;
    box.hidden = true;
    v.src = data.url;
    v.controls = true;
    if (!data.when) show();
    else v.focus();
  }
  restart.onclick = begin;
  v.ontimeupdate = () => { if (data.when === 1 && v.currentTime >= v.duration/2) show(); };
  v.onended = () => { if (data.when === 2) show(); };
  v.onplay = () => { if (!box.hidden) v.pause(); };
  v.onerror = () => { root.querySelector('[role="alert"]').textContent = 'The video could not play. Try opening it in a browser that supports this format.'; };
  const question = document.createElement('h2');
  question.textContent = data.ask;
  box.replaceChildren(question);
  box.className = data.side.toLowerCase();
  for (const item of data.choices) {
    const button = document.createElement('button');
    button.textContent = item.text;
    button.onclick = () => {
      if (item.goal === 'A web page') {
        window.open(item.address, '_blank', 'noopener,noreferrer');
        return;
      }
      box.hidden = true;
      v.controls = true;
      const play = () => {
        if (item.goal === 'End of the video') {
          v.currentTime = v.duration;
          restart.focus();
          return;
        }
        if (item.url) v.src = item.url;
        else v.currentTime = item.time || 0;
        v.focus();
        v.play().catch(() => v.focus());
      };
      if (v.readyState) play();
      else v.addEventListener('loadedmetadata', play, {once:true});
    };
    box.append(button);
  }
  begin();
  return () => {
    v.ontimeupdate = v.onended = v.onplay = v.onerror = restart.onclick = null;
    v.pause();
    v.removeAttribute('src');
    v.load();
  };
}
