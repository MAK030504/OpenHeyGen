// This module is also embedded verbatim in the downloaded page.
export function bindChoices(root, data) {
  const v = root.querySelector('video');
  const box = root.querySelector('section');
  const restart = root.querySelector('[data-restart]');
  const status = root.querySelector('[role="alert"]');
  let asked = false;
  let frame;
  function stopWatching() {
    if (frame !== undefined) v.cancelVideoFrameCallback(frame);
    frame = undefined;
  }
  function watch() {
    if (asked || data.at >= data.duration || !v.requestVideoFrameCallback) return;
    frame = v.requestVideoFrameCallback((_, info) => {
      frame = undefined;
      if (info.mediaTime >= data.at) show();
      else watch();
    });
  }
  function show() {
    if (asked) return;
    asked = true;
    stopWatching();
    v.pause();
    v.controls = false;
    box.hidden = false;
    box.querySelector('button,a')?.focus();
  }
  function begin() {
    stopWatching();
    asked = false;
    box.hidden = true;
    status.textContent = '';
    v.onloadedmetadata = null;
    v.pause();
    v.preload = 'auto';
    v.src = data.url;
    v.controls = true;
    if (!data.at) show();
    else {
      v.focus();
      watch();
    }
  }
  restart.onclick = begin;
  v.ontimeupdate = () => { if (data.at < data.duration && v.currentTime >= data.at) show(); };
  v.onended = show;
  v.onplay = () => { if (!box.hidden) v.pause(); };
  v.onerror = () => { status.textContent = 'The video could not play. Try opening it in a browser that supports this format.'; };
  const question = document.createElement('h2');
  question.textContent = data.ask;
  box.replaceChildren(question);
  box.className = data.side.toLowerCase();
  box.style.maxHeight = '100%';
  box.style.overflow = 'auto';
  const choices = data.choices.slice();
  if (choices.every(item => item.address)) {
    const end = data.at === data.duration;
    choices.push({text:end ? 'Replay' : 'Continue', time:end ? 0 : data.at});
  }
  for (const item of choices) {
    const button = document.createElement(item.address ? 'a' : 'button');
    button.textContent = item.text;
    if (item.address) {
      button.href = item.address;
      button.target = '_blank';
      button.rel = 'noopener noreferrer';
    } else button.onclick = () => {
      box.hidden = true;
      v.controls = true;
      const play = () => {
        v.onloadedmetadata = null;
        if (item.end) {
          v.currentTime = v.duration;
          restart.focus();
          return;
        }
        if (item.clip !== undefined) v.src = data.clips[item.clip];
        else v.currentTime = item.time || 0;
        v.focus();
        v.play().catch(error => {
          if (error.name !== 'AbortError') status.textContent = 'Press play to continue.';
        });
      };
      if (item.clip !== undefined || v.readyState) play();
      else v.onloadedmetadata = play;
    };
    box.append(button);
  }
  begin();
  return () => {
    stopWatching();
    v.ontimeupdate = v.onended = v.onplay = v.onerror = v.onloadedmetadata = restart.onclick = null;
    v.pause();
    v.removeAttribute('src');
    v.load();
  };
}
