/** Keep glossary markers from protectTranslation() out of the neural tokenizer.
 * The caller validates and restores every marker before a draft can be saved. */
export async function translatePhrases(line:string, translate:(part:string)=>Promise<string>) {
  const parts = line.split(/(OVG[0-9a-f]{8}T\d+X)/gu);
  for (let i=0; i<parts.length; i+=2) {
    const phrase = parts[i]!;
    if (!/\p{L}/u.test(phrase)) continue;
    const result = await translate(phrase.trim());
    if (!result.trim()) throw Error('No translation returned. Split this line or translate it manually.');
    parts[i] = phrase.replace(/\S[\s\S]*?(?=\s*$)/u,()=>result);
  }
  return parts.join('');
}
