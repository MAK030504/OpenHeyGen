import type { Aspect } from '@openheygen/contracts';
import { ArrowRight, WandSparkles } from 'lucide-react';
import { useState } from 'react';
import { useCollection, useProjects } from '../../services.tsx';
import { handBrief } from '../agent/brief.ts';
import { screenPath, screens, type Screen } from './routes.ts';
import { Studio, TemplateGallery, Enterprise, AvatarGallery } from './creation.tsx';
import { Pricing, Integrations } from './catalog.tsx';
import { Translate } from './speech-translation.tsx';
import './product.css';
import {Computer} from './computer.tsx';
import {Research} from './research.tsx';
import {IdentityVault} from './identity-vault.tsx';
import './extensions.css';
import { Tools, TextTool, MediaTool } from './tools.tsx';
import Cleanup from '../cleanup/workspace.tsx';
import { CaptionTool } from './caption-tool.tsx';

function Agent() {
  const [prompt, set] = useState('');
  const example='Show a new teammate how to plan a project, set a deadline and invite colleagues.';
  const [aspect, shape] = useState<Aspect>('16:9');
  const [seconds, length] = useState(60);
  return (
    <form
      className="hp-box"
      onSubmit={(e) => {
        e.preventDefault();
        handBrief({ text: prompt.trim()||example, aspect, seconds });
      }}
    >
      <h2>
        <WandSparkles size={25} />
        Describe your video and prepare a plan for Studio
      </h2>
      <label className="hp-prompt">
        <textarea
          aria-label="Video prompt"
          required
          maxLength={500}
          placeholder={example}
          value={prompt}
          onChange={(e) => set(e.target.value)}
        />
        <small>{prompt.length}/500 characters</small>
      </label>
      <div className="hp-row">
        <select aria-label="Duration" value={seconds} onChange={(e) => length(Number(e.target.value))}>
          {[15, 30, 60].map((n) => (
            <option key={n} value={n}>
              {n}s
            </option>
          ))}
        </select>
        <select aria-label="Orientation" value={aspect} onChange={(e) => shape(e.target.value as Aspect)}>
          <option value="16:9">Landscape</option>
          <option value="9:16">Portrait</option>
          <option value="1:1">Square</option>
        </select>
        <button type="submit" className="hg-btn-cyan">
          Plan my video <ArrowRight size={17} />
        </button>
      </div>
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
            ? 'Choose a length and format. Review your brief with the scene planner, then edit each scene in Studio.'
            : 'Start with a video on your device or a project in this browser. Import subtitles or transcribe locally, then choose a source for translation.'}
        </p>
        {agent&&<a className="hg-btn-soft hx-agent-link" href="#/platform/mcp">Connect an agent</a>}
        <a className="hg-btn-cyan" href={agent ? '#/agent' : '#/translate'}>
          {agent ? 'Start a storyboard' : 'Open translator'}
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
  research: Research,
  'identity-vault':IdentityVault,
  tools:Tools,
  'ai-speech-cleanup': Cleanup,
  'talking-avatar':()=> <MediaTool audioFirst talking/>,
  'audio-to-video-converter':()=> <MediaTool audioFirst/>,
  'image-to-video':()=> <MediaTool audioFirst={false}/>,
  'text-to-video':TextTool,
  'ai-captions':CaptionTool,
  'ai-studio': Studio,
  'video-agent': () => <Split agent />,
  'video-translate': () => <Split agent={false} />,
  avatars: AvatarGallery,
  templates: TemplateGallery,
  enterprise: Enterprise,
  pricing: Pricing,
  integrations: Integrations,
};
export default function Product({ screen }: { screen: Screen }) {
  const Body = sections[screen];
  return (
    <main className={'hp hp-' + screen} data-screen={screen}>
      <Body />
      <Stats />
      <section className="hp-related">
        <h2>Explore the platform</h2>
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
        <details>
          <summary>Where are my videos saved?</summary>
          <p>
            Projects and exports live in this browser on this device. Save project files from Projects and download finished videos
            from Exports before clearing browser storage.
          </p>
        </details>
        <details>
          <summary>When do I need an AI source?</summary>
          <p>
            Edit projects and use your own recordings locally. To generate speech, animate a real photo or translate scripts, configure
            a compatible source. External services may charge separately.
          </p>
        </details>
      </section>
    </main>
  );
}
