/** Splits a script with "Name: words" lines into turns for two speakers. */
export interface Turn { speaker: 0 | 1; text: string }
export interface Talk { names: string[]; turns: Turn[]; error: string | null }

/** A name is short and has no sentence punctuation, so "Here is the thing: it works" stays speech. */
const LINE = /^\s*(?:\*\*)?([\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]{0,29}?)(?:\*\*)?\s*[:：](?:\*\*)?\s*(.*)$/u;

export function parseTalk(script: string): Talk {
  const names: string[] = []; const turns: Turn[] = [];
  const fail = (error: string): Talk => ({ names, turns: [], error });
  for (const raw of script.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim(); if (!line) continue;
    const found = LINE.exec(line);
    const named = found && found[1]!.split(/\s+/).length <= 3 && !/^\/\//.test(found[2]!) ? found : null;
    if (!named) {
      const last = turns.at(-1);
      if (!last) return fail('Start the first line with a name and a colon, such as "Host: Welcome".');
      last.text = `${last.text} ${line}`.trim(); continue;
    }
    const name = named[1]!.trim(); let at = names.findIndex((n) => n.toLowerCase() === name.toLowerCase());
    if (at < 0) {
      if (names.length === 2) return fail(`There are more than two speakers: ${[...names, name].join(', ')}. A podcast here has two.`);
      at = names.push(name) - 1;
    }
    turns.push({ speaker: at as 0 | 1, text: named[2]!.trim() });
  }
  const spoken = turns.filter((t) => t.text);
  if (turns.length && names.length < 2) return fail('Add a second speaker: start their lines with another name and a colon.');
  return { names, turns: spoken, error: null };
}
