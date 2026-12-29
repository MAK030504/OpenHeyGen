import { useId } from 'react';
import { ModuleSetup } from '../../lib/local-module.tsx';
import { portraitId } from '../../lib/portrait.ts';
import { useApp } from '../../services.tsx';

interface MovementProps {
  illustrated: boolean;
  mouth: boolean;
  directions: boolean;
  disabled: boolean;
  prompt: string;
  onChange(value: string): void;
}

const examples = [
  ['Warm welcome', 'The speaker smiles warmly, looks straight ahead and nods once.'],
  ['Surprise', 'The speaker raises their eyebrows with surprise and leans in slightly.'],
  ['Steady gaze', 'The speaker stays composed, with a steady gaze and very little head movement.'],
] as const;

export function Movement({ illustrated, mouth, directions, disabled, prompt, onChange }: MovementProps) {
  const app = useApp();
  const id = useId();
  const options = app.providers.filter(p => p.manifest.stages.includes('talking-photo'));
  const selected = options.find(p => p.manifest.id === app.settings.sources['talking-photo']);
  const local = selected?.manifest.id === portraitId ? selected.talkingPhoto : undefined;
  const browser = selected?.manifest.location === 'browser';
  const paid = selected?.manifest.location === 'remote' ? selected.manifest : undefined;
  const ready = selected && app.isReady(selected);
  const setup = '#/settings?stage=talking-photo&advanced=1';
  return <div className="av-movement">
    <div>
      <label htmlFor={id}>Studio animation source</label>
      <select className="input" id={id} value={selected?.manifest.id ?? ''} disabled={disabled}
        onChange={e => app.updateSettings({ sources: { ...app.settings.sources, 'talking-photo': e.target.value } })}>
        {!selected && <option value="" disabled>Choose a source</option>}
        {options.map(({ manifest: source }) => <option value={source.id} key={source.id}>
          {source.location === 'browser' && illustrated ? 'Illustration in this browser' : source.name}
          {source.id === portraitId ? ' · Linux with NVIDIA' : source.location === 'remote' ? ' · Own key, may charge' : ''}
        </option>)}
      </select>
    </div>
    <p className="small muted">
      {browser ? illustrated ? mouth
        ? 'The illustrated mouth follows the volume of the voice. The eyes blink automatically.'
        : 'Voice animation is off. Choose Gentle or Lively to move the illustrated mouth and eyes.'
        : 'Photos stay still in the browser. Choose a model for lip sync or pick an illustrated presenter for simple mouth movement.'
        : local ? 'Use a clear portrait of one person. InfiniteTalk matches the face to the voice on your computer. Studio splits long recordings into parts of up to ' + local.maxSeconds + ' seconds and plays them in order.'
        : paid ? 'Studio sends your portrait and speech to ' + paid.name + ' when you generate. Review the estimated cost first.'
        : selected ? 'Studio sends the portrait and speech to your selected runner.' : 'Choose how the presenter should move.'}
      {' '}<a href={setup}>{!ready && paid ? 'Add your key' : 'Animation settings'}</a>
    </p>
    {local && !ready && (app.device
      ? <ModuleSetup id={portraitId} onReady={app.setPortraitReady} disabled={disabled} />
      : app.checking ? <p className="small" role="status">Checking this computer…</p>
        : <p className="small"><a href="#/settings?stage=image&advanced=1">Connect this computer</a> to see the download size and set up InfiniteTalk.</p>)}
    {directions && <>
      <label className="field">Expression and movement
        <input className="input" value={prompt} onChange={e => onChange(e.target.value)} disabled={disabled}
          maxLength={500} placeholder="A warm smile and a small nod" />
      </label>
      <div className="av-directions" role="group" aria-label="Movement examples">
        {examples.map(([name, text]) => <button type="button" key={name} disabled={disabled}
          aria-pressed={prompt === text} onClick={() => onChange(prompt === text ? '' : text)}>{name}</button>)}
      </div>
      <small className="muted">Optional directions apply to every scene. You can adjust them in Studio.</small>
    </>}
    {selected && !browser && !directions && <p className="small muted">This source chooses the movement automatically.</p>}
  </div>;
}
