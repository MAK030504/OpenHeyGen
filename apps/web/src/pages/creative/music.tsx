/** The Music tab. Auto asks one thing at a time, Pro shows a control desk. */
import { ArrowRight, SlidersHorizontal, WandSparkles } from 'lucide-react'
import { runScore } from '../../lib/media.ts'
import { useAssetUrl, useCollection } from '../../services.tsx'
export function SavedScores() {
  const assets = useCollection('assets')
  const scores = assets?.filter((a) => a.kind === 'audio' && a.name.startsWith('Score · ')) ?? []
  return (
    <section className="cr-made">
      <h2>Generated music</h2>
      {scores.length ? (
        scores.map((a) => <Score key={a.id} id={a.id} name={a.name} />)
      ) : (
        <p>Tracks you create with local ACE-Step appear here.</p>
      )}
    </section>
  )
}
function Score({ id, name }: { id: string; name: string }) {
  const url = useAssetUrl(id)
  return url ? (
    <div className="pg-row">
      <audio controls src={url} />
      <a href={url} download="score.mp3">
        {name}
      </a>
    </div>
  ) : null
}

import { useApp } from '../../services.tsx'
import { useTask } from '../common/use-task.ts'
import { writeDraft } from '../common/draft-text.ts'
import { Switch } from './drop.tsx'
import { useKept } from './kept.ts'

const ENERGY = ['Auto', 'Ambient', 'Calm', 'Building', 'Driving', 'Peak']
const LENGTH = ['1m', '2m', '3m', '4m', '5m']
const KEYS = {
  Genre: ['Lo-fi', 'Pop', 'Cinematic', 'Hip hop', 'Electronic', 'Acoustic', 'Rock', 'Jazz'],
  Mood: ['Upbeat', 'Chill', 'Epic', 'Dreamy', 'Dark', 'Romantic'],
  Instruments: ['Piano', 'Guitar', 'Strings', 'Synths', 'Drums', 'Bass', 'Brass', 'Choir'],
}
const VOICES = ['Female lead', 'Male lead', 'Duet', 'Rap', 'Soft and breathy', 'Powerful belt']

