import type { AppServices } from '../../services.tsx';
import { parseScript } from './script-text.ts';

export async function readDocument(file: File) {
  if (!/\.(txt|md|markdown|vtt|srt)$/i.test(file.name) || file.size > 1048576)
    throw Error('Choose a TXT, Markdown, SRT or VTT document up to 1 MB.');
  const text = parseScript(await file.text(), file.name).join('\n\n');
  if (!text) throw Error('No text found. Try another file.');
  return text;
}

export async function writeDraft(app: AppServices, instruction: string, signal: AbortSignal, seconds?: number) {
  const source = app.bound('script');
  if (!source?.adapter.script) throw Error('Choose a script writer in AI sources first.');
  const { name, dataSent, location } = source.adapter.manifest;
  if (
    location === 'remote' &&
    !confirm(`Send your text to ${name}? ${dataSent} This source may charge your account. The exact price is unknown.`)
  )
    return '';
  const result = await source.adapter.script.write(
    { instruction, targetSeconds: seconds },
    { credentials: source.credentials, signal },
  );
  signal.throwIfAborted();
  const draft = result.scenes
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n\n');
  if (!draft) throw Error('The writer returned no text. Try a more specific request.');
  return draft;
}
