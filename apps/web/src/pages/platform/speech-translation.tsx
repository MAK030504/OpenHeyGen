import { FileVideo, ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { inspect, useFile } from '../../modules/common/files.tsx';
import { LANGUAGES } from '../common/languages.ts';
import { publicFile } from '../common/public-file.ts';
import { useTask } from '../common/use-task.ts';
import { handVideo } from '../translate/transfer.ts';

export function Translate() {
  const f = useFile(),
    task = useTask();
  const [language, select] = useState('English');
  const [url, paste] = useState('');
  const submit = () =>
    task.run(async ({ signal }) => {
      const media = f.media ?? (await inspect(await publicFile(url, 512, signal), new URL(url).hostname));
      signal.throwIfAborted();
      handVideo(media, language);
    });
  return (
    <form
      className="hp-box"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h2>Set up a language version</h2>
      {f.input}
      {f.media ? (
        <div className="hp-video">
          <video playsInline controls src={f.url} />
          <button
            type="button"
            className="hg-btn-soft"
            onClick={() => {
              f.reset();
              paste('');
            }}
          >
            Change video
          </button>
        </div>
      ) : (
        <>
          <button className="hp-drop" type="button" disabled={task.busy} onClick={f.choose} {...f.drop}>
            <FileVideo />
            <b>Upload a video</b>MP4, MOV or WebM up to 512 MB
          </button>
          <label>
            Or paste a direct link to your video
            <input
              type="url"
              placeholder="https://example.org/video.mp4"
              aria-label="Direct video link"
              value={url}
              onChange={(e) => paste(e.target.value)}
              disabled={task.busy}
            />
          </label>
          {url && <small>Continuing requests this file from its host without credentials. Video sharing pages are unsupported.</small>}
        </>
      )}
      {task.error && <p role="alert">{task.error}</p>}
      <div className="hp-row">
        <select aria-label="Translate to" value={language} onChange={(e) => select(e.target.value)}>
          {LANGUAGES.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        {task.busy ? (
          <button type="button" className="hg-btn-soft" onClick={task.cancel}>
            Cancel
          </button>
        ) : (
          <button className="hg-btn-cyan" type="submit" disabled={!f.media && !url.trim()}>
            Review the source <ArrowRight size={17} />
          </button>
        )}
      </div>
    </form>
  );
}
