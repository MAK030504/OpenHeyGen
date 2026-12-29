// SCORM launch and lifecycle use pipwerks. Persist actual played intervals, never the furthest seek.
function connectCourse({ version, scenes, threshold, revision }, video, status) {
  pipwerks.debug.isActive = false;
  const api = pipwerks.SCORM;
  api.version = version;
  api.handleExitMode = false;
  try {
    if (!api.init()) throw Error();
  } catch {
    status.textContent = 'Preview only. Launch from your learning system to save progress.';
    return null;
  }
  const legacy = version === '1.2';
  const base = legacy ? 'cmi.core.' : 'cmi.';
  const locationKey = base + (legacy ? 'lesson_location' : 'location');
  let previous;
  try { previous = JSON.parse(api.get('cmi.suspend_data')); } catch { /* First visit */ }
  const same = previous?.revision === revision;
  const resume = same ? Number(api.get(locationKey)) || 0 : 0;
  const pairs = value => Array.isArray(value) ? value.filter(pair => Array.isArray(pair) && pair.length === 2) : [];
  let played = same ? pairs(previous.played).filter(([a,b]) => Number.isFinite(a) && a >= 0 && Number.isFinite(b) && b > a) : [];
  const grades = new Map(same ? pairs(previous.grades).filter(([i,ok]) =>
    Number.isInteger(i) && scenes[i]?.quiz && typeof ok === 'boolean') : []);
  let active = same && Number.isInteger(previous.active) ? previous.active : 0;
  let last = 0;
  function save() {
    if (!api.connection.isActive || !Number.isFinite(video.duration) || !video.duration) return;
    const duration = Math.round(video.duration*1000);
    const ranges = played.map(([start,end]) => [start, Math.min(duration, end)]).filter(([a,b]) => b>a);
    for (let i=0; i<video.played.length; i++) {
      ranges.push([Math.round(video.played.start(i)*1000), Math.round(video.played.end(i)*1000)]);
    }
    const union = [];
    for (const [start, end] of ranges.sort((a,b) => a[0]-b[0])) {
      const tail = union.at(-1);
      if (!tail || tail[1] < start) union.push([start, end]);
      else tail[1] = Math.max(tail[1], end);
    }
    played = union;
    const total = union.reduce((sum,[start,end]) => sum + end - start, 0);
    const progress = Math.min(1, total / duration);
    const complete = progress >= threshold/100;
    const score = [...grades.values()].filter(Boolean).length / (grades.size || 1);
    const writes = [];
    const set = (key, value) => writes.push(api.set(key, String(value)));
    if (grades.size) {
      set(base+'score.min', 0);
      set(base+'score.max', 100);
      set(base+'score.raw', Math.round(score * 100));
      if (!legacy) {
        set('cmi.score.scaled', score.toFixed(5));
        set('cmi.success_status', score === 1 ? 'passed' : 'failed');
      }
    }
    if (legacy) set('cmi.core.lesson_status', complete ? grades.size ? score === 1 ? 'passed' : 'failed' : 'completed' : 'incomplete');
    else {
      set('cmi.progress_measure', progress.toFixed(5));
      set('cmi.completion_status', complete ? 'completed' : 'incomplete');
    }
    set(base+'exit', complete ? (legacy ? '' : 'normal') : 'suspend');
    set(locationKey, video.currentTime.toFixed(3));
    const state = JSON.stringify({ revision, active, played: union, grades: [...grades] });
    if (state.length <= (legacy ? 4096 : 64000)) set('cmi.suspend_data', state);
    else writes.push(false);
    const committed = api.save();
    status.textContent = committed && writes.every(Boolean)
      ? Math.floor(progress*100)+'% watched · '+(complete ? 'Complete' : threshold+'% needed')+
        (grades.size ? ' · Quiz score '+Math.round(score*100)+'%' : '')
      : 'Progress could not be saved. Check your learning system connection.';
    last = Date.now();
  }
  for (const event of ['pause', 'ended', 'seeked']) video.addEventListener(event, save);
  video.addEventListener('timeupdate', () => { if (Date.now()-last >= 3000) save(); });
  addEventListener('pagehide', () => { save(); api.quit(); }, { once: true });
  return {
    resume, active, save,
    enter(index) { active = index; },
    grade(index, ok) {
      if (scenes[index]?.quiz) grades.set(index, ok);
      save();
    }
  };
}
