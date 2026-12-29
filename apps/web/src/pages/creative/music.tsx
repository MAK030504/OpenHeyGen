/** The Music tab. Auto asks one thing at a time, Pro shows a control desk. */
import { ArrowRight, SlidersHorizontal, WandSparkles } from 'lucide-react'
import { useScore } from './score-job.tsx'
import { draftProject, openNew } from '../common/projects.ts'
import { useTabDraft } from '../common/tab-draft.ts'
import { useApp, useAssetState, useCollection } from '../../services.tsx'
import { progressText, useTask } from '../common/use-task.ts'
import { writeDraft } from '../common/draft-text.ts'
import { Switch } from './drop.tsx'

export function SavedScores() {
  const assets = useCollection('assets')
  const scores = assets?.filter((a) => a.kind === 'audio' && (a.creative?.kind==='music' ||
    (!a.creative && !a.consent && !a.sound && a.blob.type==='audio/mpeg' && a.name.startsWith('Score · ')))) ?? []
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
  const {url, error} = useAssetState(id)
  const {store} = useApp()
  const task = useTask()
  if (error) return <p role="alert">Could not open {name}. Reload to check your saved files.</p>
  return url ? (
    <div className="pg-row">
      <audio controls preload="metadata" src={url} aria-label={name} style={{maxWidth:'100%'}} />
      <a href={url} download="score.mp3" style={{overflowWrap:'anywhere'}}>
        Download MP3 · {name}
      </a>
      <button className="cr-tool" disabled={task.busy} title="Start a new project with this music" onClick={()=>void task.run(async ()=>{
        const project = draftProject({title:name})
        project.music = {assetId:id,name,volume:.3}
        await openNew(store,project)
      })}>Use in Studio</button>
      {task.error && <p role="alert">{task.error}</p>}
    </div>
  ) : null
}

const ENERGY = ['Auto', 'Ambient', 'Calm', 'Building', 'Driving', 'Peak']
const LENGTH = ['1m', '2m', '3m', '4m', '5m']
const KEYS = {
  Genre: ['Lo-fi', 'Pop', 'Cinematic', 'Hip hop', 'Electronic', 'Acoustic', 'Rock', 'Jazz'],
  Mood: ['Upbeat', 'Chill', 'Epic', 'Dreamy', 'Dark', 'Romantic'],
  Instruments: ['Piano', 'Guitar', 'Strings', 'Synths', 'Drums', 'Bass', 'Brass', 'Choir'],
}
const VOICES = ['Female lead', 'Male lead', 'Duet', 'Rap', 'Soft and breathy', 'Powerful belt']
const PROMPT_LIMIT = 511
const LYRICS_LIMIT = 4095

const defaults = { mode:'Auto' as 'Auto'|'Pro', tempo:0, energy:0, length:0, sung:false, on:[] as string[], step:1, lyrics:'' }
const tags = [...Object.values(KEYS).flat(), ...VOICES]
function valid(d:typeof defaults) {
  return ['Auto','Pro'].includes(d.mode) && Number.isInteger(d.tempo) && (!d.tempo || d.tempo>=60 && d.tempo<=180)
    && Number.isInteger(d.energy) && !!ENERGY[d.energy] && Number.isInteger(d.length) && !!LENGTH[d.length]
    && [1,2,3].includes(d.step) && d.lyrics.length<=6000 && d.on.length<=tags.length && d.on.every(v=>tags.includes(v))
}

