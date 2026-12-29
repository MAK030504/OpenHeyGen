import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { movie } from '../../modules/common/convert.ts';
import { download } from '../common/format.ts';
import { messageOf, useTask } from '../common/use-task.ts';

const articles = [
  {
    name: 'Video',
    title: 'Can this browser export a video?',
    image: 'hero-ocean',
    href: '#/tool/image-to-video',
    action: 'Make an image video',
    text: 'Studio draws scenes onto a canvas. The browser encodes the frames and combines them with audio in an MP4 or WebM file. Test a one-second, 640 × 360 clip with a silent audio track on this device.',
  },
  {
    name: 'Avatars',
    title: 'What changes when you create a look?',
    image: 'avatar-presenter',
    href: '#/platform/identity-vault',
    action: 'Check portrait permissions',
    text: 'Framing and color adjustments run on pixels in the browser. Each saved look uses a new photo and keeps a separate permission record, so older scenes still refer to their original portrait.',
  },
  {
    name: 'Studio',
    title: 'How does a title follow the script?',
    image: 'hero-studio',
    href: '#/platform/ai-studio',
    action: 'Try the editable sample',
    text: 'A layer can follow the position of a spoken word. Studio updates that position when you insert text. If a word disappears, the timing inspector keeps the old timing and asks you to choose a replacement.',
  },
];
export function Research() {
  const [current, select] = useState(0),
    article = articles[current]!;
  const [results, set] = useState<{ name: string; blob?: Blob; error?: string }[]>([]);
  const task = useTask();
  const run = () =>
    task.run(async ({ signal }) => {
      set([]);
      for (const mp4 of [true, false]) {
        const name = mp4 ? 'MP4' : 'WebM';
        try {
          const audio = new AudioBuffer({ numberOfChannels: 1, sampleRate: 48000, length: 48000 });
          const blob = await movie(
            640,
            360,
            1,
            (ctx, time) => {
              ctx.fillStyle = '#052735';
              ctx.fillRect(0, 0, 640, 360);
              ctx.fillStyle = '#fff';
              ctx.font = 'bold 36px system-ui';
              ctx.fillText('OpenHeyGen • ' + name, 64, 172);
              ctx.fillStyle = '#61e4ff';
              ctx.fillRect(64, 210, 512 * (time + 1 / 24), 12);
            },
            signal,
            () => {},
            { audio, mp4 },
          );
          if (signal.aborted) return;
          set((old) => [...old, { name, blob }]);
        } catch (error) {
          if (signal.aborted) return;
          set((old) => [...old, { name, error: messageOf(error) }]);
        }
      }
    });
  return (
    <section className="hx-research">
      <h1>Engineering at OpenHeyGen. How video works in your browser</h1>
      <div className="hx-feature">
        <img alt="" src={'./showcase/' + article.image + '.jpg'} />
        <div>
          <span>Featured · {article.name}</span>
          <h2>{article.title}</h2>
          <p>{article.text}</p>
          {current === 0 ? (
            <button className="hg-btn-cyan" disabled={task.busy} onClick={() => void run()}>
              {task.busy ? 'Encoding…' : 'Test browser exports'} <ArrowRight size={17} />
            </button>
          ) : null}
        </div>
      </div>
      <div aria-live="polite">
        {current === 0 &&
          results.map((r) => (
            <p key={r.name}>
              {r.name} ·{' '}
              {r.blob ? (
                <button
                  className="hg-btn-soft"
                  onClick={() => download(r.blob!, 'encoder-test.' + r.name.toLowerCase())}
                >
                  Download {r.name} sample ({Math.round(r.blob.size / 1024)} KB)
                </button>
              ) : (
                r.error
              )}
            </p>
          ))}
      </div>
      <a href={article.href}>{article.action} →</a>
      <div className="hp-tabs">
        {articles.map((a, i) => (
          <button key={a.name} aria-pressed={current === i} onClick={() => select(i)}>
            {a.name}
          </button>
        ))}
      </div>
    </section>
  );
}
