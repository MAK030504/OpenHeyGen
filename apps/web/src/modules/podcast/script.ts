/** Podcastfy saves each turn between Person1 / Person2 tags, sometimes without newlines. */
export function podcastfyDialogue(text: string) {
  if (!/<Person[12]>/i.test(text)) return text;
  return text.replace(/<Person([12])>/gi, (_, speaker) => speaker === '1' ? '\nHost: ' : '\nGuest: ')
    .replace(/<\/Person[12]>/gi, '').trim();
}

export function turns(text: string) {
  const out: { speaker: 0 | 1; text: string }[] = [];
  let speaker: 0 | 1 = 0;
  let newTurn = false;
  for (const line of podcastfyDialogue(text).split(/\r?\n/)) {
    const label = /^\s*(?:\*\*)?(host|guest)(?:\*\*)?\s*:(?:\*\*)?\s*/i.exec(line);
    if (label) {
      speaker = label[1]!.toLowerCase() === 'guest' ? 1 : 0;
      newTurn = true;
    }
    const value = line.slice(label?.[0].length ?? 0).trim();
    if (!value) continue;
    const previous = out.at(-1);
    if (previous && !newTurn) previous.text += ' ' + value;
    else out.push({ speaker, text: value });
    newTurn = false;
  }
  if (!out.length) throw Error('Write dialogue after the speaker names.');
  if (out.length > 200) throw Error('Use up to 200 speaker turns per episode.');
  return out;
}

/** A small writer may omit labels. Keep its words, make turn assignment
 * explicit for review and never silently assign all lines to the host. */
export function reviewDialogue(scenes:string[]) {
  let next:0|1=0;
  const lines=scenes.flatMap(s=>s.split(/\n+/)).map(s=>s.trim()).filter(Boolean).map(line=>{
    const label=/^\s*(?:\*\*)?(host|guest)(?:\*\*)?\s*:(?:\*\*)?\s*/i.exec(line);
    const who=label ? (label[1]!.toLowerCase()==='guest'?1:0) : next;
    next=who===0?1:0;
    return (who?'Guest: ':'Host: ')+line.slice(label?.[0].length ?? 0);
  });
  return lines.join('\n');
}
