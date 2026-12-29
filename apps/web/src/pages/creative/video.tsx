import { useState, useRef } from 'react'
import {
  Crop,
  Hourglass,
  Plus,
  ChevronDown,
  RectangleHorizontal,
  RectangleVertical,
  Square,
  WandSparkles,
  VolumeX,
  type LucideIcon,
} from 'lucide-react'
import { Drop, Item } from './drop.tsx'
import { useApp, useAssetUrl, useCollection } from '../../services.tsx'
import { progressText, useTask } from '../common/use-task.ts'
import { cleanPicture } from '../common/photo.ts'
import { runMedia } from '../../lib/media.ts'

const shapes = { '16:9': RectangleHorizontal, '9:16': RectangleVertical, '1:1': Square }
function Choice({
  name,
  value,
  options,
  icon: Icon,
  set,
}: {
  name: string
  value: string
  options: string[]
  icon: LucideIcon
  set: (v: string) => void
}) {
  return (
    <Drop
      label={name + ': ' + value}
      className="cr-choice"
      trigger={
        <>
          <Icon size={12} />
          {value}
          <ChevronDown size={10} />
        </>
      }
    >
      {(close) =>
        options.map((option) => (
          <Item
            key={option}
            name={option}
            on={value === option}
            onClick={() => {
              set(option)
              close()
            }}
          />
        ))
      }
    </Drop>
  )
}
export function VideoCard({
  id,
  text,
  onText,
  model,
  onModel,
}: {
  id: string
  text: string
  onText: (s: string) => void
  model: number
  onModel: (n: number) => void
}) {
  const app = useApp(),
    task = useTask(),
    upload = useRef<HTMLInputElement>(null)
  const [resolution, size] = useState('720p'),
    [duration, length] = useState('5s'),
    [ratio, shape] = useState('16:9')
  const [reference, ref] = useState(''),
    [rights, approve] = useState(false)
  const [video, save] = useState<string>(),
    [link, saveLink] = useState<string>()
  const url = useAssetUrl(video)
  const images = useCollection('assets')?.filter((asset) => asset.kind === 'image') ?? []
  const avatars = useCollection('avatars') ?? []
  const useImage = (blob: Blob) =>
    task.run(async ({ signal }) => {
      const image = await cleanPicture(blob, { maxSide: 1600 })
      const data = await new Promise<string>((yes, no) => {
        const r = new FileReader()
        r.onload = () => yes(String(r.result))
        r.onerror = () => no(Error('Could not read picture.'))
        r.readAsDataURL(image)
      })
      signal.throwIfAborted()
      if (data.length > 15 * 1024 * 1024) throw Error('Choose a smaller picture.')
      ref(data)
      approve(false)
      onModel(1)
    })
  const generate = () =>
    task.run(async ({ signal, onProgress }) => {
      const prompt = text.trim()
      if (model && (!reference || !rights)) throw Error('Add your first frame and confirm rights first.')
      const { url } = await runMedia(
        model ? 'animate' : 'film',
        {
          prompt,
          ratio,
          resolution: model && resolution === '480p' ? '580p' : resolution,
          frames: 16 * parseInt(duration, 10) + 1,
          ...(model ? { source: reference } : {}),
        },
        signal,
        (note) => onProgress({ phase: 'running', note }),
      )
      signal.throwIfAborted()
      save(undefined)
      saveLink(url)
      onProgress({ phase: 'downloading' })
      const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      if (!response.ok) throw Error('Download was blocked. Open the provider file to save it manually.')
      const blob = await response.blob()
      if (!blob.type.startsWith('video/'))
        throw Error('The result is not a video. Open the provider link to inspect it.')
      const asset = await app.store.addAsset({ kind: 'video', name: prompt.slice(0, 60), blob, creative:{kind:'video',aspect:ratio==='9:16'||ratio==='1:1'?ratio:'16:9'} })
      save(asset.id)
    })
  return (
    <div className="cr-card">
      <input
        hidden
        ref={upload}
        aria-label="First frame file"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void useImage(f)
        }}
      />
      <div className="cr-adds">
        <Drop
          label="Add first frame"
          className="cr-add"
          width={280}
          align="start"
          trigger={
            <>
              <i>
                <Plus size={14} />
              </i>
              <span>
                <b>{model ? 'First frame' : 'Add reference'}</b>
              </span>
            </>
          }
        >
          {(close) => (
            <div style={{ maxHeight: '50vh', overflowY: 'auto' }}>
              <Item
                name="Upload"
                note="JPEG, PNG or WebP"
                onClick={() => {
                  close()
                  upload.current?.click()
                }}
              />
              {avatars.map((a) => {
                const image = images.find((asset) => asset.id === a.photoAssetId)
                return a.consent && image ? (
                  <Item
                    key={a.id}
                    name={a.name}
                    note="Avatar"
                    onClick={() => {
                      close()
                      void useImage(image.blob)
                    }}
                  />
                ) : null
              })}
              {images.map((asset) => (
                <Item
                  key={asset.id}
                  name={asset.name}
                  note="Media library"
                  onClick={() => {
                    close()
                    void useImage(asset.blob)
                  }}
                />
              ))}
            </div>
          )}
        </Drop>
        {model && reference ? (
          <>
            <img
              width="64"
              height="54"
              style={{ objectFit: 'cover', borderRadius: 10 }}
              src={reference}
              alt="First frame"
            />
            <button
              onClick={() => {
                ref('')
                approve(false)
                onModel(0)
              }}
            >
              Remove
            </button>
          </>
        ) : null}
      </div>
      {model && reference ? (
        <label>
          <input type="checkbox" checked={rights} onChange={(e) => approve(e.target.checked)} /> I own this
          image or have permission to animate and upload it, including consent from everyone shown.
        </label>
      ) : null}
      <label htmlFor={id}>Describe your shot</label>
      <textarea
        id={id}
        maxLength={2000}
        placeholder="e.g., A paper boat drifts down a rainy street, camera low and close to the water."
        value={text}
        onChange={(e) => onText(e.target.value)}
      />
      <div className="cr-foot">
        <Choice
          name="Length"
          icon={Hourglass}
          value={duration}
          options={['3s', '5s', '8s', '10s']}
          set={length}
        />
        <Choice
          name="Resolution"
          icon={WandSparkles}
          value={model && resolution === '480p' ? '580p' : resolution}
          options={model ? ['580p', '720p'] : ['480p', '580p', '720p']}
          set={size}
        />
        <Choice
          name="Shape"
          icon={shapes[ratio as keyof typeof shapes]}
          value={ratio}
          options={Object.keys(shapes)}
          set={shape}
        />
        <span className="cr-choice" title="Wan 2.2 produces silent video">
          <VolumeX size={12} />
          Audio off
        </span>
        <button
          className="cr-go"
          disabled={!task.busy && (!text.trim() || (!!model && (!reference || !rights)))}
          onClick={task.busy ? task.cancel : () => void generate()}
        >
          {task.busy ? 'Cancel' : 'Generate'}
        </button>
      </div>
      <p className="small muted">
        Wan 2.2 · <a href="#/settings?stage=image">Pair runner</a> · fal charges apply.{' '}
        {task.busy ? progressText(task.progress, 'Submitting…') : ''}
      </p>
      {task.error ? <p role="alert">{task.error}</p> : null}
      {url ? (
        <>
          <video style={{ width: '100%', maxHeight: 410 }} src={url} controls />
          <a href={url} download="shot.mp4">
            Saved in Media · Download video
          </a>
        </>
      ) : link ? (
        <a href={link} target="_blank" rel="noreferrer">
          Open provider file ↗
        </a>
      ) : null}
    </div>
  )
}
