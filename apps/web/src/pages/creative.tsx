import { Colab } from './common/colab.tsx'
import { LocalVideo } from './creative/local-video.tsx'
import { VideoCard } from './creative/video.tsx'
import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Halo } from '../modules/common/parts.tsx'
import { AppPage } from '../modules/frame.tsx'
import { go, useRoute } from '../router.ts'
import { ImageSources } from './creative/image-sources.tsx'
import { useApp } from '../services.tsx'
import { ImageCard } from './creative/image.tsx'

import { useTabDraft } from './common/tab-draft.ts'
import { RecentResults } from './creative/results.tsx'
import { Kept } from './creative/kept.ts'
import { ModelPicker, type Kind } from './creative/models.tsx'
import { MusicCard, SavedScores } from './creative/music.tsx'
import { VoiceCard } from './creative/voice.tsx'
import './creative/creative.css'

const KINDS: Array<{ id: Kind; label: string; ideas: Array<[name: string, text: string]> }> = [
  {
    id: 'video',
    label: 'Video',
    ideas: [
      [
        'One day in miniature',
        'A small glass sundial casts a moving shadow as morning light gives way to dusk.',
      ],
      [
        'Kitchen unboxing',
        'A hand lifts the lid from a small cardboard box on a sunlit kitchen table and reveals two blue cups.',
      ],
      [
        'Beyond the pines',
        'The camera glides over a pine forest and rises until the sea comes into view.',
      ],
      ['Paper stage', 'Two paper puppets meet on a small stage and wave to each other.'],
    ],
  },
  { id: 'image', label: 'Image', ideas: [] },
  {
    id: 'voice',
    label: 'Voice',
    ideas: [
      ['Social media', 'Three small habits that save me an hour a day. The last one takes ten seconds.'],
      ['Marketing', 'Good coffee should not need a manual. One button, one cup, and your morning starts.'],
      ['Localization', 'Hello, and welcome. This message is also available in your own language.'],
      [
        'Professional / Corporate',
        'Thank you for joining. Here is where we stand, and what we plan for the next three months.',
      ],
      [
        'Education / Training',
        'In this lesson you will learn what a budget is, how to write one, and how to keep it.',
      ],
      [
        'Entertainment / Storytelling',
        'The lighthouse had been dark for years. Then, one evening, somebody lit the lamp.',
      ],
    ],
  },
  { id: 'music', label: 'Music', ideas: [] },
]
const localChoice={pixel:false}
const emptyTexts = { video:'', image:'', voice:'', music:'' }
const validTexts = (t:typeof emptyTexts)=> t.image.length<=2000 && t.video.length<=2000 && t.voice.length<=200000 && t.music.length<=200000
export default function CreativeStudio() {
  const image = useApp().bound('image'),
    voice = useApp().bound('voice')
  const route = useRoute()
  const wanted = route.id
  const {draft:choice,patch:pick} = useTabDraft('creative-choice',localChoice,undefined,route.query.get('mode')==='pixel'?{pixel:true}:undefined)
  const pixel = choice.pixel
  const sprite = pixel || !image
  const at = Math.max(
    0,
    KINDS.findIndex((k) => k.id === wanted),
  )
  const { id: kind, ideas } = KINDS[at]!
  const field = useId()
  const tabs = useRef<HTMLDivElement>(null)
  const {draft:texts,patch:write} = useTabDraft('creative',emptyTexts,validTexts)
  const [models, setModels] = useState<Record<Kind, number>>({ video: 0, image: 0, voice: 0, music: 0 })
  const [kept] = useState(() => new Map<string, unknown>())
  const text = texts[kind]
  const setText = (t: string) => write({[kind]:t})
  const props = { id: field, text, onText: setText }
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowRight: (at + 1) % 4, ArrowLeft: (at + 3) % 4, Home: 0, End: 3 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    go(`creative/${KINDS[to]!.id}`)
    tabs.current?.querySelectorAll('button')[to]?.focus()
  }
  return (
    <AppPage title="Creative Studio" className="cr">
      <Halo y={162} />
      <Kept value={kept}>
        <div className="cr-bar">
          <div ref={tabs} role="tablist" aria-label="What to make" onKeyDown={keys}>
            <i aria-hidden="true" style={{ translate: `${at * 100}% 0` }} />
            {KINDS.map((k, i) => (
              <button
                key={k.id}
                type="button"
                role="tab"
                id={`${field}-${k.id}`}
                aria-selected={i === at}
                aria-controls={`${field}-panel`}
                tabIndex={i === at ? 0 : -1}
                onClick={() => go(`creative/${k.id}`)}
              >
                {k.label}
              </button>
            ))}
          </div>
          {kind === 'voice' ? (
            <a className="cr-model" href="#/settings?stage=voice">
              {voice?.adapter.manifest.name ?? 'Set up a voice source'}
            </a>
          ) : kind === 'image' ? (
            <ImageSources pixel={sprite} onPixel={pixel=>pick({pixel})}/>
          ) : kind === 'music' ? (
            <a
              className="cr-model"
              href="https://github.com/ACE-Music/ACE-Step-1.5/blob/main/docs/en/API.md"
              rel="noreferrer"
              target="_blank"
            >
              ACE-Step 1.5 · Local ↗
            </a>
          ) : (
            <ModelPicker
              key={kind}
              kind={kind}
              value={models[kind]}
              onChange={(n) => setModels((m) => ({ ...m, [kind]: n }))}
            />
          )}
        </div>
        <div id={`${field}-panel`} role="tabpanel" aria-labelledby={`${field}-${kind}`} className="cr-panel">
          <div hidden={kind !== 'image'}>
              <ImageCard
                active={kind==='image'}
                id={field + '-picture'}
                pixel={sprite}
                onPixel={pixel=>pick({pixel})}
                text={texts.image}
                onText={(image) => write({image})}
              />
          </div>
          <div hidden={kind !== 'video'}>
            {models.video===0?<LocalVideo active={kind==='video'} id={field+'-shot'} text={texts.video}
              onText={video=>write({video})}/>:<VideoCard
              id={field + '-shot'}
              text={texts.video}
              onText={(video) => write({video})}
              model={models.video-1}
              onModel={(video) => setModels((m) => ({ ...m, video:video+1 }))}
            />}
          </div>
          {kind === 'voice' ? <VoiceCard {...props} /> : kind === 'music' ? <MusicCard {...props} /> : null}
          {kind === 'image' || kind === 'video' ? <Colab /> : null}
          {ideas.length ? (
            <div className="cr-ideas" role="group" aria-label="Ideas to start from">
              {ideas.map(([name, idea]) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => {
                    setText(idea)
                    document.getElementById(kind === 'video' ? field + '-shot' : kind === 'image' ? field + '-picture' : field)?.focus()
                  }}
                >
                  {name}
                </button>
              ))}
              {kind === 'video' ? (
                <a href="#/remix">
                  Remix a video<b>New</b>
                </a>
              ) : null}
            </div>
          ) : null}
          {text && <div className="cr-draft"><span>Draft text stays in this tab</span><button type="button" onClick={()=>setText('')}>Clear text</button></div>}
          {kind === 'music' ? <SavedScores /> : <RecentResults key={kind} kind={kind} />}
        </div>
      </Kept>
    </AppPage>
  )
}
