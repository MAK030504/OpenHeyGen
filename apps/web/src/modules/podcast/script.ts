export function turns(text: string) {
  const out: { speaker: 0 | 1; text: string }[] = [];
  let speaker: 0 | 1 = 0;
  for (const line of text.split(/\r?\n/)) {
    const label = /^\s*(?:\*\*)?(host|guest)(?:\*\*)?\s*:(?:\*\*)?\s*/i.exec(line);
    if (label) speaker = label[1]!.toLowerCase() === 'guest' ? 1 : 0;
    const value = line.slice(label?.[0].length ?? 0).trim();
    if (!value) continue;
    const previous = out.at(-1);
    if (previous && previous.speaker === speaker && !label) previous.text += ' ' + value;
    else out.push({ speaker, text: value });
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
