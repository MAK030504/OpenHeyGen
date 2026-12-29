import type { Aspect } from '@openheygen/contracts';
import { ArrowRight, WandSparkles } from 'lucide-react';
import { useTabDraft } from '../common/tab-draft.ts';
import { useAttachments } from '../common/attachments.tsx';
import { useApp, useCollection, useProjects } from '../../services.tsx';
import { handBrief, LENGTHS, planScenes } from '../agent/brief.ts';
import { progressText, useTask } from '../common/use-task.ts';
import { DataNote } from '../common/sources.tsx';
import { screenPath, screens, type Screen } from './routes.ts';
import { Studio } from './creation.tsx';
import { Integrations } from './catalog.tsx';
import { Translate } from './speech-translation.tsx';
import './product.css';
import {Computer} from './computer.tsx';
import { PortraitGallery, FaceSwapTool, LipSyncTool } from './portrait-tools.tsx';
import { GeneratedVideo } from './generated-video.tsx';
import { VoiceCloning, VoiceGenerator } from './speech-tools.tsx';
import {IdentityVault} from './identity-vault.tsx';
import './extensions.css';
import { TextTool } from './script-tool.tsx';
import { Tools, MediaTool } from './tools.tsx';
import Cleanup from '../cleanup/workspace.tsx';
import { CaptionTool } from './caption-tool.tsx';

function Agent() {
  const example = 'Welcome to the team.\n\nStart by naming your project and choosing a deadline.\n\nInvite the people who will work with you.';
  const { draft, patch, clear } = useTabDraft<{ prompt: string; aspect: Aspect; seconds: number; local: boolean }>(
    'plan-intake', { prompt: '', aspect: '16:9', seconds: 0, local: false },
    value => ['16:9', '9:16', '1:1'].includes(value.aspect) && [0, ...LENGTHS].includes(value.seconds),
  );
  const { prompt, aspect, seconds, local } = draft;
  const task = useTask();
  const files = useAttachments(task.busy, () => {}, 'Documents become part of your brief. Pictures stay on this device.');
  const source = useApp().bound('script');
  const writer = source?.adapter;
  const text = [prompt, ...files.files.flatMap(f => 'scripts' in f ? f.scripts : [])].join('\n\n').trim();
  const onlyPictures = !text && files.attached;
  const write = !local && !!writer?.script && !onlyPictures;
  const valid = !files.busy && (!!text || onlyPictures);
  const make = () => task.run(async ctx => {
    if (text.length > 20_000) throw Error('Shorten the script and attached text to 20,000 characters and try again.');
    if (write && writer && writer.manifest.location !== 'browser' &&
      !confirm('Send your words and attached text to ' + writer.manifest.name + '? ' +
        writer.manifest.dataSent + ' The price is unknown. You may be charged.')) return;
    const scripts = onlyPictures ? [] :
      await planScenes({ text, seconds: seconds || 60, style: 'explainer' }, write ? source : null, ctx);
    ctx.signal.throwIfAborted();
    if (scripts.length > 1000 || files.files.filter(f => 'picture' in f).length > 1000)
      throw Error('Keep up to 1,000 scenes. Shorten the script or remove some pictures.');
    handBrief({ text: prompt.trim(), scripts, aspect, seconds: seconds || 60, silentSeconds: write ? 0 : seconds,
      localOnly: !write, files: files.files });
    clear();
  });
  return (
    <form
      className="hp-box"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) void make();
      }}
    >
      <h2>
        <WandSparkles size={25} />
        Your idea or script
      </h2>
      <label className="hp-prompt">
        <textarea
          aria-label="Video prompt"
          disabled={task.busy}
          maxLength={20000}
          placeholder={example}
          value={prompt}
          onChange={(e) => patch({ prompt: e.target.value })}
        />
        <small>{prompt.length}/20,000 characters</small>
      </label>
      <div className="ht-actions">
        <button type="button" className="hg-btn-soft" disabled={files.busy} onClick={() => patch({ prompt: example, local: true })}>Use example script</button>
        <button type="button" className="hg-btn-soft" disabled={files.busy} onClick={() => files.choose()}>Add pictures or text</button>
      </div>
      {files.picker}
      {writer?.script && !onlyPictures && <label className="pg-choice">
        <input type="checkbox" disabled={files.busy} checked={!local} onChange={e => patch({local: !e.target.checked})}/>
        Ask {writer.manifest.name} to write scenes
      </label>}
      {write ? <DataNote stage="script" /> : <small>
        {onlyPictures ? 'Make a silent slideshow from your pictures.' : 'Your words become captioned scenes on this device.'}
        {!writer?.script && <> <a href="#/settings?stage=script">Set up a writer for ideas</a></>}
      </small>}
      <div className="hp-row">
        <select aria-label="Duration" disabled={files.busy} value={write ? seconds || 60 : seconds} onChange={(e) => patch({ seconds: Number(e.target.value) })}>
          {!write && <option value={0}>Auto length</option>}
          {LENGTHS.map((n) => (
            <option key={n} value={n}>
              {n}s
            </option>
          ))}
        </select>
        <select aria-label="Orientation" disabled={files.busy} value={aspect} onChange={(e) => patch({ aspect: e.target.value as Aspect })}>
          <option value="16:9">Landscape</option>
          <option value="9:16">Portrait</option>
          <option value="1:1">Square</option>
        </select>
        <button type="submit" className="hg-btn-cyan" disabled={!valid}>
          Plan my video <ArrowRight size={17} />
        </button>
      </div>
      {task.busy && <div className="ht-actions">
        <span role="status">{progressText(task.progress, 'Preparing scenes…')}</span>
        <button type="button" className="hg-btn-soft" onClick={task.cancel}>Cancel</button>
      </div>}
      {task.error && <p role="alert">{task.error}</p>}
      {task.warning && <p role="status">{task.warning}</p>}
    </form>
  );
}