export function MusicCard({ id, text, onText }: { id: string; text: string; onText: (t: string) => void }) {
  const task = useTask(),
    app = useApp()
  const [mode, setMode] = useKept<'Auto' | 'Pro'>('music.mode', 'Auto')
  const pro = mode === 'Pro'
  const hint = 'Soft rain on a tin roof and a slow piano'
  const [tempo, setTempo] = useKept<number | null>('music.tempo', null)
  const [energy, setEnergy] = useKept('music.energy', 0)
  const [length, setLength] = useKept('music.length', 0)
  const [sung, setSung] = useKept('music.sung', false)
  const [on, setOn] = useKept<string[]>('music.on', [])
  const [step, advance] = useKept('score.step', 1),
    [lyrics, edit] = useKept('score.lyrics', '')
  const generate = () =>
    task.run(async ({ signal }) => {
      if (sung && !lyrics.trim()) throw Error('Add your own lyrics or turn vocals off.')
      if (
        !confirm(
          'Create an original track using local ACE-Step? Confirm you have rights to the description and lyrics.',
        )
      )
        return
      const prompt = [
        text.trim(),
        ...on.filter((v) => sung || !VOICES.includes(v)),
        energy ? ENERGY[energy] + ' energy' : '',
      ]
        .filter(Boolean)
        .join(', ')
      const blob = await runScore(
        { prompt, lyrics: sung ? lyrics : '', tempo, seconds: 60 * (1 + length), original: true },
        signal,
      )
      signal.throwIfAborted()
      await app.store.addAsset({ kind: 'audio', blob, name: 'Score · ' + text.trim().slice(0, 48) })
      app.toast('Saved to Media')
    })
  const flip = (k: string) => setOn((all) => (all.includes(k) ? all.filter((x) => x !== k) : [...all, k]))
  const key = (k: string, disabled = false) => (
    <button
      key={k}
      type="button"
      aria-pressed={on.includes(k) && !disabled}
      disabled={disabled}
      onClick={() => flip(k)}
    >
      <i aria-hidden="true" />
      {k}
    </button>
  )
  return (
    <div className={`cr-card cr-music ${pro ? 'cr-open' : ''}`}>
      <div className="cr-top">
        {pro ? (
          <label htmlFor={id}>Prompt</label>
        ) : (
          <span className="cr-steps">
            <i />
            <i />
            <i />
            Step {step} of 3
          </span>
        )}
        <Switch
          label="Way of working"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'Auto', label: 'Auto', icon: WandSparkles },
            { value: 'Pro', label: 'Pro', icon: SlidersHorizontal },
          ]}
        />
      </div>
      {pro ? null : (
        <h2>
          {
            ['What is your song about?', 'Pick the mood and instruments', 'Choose the length and vocals'][
              step - 1
            ]
          }
        </h2>
      )}
      <textarea
        id={id}
        aria-label="Prompt"
        placeholder={hint}
        value={text}
        onChange={(e) => onText(e.target.value)}
      />
      {pro ? (
        <>
          <div className="cr-desk">
            <div>
              <div className="cr-dials">
                <div className="cr-tempo">
                  <h3>Tempo</h3>
                  <Knob value={tempo} onChange={setTempo} />
                  <output>{tempo === null ? 'Auto' : `${tempo} BPM`}</output>
                  <button
                    type="button"
                    aria-label="Auto tempo"
                    aria-pressed={tempo === null}
                    onClick={() => setTempo((t) => (t === null ? 110 : null))}
                  >
                    <i aria-hidden="true" />
                    Auto
                  </button>
                </div>
                <Fader name="Energy" steps={ENERGY} value={energy} onChange={setEnergy} />
                <Fader name="Length" steps={LENGTH} value={length} onChange={setLength} blue />
              </div>
              <div className="cr-vocals">
                <h3>Vocals</h3>
                <button
                  type="button"
                  role="switch"
                  aria-checked={sung}
                  aria-label="Vocals"
                  onClick={() => setSung(!sung)}
                >
                  {sung ? 'On' : 'Off'}
                  <i aria-hidden="true" />
                </button>
                <div className="cr-keys" role="group" aria-label="Kind of voice">
                  {VOICES.map((v) => key(v, !sung))}
                </div>
              </div>
            </div>
            <div className="cr-kinds">
              {Object.entries(KEYS).map(([name, list]) => (
                <div key={name}>
                  <h3>{name}</h3>
                  <div className="cr-keys" role="group" aria-label={name}>
                    {list.map((k) => key(k))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : step === 2 ? (
        <div className="cr-kinds">
          {Object.entries(KEYS).map(([name, list]) => (
            <div key={name}>
              <h3>{name}</h3>
              <div className="cr-keys">{list.map((k) => key(k))}</div>
            </div>
          ))}
        </div>
      ) : step === 3 ? (
        <div className="pg-row">
          <select aria-label="Length" value={length} onChange={(e) => setLength(Number(e.target.value))}>
            {LENGTH.map((l, i) => (
              <option key={l} value={i}>
                {l}
              </option>
            ))}
          </select>
          <label>
            <input type="checkbox" checked={sung} onChange={(e) => setSung(e.target.checked)} /> Vocals
          </label>
        </div>
      ) : null}
      {!pro && step > 1 ? (
        <button className="cr-tool" onClick={() => advance(step - 1)}>
          Back
        </button>
      ) : null}
      {(pro || step === 3) && sung ? (
        <textarea
          aria-label="Lyrics"
          placeholder="Your original lyrics"
          value={lyrics}
          maxLength={6000}
          onChange={(e) => edit(e.target.value)}
        />
      ) : null}
      {pro || step === 3 ? (
        <>
          <p className="small muted">
            ACE-Step · local API on port 8001. Stopping the wait leaves the local job running.
          </p>
          <div className="cr-tools">
            <button
              className="cr-tool"
              disabled={!sung || !text.trim() || task.busy}
              onClick={() =>
                void task.run(async ({ signal }) => {
                  const draft = await writeDraft(app, 'Write original lyrics only, no music. ' + text, signal)
                  if (draft) edit(draft)
                })
              }
            >
              <WandSparkles size={14} />
              Write lyrics
            </button>
            {task.error ? <p role="alert">{task.error}</p> : null}
            <button
              className="cr-go"
              disabled={!text.trim() && !task.busy}
              onClick={task.busy ? task.cancel : () => void generate()}
            >
              {task.busy ? 'Stop waiting' : 'Generate'}
            </button>
          </div>
        </>
      ) : (
        <button className="cr-next" disabled={!text.trim()} onClick={() => advance(step + 1)}>
          Continue
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
const LOW = 60
const HIGH = 180
/** Drawn over a normal range field, so the arrow keys and screen readers work as usual. */
function Knob({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const turn = value === null ? 0 : ((value - LOW) / (HIGH - LOW)) * 270
  return (
    <div className="cr-knob" style={{ '--turn': `${turn}deg` } as object}>
      {Array.from({ length: 11 }, (_, i) => (
        <u key={i} style={{ rotate: `${i * 27 - 135}deg` }} />
      ))}
      <i />
      <b />
      <input
        type="range"
        aria-label="Tempo"
        aria-valuetext={value === null ? 'Auto' : `${value} beats per minute`}
        min={LOW}
        max={HIGH}
        value={value ?? LOW}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}
function Fader({
  name,
  steps,
  value,
  onChange,
  blue,
}: {
  name: string
  steps: string[]
  value: number
  onChange: (v: number) => void
  blue?: boolean
}) {
  return (
    <div className={`cr-fader ${blue ? 'cr-blue' : ''}`}>
      <h3>{name}</h3>
      <div style={{ '--at': value / (steps.length - 1) } as object}>
        <u />
        <i />
        <ol aria-hidden="true">
          {steps
            .map((s, i) => (
              <li key={s} className={i === value ? 'cr-on' : ''}>
                {s}
              </li>
            ))
            .reverse()}
        </ol>
        <input
          type="range"
          aria-label={name}
          aria-orientation="vertical"
          aria-valuetext={steps[value]}
          min={0}
          max={steps.length - 1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </div>
    </div>
  )
}