export function MusicCard({ id, text, onText }: { id: string; text: string; onText: (t: string) => void }) {
  const task = useTask(),
    app = useApp()
  const score = useScore()
  const {draft,patch} = useTabDraft('music-controls',defaults,valid)
  const {mode,energy,length,sung,on,step,lyrics} = draft
  const pro = mode === 'Pro'
  const writer = app.bound('script')
  const hint = 'Soft rain on a tin roof and a slow piano'
  const tempo = draft.tempo || null
  const advance = (step:number)=>patch({step})
  const setTempo = (tempo:number)=>patch({tempo})
  const setEnergy = (energy:number)=>patch({energy})
  const setLength = (length:number)=>patch({length})
  const setSung = (sung:boolean)=>patch({sung})
  const edit = (lyrics:string)=>patch({lyrics})
  const prompt = [
    text.trim(), ...on.filter(v=>sung || !VOICES.includes(v)), energy ? ENERGY[energy] + ' energy' : '',
  ].filter(Boolean).join(', ')
  const tooLong = prompt.length>PROMPT_LIMIT || sung && lyrics.length>LYRICS_LIMIT
  const generate = () => score.start({prompt,lyrics:sung ? lyrics : '',tempo,seconds:60*(1+length)})
  const flip = (k:string)=>patch({on:on.includes(k)?on.filter(x=>x!==k):[...on,k]})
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
            {[1,2,3].map(n=><i key={n} style={step===n ? {width:20,background:'var(--blue)'} : {width:8,background:'var(--line-strong)'}} />)}
            Step {step} of 3
          </span>
        )}
        <Switch
          label="Way of working"
          value={mode}
          onChange={(mode:'Auto'|'Pro')=>patch({mode})}
          options={[
            { value: 'Auto', label: 'Auto', icon: WandSparkles },
            { value: 'Pro', label: 'Pro', icon: SlidersHorizontal },
          ]}
        />
      </div>
      <p className="small muted">Describe an original soundtrack, then save it for your video.</p>
      {score.panel}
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
        maxLength={PROMPT_LIMIT}
        value={text}
        onChange={(e) => onText(e.target.value)}
      />
      {prompt.length>PROMPT_LIMIT && <p role="alert">Shorten the description or remove style choices by {prompt.length-PROMPT_LIMIT} characters.</p>}
      {!text && <button className="cr-tool" onClick={()=>onText(hint)}>Try a rainy day</button>}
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
                    onClick={() => setTempo(tempo === null ? 110 : 0)}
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
          maxLength={LYRICS_LIMIT}
          readOnly={task.busy}
          onChange={(e) => edit(e.target.value)}
        />
      ) : null}
      {pro || step === 3 ? (
        <>
          {sung && !lyrics.trim() && <p className="small muted">Add original lyrics or switch vocals off.</p>}
          {sung && lyrics.length>LYRICS_LIMIT && <p role="alert">Shorten the lyrics to 4,095 characters.</p>}
          {task.busy && <p role="status">{progressText(task.progress, 'Writing your lyrics…')}</p>}
          {task.warning && <p role="alert">{task.warning}</p>}
          <div className="cr-tools">
            {sung && (!writer?.adapter.script ? (
              <a href="#/settings?stage=script">Connect a writer for lyrics</a>
            ) : <button
              className="cr-tool"
              disabled={!text.trim() || task.busy || score.busy || score.pending}
              onClick={() =>
                void task.run(async ({ signal, onProgress }) => {
                  if (lyrics.trim() && !confirm('Replace your current lyrics with a new draft?')) return
                  const draft = await writeDraft(app, 'Write original lyrics only, no music, under 4,096 characters. ' + text, signal, undefined, onProgress)
                  if (draft.length>LYRICS_LIMIT) throw Error('The writer returned too many lyrics. Ask for a shorter song and try again.')
                  if (draft) edit(draft)
                })
              }
            >
              <WandSparkles size={14} />
              Write lyrics
            </button>)}
            {task.error ? <p role="alert">{task.error}</p> : null}
            {task.busy ? <button className="cr-go" onClick={task.cancel}>Stop writing</button>
              : !score.pending && <button className="cr-go"
                disabled={!text.trim() || tooLong || !score.ready || score.busy || sung && !lyrics.trim()}
                onClick={() => void generate()}>Generate</button>}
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