function Split({ agent }: { agent: boolean }) {
  return (
    <section className="hp-split">
      <div className="hp-copy">
        <nav aria-label="Breadcrumb">
          <a href="#/">Home</a>
          <ArrowRight size={15} />
          {agent ? 'AI Agent' : 'Translate a recording'}
        </nav>
        <h1>
          {agent ? (
            <>
              Sketch your <br/>next video <br/><em>scene by scene</em>
            </>
          ) : (
            <>
              A new language <br />
              for your video
            </>
          )}
        </h1>
        <p>
          {agent
            ? 'Turn your script, notes or pictures into a storyboard you can revise before opening Studio.'
            : 'Start with a video on your device or a project in this browser. Import subtitles or transcribe locally, then choose a source for translation.'}
        </p>
        {agent&&<a className="hg-btn-soft hx-agent-link" href="#/platform/mcp">Connect an agent</a>}
        <a className="hg-btn-soft" href={agent ? '#/agent' : '#/translate'}>
          {agent ? 'Open the planner' : 'Open translator'}
          <ArrowRight size={18} />
        </a>
      </div>
      {agent ? <Agent /> : <Translate />}
    </section>
  );
}
function Stats() {
  const projects = useProjects(),
    avatars = useCollection('avatars'),
    videos = useCollection('exports');
  return (
    <section className="hp-stats" aria-label="Saved in this browser">
      <a href="#/projects">
        <b>{projects?.length ?? '…'}</b>Local projects
      </a>
      <a href="#/avatars">
        <b>{avatars?.length ?? '…'}</b>Saved avatars
      </a>
      <a href="#/videos">
        <b>{videos?.length ?? '…'}</b>Exported videos
      </a>
    </section>
  );
}
const sections: Record<Screen, () => React.JSX.Element> = {
  mcp: Computer,
  permissions: IdentityVault,
  tools:Tools,
  'recording-cleanup': Cleanup,
  'talking-avatar':()=> <MediaTool audioFirst talking/>,
  'audio-to-video-converter':()=> <MediaTool audioFirst/>,
  'image-to-video': () => <GeneratedVideo mode="photo" />,
  'ai-animation-generator': () => <GeneratedVideo mode="animation" />,
  'ai-video-generator': () => <GeneratedVideo mode="video" />,
  'face-swap-video': FaceSwapTool,
  'create-ai-lip-sync-videos': LipSyncTool,
  'ai-voice-generator': VoiceGenerator,
  'ai-voice-cloning': VoiceCloning,
  'text-to-video':TextTool,
  'ai-captions':CaptionTool,
  'ai-studio': Studio,
  'video-agent': () => <Split agent />,
  'video-translate': () => <Split agent={false} />,
  avatars: PortraitGallery,
  integrations: Integrations,
};
export default function Product({ screen }: { screen: Screen }) {
  const Body = sections[screen];
  return (
    <main className={'hp hp-' + screen} data-screen={screen}>
      <Body />
      <Stats />
      <section className="hp-related">
        <h2>More tools</h2>
        <nav aria-label="Other products">
          {Object.entries(screens)
            .filter(([id]) => id !== screen)
            .map(([id, name]) => (
              <a key={id} href={screenPath(id)}>
                {name}
                <ArrowRight size={16} />
              </a>
            ))}
        </nav>
      </section>
    </main>
  );
}
