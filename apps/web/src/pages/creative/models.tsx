import {
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  Flame,
  KeyRound,
  Play,
  Shapes,
  type LucideIcon,
} from 'lucide-react'
import { Drop } from './drop.tsx'

export type Kind = 'video' | 'image' | 'voice' | 'music'
type Look = 'own' | 'green' | 'blue' | 'amber'
interface Model {
  name: string
  look: Look
  note?: string
  key?: boolean
}
const MARKS: Record<Look, LucideIcon> = {
  own: Play,
  green: ChartNoAxesColumn,
  blue: Shapes,
  amber: Flame,
}
const model = (name: string, look: Look, note?: string, more?: Partial<Model>): Model => ({
  name,
  look,
  note,
  ...more,
})
const key = { key: true }
const MODELS: Record<'video', { title: string; groups: Array<{ name?: string; list: Model[] }> }> = {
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
}
const modelAt = (kind: 'video', n: number): Model => MODELS[kind].groups.flatMap((g) => g.list)[n]!
export function Mark({ look, className = '', size }: { look: Look; className?: string; size: number }) {
  const Icon = MARKS[look]
  const own = look === 'own'
  return (
    <i
      className={`cm-mark cm-${look} ${className}`}
      aria-hidden="true"
    >
      <Icon size={size} fill={own ? 'currentColor' : 'none'} />
    </i>
  )
}
export const Key = ({ size = 11, text = 'Needs key' }: { size?: number; text?: string }) => (
  <span className="cm-key">
    <KeyRound size={size} aria-hidden="true" />
    {text}
  </span>
)

export function ModelPicker({
  kind,
  value,
  onChange,
}: {
  kind: 'video'
  value: number
  onChange: (n: number) => void
}) {
  const now = modelAt(kind, value)
  const { title, groups } = MODELS[kind]
  const under = now.note
  return (
    <Drop
      label={`${title}: ${now.name}`}
      className={`cr-model cr-model-${kind}`}
      align="end"
      gap={4}
      width={442}
      box
      panel={`cm cm-list-${kind}`}
      trigger={
        <>
          <Mark look={now.look} size={value ? 16 : 20} />
          <span>
            <b>{now.name}</b>
            {under && <small>{under}</small>}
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
                          onClick={() => {
                            onChange(at)
                            close()
                          }}
                        >
                          <Mark look={m.look} size={at ? 18 : 24} />
                          <span>
                            <b>
                              {m.name}
                              {m.key && <Key />}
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
