// Shared by downloadable HTML and SCORM. This file runs in the exported page, outside React.
(async () => {
  const v = document.querySelector('video'), box = document.querySelector('section');
  const status = document.querySelector('[role=status]');
  let lesson = JSON.parse(document.querySelector('#lesson').textContent);
  try {
    if (lesson.update) {
      const response = await fetch(lesson.update, { cache: 'no-store', credentials: 'omit', redirect: 'error' });
      if (!response.ok) throw Error();
      const update = await response.json();
      if (!/^video\.(mp4|webm)$/.test(update.video) || !Array.isArray(update.scenes) || !update.scenes.length ||
          typeof update.revision !== 'string' || !update.revision || update.scenes.length > 1000) throw Error();
      for (const scene of update.scenes) {
        if (!Number.isFinite(scene.start) || !Number.isFinite(scene.end) || scene.end <= scene.start ||
            !Array.isArray(scene.actions) || scene.actions.some(a => a.url ? !/^https:\/\//i.test(a.url)
              : !Number.isInteger(a.destination) || !update.scenes[a.destination])) throw Error();
      }
      const video = new URL(update.video, lesson.update);
      video.searchParams.set('revision', update.revision);
      lesson = { ...lesson, scenes: update.scenes, revision: update.revision, video: video.href };
    }
    const { scenes } = lesson;
    const course = lesson.version && connectCourse(lesson, v, status);
    let current, held = false, animation;
    function add(tag, text) {
      const el = document.createElement(tag);
      el.textContent = text;
      box.append(el);
      return el;
    }
    function focus() {
      (box.querySelector('input:enabled,button:enabled,a') || v).focus();
    }
    function enter(scene) {
      current = scene;
      if (course) course.enter(scenes.indexOf(scene));
      held = false;
      v.controls = true;
      box.replaceChildren();
      const { accent = '#88e2ff', font = 'system-ui', position = 'bottom' } = scene.style || {};
      box.style.fontFamily = font;
      box.className = position;
      box.style.setProperty('--accent', accent);
      const [r,g,b] = [1,3,5].map(i => parseInt(accent.slice(i, i+2), 16));
      box.style.setProperty('--ink', r*.299+g*.587+b*.114 > 145 ? 'black' : 'white');
      const quiz = scene.quiz;
      if (!quiz) return actions(scene);
      add('h2', quiz.question);
      const multi = quiz.answers.filter(a => a.correct).length > 1;
      add('p', multi ? 'Select all correct answers' : 'Choose one answer');
      const choices = quiz.answers.map(answer => {
        const label = add('label', answer.label), el = document.createElement('input');
        el.type = multi ? 'checkbox' : 'radio';
        el.name = 'answer';
        label.prepend(el);
        return el;
      });
      const check = add('button','Check answer'), feedback = add('p','');
      check.onclick = () => {
        if (!choices.some(c => c.checked)) { feedback.textContent = 'Select an answer first.'; return focus(); }
        const ok = choices.every((c,i) => c.checked === quiz.answers[i].correct);
        feedback.textContent = (ok ? 'Correct. ' : 'Try again. ') + quiz.explanation;
        if (course) course.grade(scenes.indexOf(scene), ok);
        if (ok) {
          check.disabled = true;
          choices.forEach(c => c.disabled = true);
          actions(scene);
        }
        focus();
      };
    }
    function jump(scene) {
      enter(scene);
      v.currentTime = scene.start;
      focus();
      v.play().catch(() => v.focus());
    }
    function actions(scene) {
      if (scene.actions.length) {
        add('h2', scene.actions[0].question || 'What would you like to see next?');
        for (const action of scene.actions) {
          if (!action.url) add('button', action.label).onclick = () => jump(scenes[action.destination]);
          else if (/^https:\/\//i.test(action.url)) {
            const link = add('a', action.label + ' ↗');
            link.href = action.url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
          }
        }
      }
      if ((scene.quiz || scene.actions.length) && scene.actions.every(a => a.url)) {
        const next = scenes[scenes.indexOf(scene)+1];
        add('button', next ? 'Continue' : 'Restart').onclick = () => jump(next || scenes[0]);
      }
    }
    function update() {
      const t = v.currentTime;
      // Crossing a mandatory decision by dragging the native scrubber or dropping frames must still pause.
      const pending = scenes.find(s => s.wait && s.start > current.start && t >= s.end);
      if (!current.wait && pending) enter(pending);
      const end = current === scenes.at(-1) ? v.duration : Math.min(current.end, v.duration || Infinity);
      if (current.wait && (held || t >= end || v.ended)) {
        v.pause();
        if (!held) { held = true; v.controls = false; focus(); }
        if (t > end + .001) v.currentTime = end;
        return;
      }
      const scene = scenes.find(s => t < s.end) || scenes.at(-1);
      if (scene !== current) enter(scene);
    }
    function tick() {
      update();
      if (!v.paused) animation = requestAnimationFrame(tick);
    }
    v.onplay = () => { cancelAnimationFrame(animation); tick(); };
    v.onseeked = update;
    v.ontimeupdate = update;
    v.onended = update;
    v.onerror = () => { status.textContent = 'The video could not load. Check the course files or try again.'; };
    v.src = lesson.video;
    enter(scenes[0]);
    v.onloadedmetadata = () => {
      if (!course) return;
      const resume = Math.min(v.duration, Math.max(0, course.resume));
      const active = scenes[course.active];
      // A saved decision at the exact scene boundary must still be answered after reopening.
      if (resume) {
        enter(active?.wait && resume >= active.start && resume >= active.end - .001
          ? active : scenes.find(s => resume < s.end) || scenes.at(-1));
        v.currentTime = resume;
      }
      course.save();
    };
  } catch {
    status.textContent = 'This lesson could not open. Check the published course address and reload.';
  }
})();
