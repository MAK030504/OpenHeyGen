/** The Voice tab: what is said, who says it, and two parts that open inside the card. */
import {
  AudioLines,
  Check,
  ChevronDown,
  Info,
  Megaphone,
  Mic,
  Settings,
  TriangleAlert,
  Video,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { VoiceChoice } from '@openheygen/contracts'
import { decodeAudio, encodeWav } from '@openheygen/studio-core'
import { useApp } from '../../services.tsx'
import { VoiceDialog } from '../voices/dialog.tsx'
import { PlayVoice } from '../voices/sample.tsx'
import { money } from '../common/format.ts'
import { readDocument, writeDraft } from '../common/draft-text.ts'
import { SetupNotice, voiceChoice } from '../common/sources.tsx'
import { progressText, useTask } from '../common/use-task.ts'
import { CloudUp, Slant } from '../../shell/icons.tsx'

import { Drop, Switch } from './drop.tsx'
import { useKept } from './kept.ts'

const USUAL = { speed: 1, volume: 1, enhance: false, delivery: 0 }
function initial() {
  try {
    const v = JSON.parse(localStorage.getItem('voice-defaults-v1') || 'null')
    if (
      v &&
      Number.isFinite(v.speed) &&
      v.speed >= 0.5 &&
      v.speed <= 1.5 &&
      Number.isFinite(v.volume) &&
      v.volume >= 0 &&
      v.volume <= 1 &&
      [0, 1, 2].includes(v.delivery)
    )
      return { ...USUAL, ...v } as typeof USUAL
  } catch { return USUAL }
  return USUAL
}
async function videoLength(file: File) {
  const el = document.createElement('video')
  el.preload = 'metadata'
  el.src = URL.createObjectURL(file)
  try {
    await new Promise<void>((ok, no) => {
      el.onloadedmetadata = () => ok()
      el.onerror = () => no(Error('Cannot read the clip length.'))
    })
    if (!Number.isFinite(el.duration) || el.duration < 0.25 || el.duration > 600)
      throw Error('Choose a clip from 0.25 seconds to 10 minutes.')
    return el.duration
  } finally {
    URL.revokeObjectURL(el.src)
  }
}

export function VoiceCard({ id, text, onText }: { id: string; text: string; onText: (t: string) => void }) {
  const app = useApp(),
    task = useTask(),
    file = useRef<HTMLInputElement>(null)
  const current = app.bound('voice')?.adapter
  const initialVoice = current?.manifest.location === 'browser' ? current.voice?.defaultVoice : undefined
  const [voice, setVoice] = useKept<VoiceChoice | null>('voice.picked',
    initialVoice && current ? voiceChoice(current.manifest.id,initialVoice) : null),
    [choosing, choose] = useState(false)
  const [levels, change] = useKept('voice.levels', initial()),
    [blob, save] = useKept<Blob | null>('voice.result', null),
    [url, show] = useState('')
  useEffect(() => {
    if (!blob) return
    const src = URL.createObjectURL(blob)
    show(src)
    return () => URL.revokeObjectURL(src)
  }, [blob])
  const [target, adapt] = useKept('voice.target', 0),
    clip = useRef<HTMLInputElement>(null)
  const generate = () =>
    task.run(async (ctx) => {
      const source = app.bound('voice'),
        stage = source?.adapter.voice
      if (!source || !stage) throw Error('Set up a voice source first.')
      if (!voice || voice.providerId !== source.adapter.manifest.id) {
        choose(true)
        return
      }
      if (text.length > stage.maxChars)
        throw Error(`Use at most ${stage.maxChars} characters for this voice.`)
      const speed = Math.max(
        stage.speed?.min ?? 0.5,
        Math.min(stage.speed?.max ?? 2, levels.speed * ([1, 0.88, 1.12][levels.delivery] ?? 1)),
      )
      const req = { voiceId: voice.voiceId, text, speed },
        estimate = stage.estimate(req)
      if (
        (source.adapter.manifest.location === 'remote' || estimate.usd !== 0) &&
        !confirm(`Send this text to ${source.adapter.manifest.name}? Estimate: ${money(estimate)}`)
      )
        return
      const audio = await decodeAudio(
        (await stage.speak(req, { credentials: source.credentials, ...ctx })).audio,
      )
      ctx.signal.throwIfAborted()
      let gain = levels.volume
      if (levels.enhance) {
        let peak = 0
        for (const value of audio.samples) peak = Math.max(peak, Math.abs(value))
        if (peak) gain *= Math.min(4, 0.95 / peak)
      }
      const n = target ? Math.round(audio.sampleRate * target) : audio.samples.length
      const samples = new Float32Array(n)
      for (let i = 0; i < n; i++) {
        const at = (i * audio.samples.length) / n,
          j = Math.floor(at)
        samples[i] =
          gain *
          ((audio.samples[j] ?? 0) * (1 - at + j) +
            (audio.samples[j + 1] ?? audio.samples[j] ?? 0) * (at - j))
      }
      const wav = encodeWav({ ...audio, samples })
      save(wav)
      await app.store.addAsset({ kind: 'audio', name: 'Voice · ' + text.slice(0, 50), blob: wav, creative:{kind:'voice'} })
      app.toast('Saved voice to Media')
    })
  const [part, setPart] = useKept<'settings' | 'compare' | null>('voice.part', null)
  const flip = (p: 'settings' | 'compare') => setPart((now) => (now === p ? null : p))
  return (
    <div className={`cr-card cr-voice ${part ? 'cr-open' : ''}`}>
      <div className="cr-adds">
        <div className="cr-who">
          <PlayVoice label="Preview voice" voice={voice} onChoose={() => choose(true)} />
          <button type="button" onClick={() => choose(true)}>
            <b>{voice?.name ?? 'Pick a voice'}</b>
          </button>
        </div>
        <input
          hidden
          ref={file}
          type="file"
          accept=".txt,.md,.srt,.vtt"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void task.run(async () => onText(await readDocument(f)))
            e.target.value = ''
          }}
        />
        <button className="cr-add cr-up" onClick={() => file.current?.click()}>
          <i>
            <CloudUp size={20} />
          </i>
          <span>
            <b>Upload script</b>
          </span>
        </button>
        {choosing ? (
          <VoiceDialog
            open
            value={voice}
            onClose={() => choose(false)}
            onPick={(v) => {
              setVoice(v)
              choose(false)
            }}
          />
        ) : null}
      </div>
      <textarea
        id={id}
        aria-label="Script"
        placeholder="Type or paste the words you want to hear, or let Script Writer start them for you..."
        value={text}
        onChange={(e) => onText(e.target.value)}
      />
      <div className="cr-tools">
        <Drop
          label="Script Writer"
          className="cr-tool"
          align="start"
          gap={4}
          above
          box
          width={362}
          panel="cr-writer"
          trigger={
            <>
              <WandSparkles size={14} aria-hidden="true" />
              Script Writer
            </>
          }
        >
          {(close) => <Writer onText={onText} close={close} />}
        </Drop>
        <button
          type="button"
          className="cr-tool"
          aria-expanded={part === 'settings'}
          onClick={() => flip('settings')}
        >
          <Settings size={14} aria-hidden="true" />
          Voice Settings
        </button>
        <button
          type="button"
          className="cr-tool"
          aria-expanded={part === 'compare'}
          onClick={() => flip('compare')}
        >
          <Slant size={14} aria-hidden="true" />
          Compare
        </button>
        <input
          type="file"
          hidden
          ref={clip}
          accept="video/*"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void task.run(async () => adapt(await videoLength(f)))
          }}
        />
        <button
          type="button"
          className="cr-tool"
          role="switch"
          aria-checked={!!target}
          title="Match the duration of your clip by resampling. Pitch will also change."
          onClick={() => (target ? adapt(0) : clip.current?.click())}
        >
          <Video size={14} aria-hidden="true" />
          Video-adaptive {target ? target.toFixed(1) + 's' : ''}
          <i aria-hidden="true" />
        </button>
        <button
          className="cr-go"
          disabled={(!current?.voice || !text.trim()) && !task.busy}
          onClick={task.busy ? task.cancel : () => void generate()}
        >
          {task.busy ? 'Cancel' : 'Generate'}
        </button>
      </div>
      <SetupNotice stage="voice" purpose="Making narration"/>
      {current && <p className="small muted">{current.manifest.dataSent} {current.manifest.location==='remote' && 'Your account may be charged.'}</p>}
      {task.busy && <p role="status">{task.progress?.note || 'Preparing narration…'}</p>}
      {task.error ? <p role="alert">{task.error}</p> : null}
      {task.warning && <p role="alert">{task.warning}</p>}
      {url ? (
        <div className="pg-row">
          <span>Last recording</span>
          <audio controls src={url} />
          <a download="voice.wav" href={url}>
            Download WAV
          </a>
        </div>
      ) : null}
      {part === 'settings' ? (
        <VoiceSettings set={levels} change={change} />
      ) : part === 'compare' ? (
        <Compare text={text} voice={voice} pick={setVoice} />
      ) : null}
    </div>
  )
}
function Writer({ onText, close }: { onText: (s: string) => void; close: () => void }) {
  const app = useApp(),
    task = useTask()
  const [idea, setIdea] = useKept('voice.idea', '')
  const source = app.bound('script')
  if (!source?.adapter.script) return <p>Writing a draft needs a script writer. <a href="#/settings?stage=script">Set up the writer</a></p>
  return (
    <>
      <h2>
        <WandSparkles size={14} aria-hidden="true" />
        Script Writer
      </h2>
      <p>Say what it is about. You get a first draft that you can change.</p>
      <p>{source.adapter.manifest.name} · {source.adapter.manifest.dataSent}</p>
      <textarea
        aria-label="What the script is about"
        placeholder="e.g., Thirty friendly seconds about our new opening hours"
        value={idea}
        disabled={task.busy}
        onChange={(e) => setIdea(e.target.value)}
      />
      {task.busy ? <>
        <p role="status">{progressText(task.progress, 'Writing your script…')}</p>
        <button type="button" className="cr-write" onClick={task.cancel}>Cancel writing</button>
      </> : <button
        type="button"
        className="cr-write"
        disabled={!idea.trim() || task.busy}
        onClick={() =>
          void task.run(async ({ signal, onProgress }) => {
            const draft = await writeDraft(app, idea, signal, undefined, onProgress)
            if (draft) {
              onText(draft)
              close()
            }
          })
        }
      >
        Write script
      </button>}
      {task.error ? <p role="alert">{task.error}</p> : null}
      {task.warning && <p role="alert">{task.warning}</p>}
    </>
  )
}
function Level({
  name,
  about,
  value,
  max,
  min,
  shown,
  onChange,
}: {
  name: string
  about: string
  value: number
  min: number
  max: number
  shown: string
  onChange: (v: number) => void
}) {
  return (
    <label className="cr-level">
      <span>
        {name}
        <Info size={14} aria-hidden="true">
          <title>{about}</title>
        </Info>
        <output>{shown}</output>
      </span>
      <input
        type="range"
        aria-label={name}
        aria-valuetext={shown}
        min={min}
        max={max}
        step={0.05}
        value={value}
        style={{ '--part': (value - min) / (max - min) } as object}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}
const WAYS: Array<{ name: string; text: string; icon: LucideIcon; warn?: string }> = [
  { name: 'Natural', text: 'Says your words as they stand, in the way the voice speaks.', icon: AudioLines },
  { name: 'Measured', text: 'Slow the delivery by 12% within the source limits.', icon: Mic },
  { name: 'Brisk', text: 'Increase pace by 12% within the source limits.', icon: Megaphone },
]
function VoiceSettings({ set, change }: { set: typeof USUAL; change: (x: typeof USUAL) => void }) {
  const [part, setPart] = useKept<'Settings' | 'Delivery'>('voice.page', 'Settings')
  const app = useApp(),
    way = set.delivery,
    setWay = (delivery: number) => change({ ...set, delivery })
  const same = set.speed === 1 && set.volume === 1
  return (
    <div className="cr-more">
      <Switch
        label="Part"
        value={part}
        onChange={setPart}
        options={[
          { value: 'Settings', label: 'Settings' },
          { value: 'Delivery', label: 'Delivery' },
        ]}
      />
      {part === 'Settings' ? (
        <div className="cr-levels">
          <Level
            name="Speed"
            about="How fast the voice speaks"
            min={0.5}
            max={1.5}
            value={set.speed}
            shown={`${set.speed.toFixed((set.speed * 10) % 1 ? 2 : 1)}x`}
            onChange={(speed) => change({ ...set, speed })}
          />
          <Level
            name="Volume"
            about="How loud the voice is"
            min={0}
            max={1}
            value={set.volume}
            shown={`${Math.round(set.volume * 100)}%`}
            onChange={(volume) => change({ ...set, volume })}
          />
        </div>
      ) : (
        <>
          <p className="cr-hint">Choose the way your words are brought across</p>
          <div className="cr-ways" role="group" aria-label="Delivery">
            {WAYS.map(({ name, text, icon: Icon, warn }, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={i === way}
                disabled={Boolean(warn)}
                onClick={() => setWay(i)}
              >
                <i>
                  <Icon size={16} aria-hidden="true" />
                </i>
                <span>
                  <b>{name}</b>
                  <small>{text}</small>
                  {warn ? (
                    <em>
                      <TriangleAlert size={12} aria-hidden="true" />
                      {warn}
                    </em>
                  ) : null}
                </span>
                <u>{i === way ? <Check size={10} strokeWidth={3} aria-hidden="true" /> : null}</u>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="cr-end">
        <a className="cr-advanced" href="#/settings?stage=voice">
          <b>Advanced</b>
          <span>{app.bound('voice')?.adapter.manifest.name ?? 'Choose a source'}</span>
          <ChevronDown size={12} />
        </a>
        <button
          className="cr-word"
          aria-pressed={set.enhance}
          title="Normalize the peak amplitude"
          onClick={() => change({ ...set, enhance: !set.enhance })}
        >
          Improve voice {set.enhance ? '✓' : ''}
        </button>
        <button
          type="button"
          className="cr-word"
          disabled={same && !set.enhance && !way}
          onClick={() => change(USUAL)}
        >
          Reset
        </button>
        <button
          className="cr-word cr-blue"
          onClick={() => {
            try {
              localStorage.setItem('voice-defaults-v1', JSON.stringify(set))
              app.toast('Default settings saved on this device')
            } catch {
              app.toast('Browser storage unavailable')
            }
          }}
        >
          Update default settings
        </button>
      </div>
    </div>
  )
}
function Compare({
  voice,
  pick,
  text,
}: {
  voice: VoiceChoice | null
  pick: (v: VoiceChoice) => void
  text: string
}) {
  const [list, set] = useKept<VoiceChoice[]>('voice.compare', voice ? [voice] : [])
  const [choosing, choose] = useState(false)
  const [takes, change] = useKept('voice.takes', 1)
  const excerpt = text.slice(0, 175) || 'Here is a short sample of my voice.'
  return (
    <div className="cr-more cr-compare">
      <h2>
        <Slant size={14} />
        Compare takes
      </h2>
      <p>Choose up to three voices from your active source. Preview each pace separately.</p>
      <Switch
        label="Takes per voice"
        value={takes}
        onChange={change}
        options={[1, 2, 3].map((n) => ({ value: n, label: String(n) }))}
      />
      {list.map((v) => (
        <div className="pg-row" key={v.providerId + v.voiceId}>
          <button className="cr-tool" onClick={() => pick(v)}>
            {v.name}
            {voice?.voiceId === v.voiceId ? ' ✓' : ''}
          </button>
          {[1, 0.9, 1.1].slice(0, takes).map((speed) => (
            <span key={speed}>
              <PlayVoice
                label={'Preview ' + v.name + ' at ' + speed + 'x'}
                text={excerpt}
                voice={{ ...v, speed }}
              />
              {speed}×
            </span>
          ))}
          <button onClick={() => set(list.filter((x) => x !== v))}>Remove</button>
        </div>
      ))}
      <button className="cr-tool" disabled={list.length >= 3} onClick={() => choose(true)}>
        ＋ Add voice
      </button>
      {choosing ? (
        <VoiceDialog
          open
          value={null}
          onClose={() => choose(false)}
          onPick={(v) => {
            if (!list.some((x) => x.providerId === v.providerId && x.voiceId === v.voiceId)) set([...list, v])
            choose(false)
          }}
        />
      ) : null}
    </div>
  )
}
