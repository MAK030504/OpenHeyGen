/** The kinds of model each tab can work with. Which one stands behind a name is decided by the sources a person connects, so no maker is named here. */
import {
  Aperture,
  AudioLines,
  Brush,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  Feather,
  Flame,
  KeyRound,
  Mic,
  Play,
  Shapes,
  Sparkle,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { Drop } from './drop.tsx'

export type Kind = 'video' | 'image' | 'voice' | 'music'
export type Look =
  | 'own'
  | 'green'
  | 'deep'
  | 'blue'
  | 'amber'
  | 'gold'
  | 'pink'
  | 'black'
  | 'grey'
  | 'red'
  | 'orb1'
  | 'orb2'
  | 'orb3'
  | 'orb4'
  | 'orb5'
interface Model {
  name: string
  look: Look
  note?: string
  key?: boolean
  off?: boolean
}
const MARKS: Record<Look, LucideIcon> = {
  own: Play,
  green: ChartNoAxesColumn,
  deep: Sparkle,
  blue: Shapes,
  amber: Flame,
  gold: Feather,
  pink: AudioLines,
  black: Aperture,
  grey: Zap,
  red: Brush,
  orb1: Play,
  orb2: Mic,
  orb3: Mic,
  orb4: Mic,
  orb5: Mic,
}
const model = (name: string, look: Look, note?: string, more?: Partial<Model>): Model => ({
  name,
  look,
  note,
  ...more,
})
const key = { key: true }
export const MODELS: Record<Kind, { title: string; groups: Array<{ name?: string; list: Model[] }> }> = {
  video: {
    title: 'Video models',
    groups: [
      { name: 'On this computer', list: [model('Wan · Free', 'blue', 'From a prompt')] },
      {
        name: 'fal · paired runner · paid',
        list: [
          model('Wan 2.2 A14B', 'own', 'From a prompt', key),
          model('Wan 2.2 5B', 'green', 'First Frame to Video', key),
        ],
      },
    ],
  },
  image: {
    title: 'Image models',
    groups: [
      {
        name: 'Recommended',
        list: [
          model('Studio Image', 'own'),
          model('Rich Detail', 'green'),
          model('Exact Words', 'deep'),
          model('Easy Edits', 'blue'),
          model('Easy Edits Light', 'blue'),
        ],
      },
      {
        name: 'Frontier',
        list: [
          model('Exact Words 2', 'deep'),
          model('Bright Poster', 'pink'),
          model('Lens', 'black'),
          model('Lens Large', 'black'),
          model('Rich Detail Large', 'green'),
          model('Easy Edits Large', 'blue'),
          model('Exact Words 1', 'deep'),
          model('Lettering', 'gold'),
          model('Vector Art', 'red'),
        ],
      },
      {
        name: 'Standard',
        list: [
          model('Easy Edits 2', 'blue'),
          model('Lens in Place', 'black'),
          model('Rich Detail 1', 'green', 'Words only, without a picture'),
          model('Lettering 1', 'gold'),
          model('Film Still', 'grey'),
          model('Vector Art 1', 'red'),
        ],
      },
      {
        name: 'Fast · drafts',
        list: [
          model('Exact Words Quick', 'deep'),
          model('Rich Detail Quick', 'green'),
          model('Easy Edits Quick', 'blue'),
        ],
      },
    ],
  },
  voice: {
    title: 'Voice engine',
    groups: [
      {
        list: [
          model('Studio Voice', 'orb1', 'Our own first choice, made for video'),
          model('Expressive', 'orb2', 'Lively speech with control over style', key),
          model('Clear', 'orb3', 'A speech model you connect', key),
          model('Quick', 'orb4', 'A speech model you connect', key),
          model('Copycat', 'orb5', 'Only with your key', { key: true, off: true }),
        ],
      },
    ],
  },
  music: {
    title: 'Music model',
    groups: [
      {
        list: [
          model('Full Song', 'blue', 'Text to Music • Yours'),
          model('Short Tune', 'blue', 'Text to Music • Yours'),
        ],
      },
    ],
  },
}
export const modelAt = (kind: Kind, n: number): Model => MODELS[kind].groups.flatMap((g) => g.list)[n]!
export function Mark({ look, className = '', size }: { look: Look; className?: string; size: number }) {
  const Icon = MARKS[look]
  const own = look === 'own' || look === 'orb1'
  return (
    <i
      className={`cm-mark cm-${look} ${look.startsWith('orb') ? 'cm-orb' : ''} ${className}`}
      aria-hidden="true"
    >
      {look.startsWith('orb') && !own ? null : <Icon size={size} fill={own ? 'currentColor' : 'none'} />}
    </i>
  )
}
export const Key = ({ size = 11, text = 'Needs key' }: { size?: number; text?: string }) => (
  <span className="cm-key">
    <KeyRound size={size} aria-hidden="true" />
    {text}
  </span>
)

const UNDER: Partial<Record<Kind, string>> = { video: 'Reference to Video', music: 'Text to Music • Yours' }
export function ModelPicker({
  kind,
  value,
  onChange,
}: {
  kind: Kind
  value: number
  onChange: (n: number) => void
}) {
  const now = modelAt(kind, value)
  const { title, groups } = MODELS[kind]
  const under = kind === 'video' ? now.note : UNDER[kind]
  return (
    <Drop
      label={`${title}: ${now.name}`}
      className={`cr-model cr-model-${kind}`}
      align="end"
      gap={kind === 'music' ? 0 : 4}
      width={{ video: 442, image: 442, voice: 382, music: 320 }[kind]}
      box={kind !== 'music'}
      panel={`cm cm-list-${kind}`}
      trigger={
        <>
          <Mark look={now.look} size={value ? 16 : 20} />
          <span>
            <b>{now.name}</b>
            {under ? (
              <small>{under}</small>
            ) : kind === 'voice' ? (
              <small>
                Text to Speech
                {value ? (
                  ''
                ) : (
                  <>
                    {' '}
                    • <em>Recommended</em>
                  </>
                )}
              </small>
            ) : null}
          </span>
          <ChevronDown size={12} aria-hidden="true" />
        </>
      }
    >
      {(close) => {
        let n = -1
        return (
          <>
            <h2>{title}</h2>
            <div className="cm-scroll">
              {groups.map((g, i) => (
                <div key={i} role="group" aria-label={g.name ?? title}>
                  {g.name ? <h3>{g.name}</h3> : null}
                  {g.list.map((m) => {
                    const at = ++n
                    const on = at === value
                    return (
                      <div key={m.name} className={on ? 'cm-on' : ''}>
                        <button
                          type="button"
                          aria-pressed={on}
                          disabled={m.off}
                          onClick={() => {
                            onChange(at)
                            close()
                          }}
                        >
                          <Mark look={m.look} size={kind === 'music' ? 16 : at ? 18 : 24} />
                          <span>
                            <b>
                              {m.name}
                              {m.key ? (
                                <Key size={kind === 'voice' ? 12 : 11} />
                              ) : kind === 'voice' ? (
                                <em className="cm-best">Recommended</em>
                              ) : null}
                            </b>
                            {m.note ? <small>{m.note}</small> : null}
                          </span>
                          {on ? <Check size={16} aria-hidden="true" /> : null}
                        </button>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          </>
        )
      }}
    </Drop>
  )
}
