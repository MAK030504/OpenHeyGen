import { createElement, useState } from 'react'
import type { Avatar } from '@openheygen/contracts'
import { hasConsent } from '@openheygen/studio-core'
import { Button, Modal, Notice } from '@openheygen/ui-theme'
import { useUrl } from '../../modules/common/files.tsx'
import { useLookReview } from './library.tsx'
import 'img-comparison-slider'
import 'img-comparison-slider/dist/styles.css'

// sneas/img-comparison-slider 8.0.7, d7093706270546a982cfb701967ecaab07868ceb (MIT).
// Use the original pixels for each version, fitting both into the same viewport.
function Comparison({ first, second, edit }: { first: Avatar; second: Avatar; edit: (a: Avatar) => void }) {
  const a = useLookReview(first)
  const b = useLookReview(second)
  const left = useUrl(a?.review?.photo)
  const right = useUrl(b?.review?.photo)
  const style = { display: 'block', width: '100%', height: 'min(50vh, 460px)', objectFit: 'contain' as const, background: 'var(--surface-2)' }
  if (a?.error || b?.error) return <Notice tone="warn">{a?.error || b?.error}</Notice>
  if (!left || !right) return <p role="status">Opening portraits…</p>
  const slider = createElement('img-comparison-slider', {
    'aria-label': 'Compare ' + first.name + ' and ' + second.name,
    tabIndex: 0,
    style: { display: 'block', width: '100%', borderRadius: 12 },
  }, <img slot="first" src={left} alt={first.name} style={style}/>,
  <img slot="second" src={right} alt={second.name} style={style}/>)
  return <>
    {slider}
    <div className="pg-row">
      {a?.review?.editable && <Button onClick={() => edit(first)}>Edit {first.name}</Button>}
      {b?.review?.editable && <Button onClick={() => edit(second)}>Edit {second.name}</Button>}
    </div>
    {(!a?.review?.editable || !b?.review?.editable) && <p>Allow edited versions in Avatars → Permissions to edit both looks.</p>}
  </>
}

export default function CompareLooks({ selected, group, close, edit }: {
  selected: Avatar; group: Avatar[]; close: () => void; edit: (a: Avatar) => void
}) {
  const versions = group.filter(hasConsent)
  const [id, choose] = useState(() => versions.find(a => a.id !== selected.id)?.id)
  const other = versions.find(a => a.id === id && a.id !== selected.id)
  return <Modal title="Compare looks" open onClose={close} width={680}>
    <div className="pg-stack">
      <p>Drag the divider or use the arrow keys to compare {selected.name} with another look.</p>
      <label className="field">Compare with
        <select className="input" value={other?.id ?? ''} onChange={e => choose(e.target.value)}>
          {!other && <option value="">Choose a look</option>}
          {versions.filter(a => a.id !== selected.id).map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      {hasConsent(selected) && other ? <Comparison key={other.id} first={selected} second={other} edit={edit}/>
        : <Notice tone="warn">Choose two looks with current permission.</Notice>}
    </div>
  </Modal>
}
