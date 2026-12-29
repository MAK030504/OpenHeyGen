import { useId, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, FilePlus2, Link2, X } from 'lucide-react';
import { validateImagineInput, type ImagineField, type ImagineModel } from '@openheygen/providers';
import { Button, Field, IconButton } from '@openheygen/ui-theme';
import { useUrl } from '../common/files.tsx';
import './fields.css';

type Input = Record<string, unknown>;
type FieldProps = { field: ImagineField; title: string; value: unknown; change: (value: unknown) => void };

export function initialInput(model: ImagineModel): Input {
  const input: Input = {};
  for (const field of model.inputs) {
    const value = field.default ?? (field.required ? field.values?.[0] : undefined);
    if (value != null) input[field.name] = value;
  }
  return input;
}

export function inputError(model: ImagineModel, input: Input, seconds?: number): string | undefined {
  // An empty link row is still being edited, even for an optional attachment.
  for (const field of model.inputs) {
    const value = input[field.name];
    if (field.media && (value === '' || (Array.isArray(value) && value.includes(''))))
      return `Paste a public link for ${labelFor(model, field)} or remove the empty link.`;
  }
  return validateImagineInput(model, input, seconds);
}

const labels: Record<string, string> = {
  aspect_ratio: 'Aspect ratio',
  audio_url: 'Voice recording',
  draft_id: 'Draft ID',
  duration: 'Duration (seconds)',
  end_image_url: 'Last frame',
  generate_audio: 'Generate sound',
  image_urls: 'Images to edit',
  reference_audio_urls: 'Reference audio',
  reference_image_urls: 'Reference images',
  reference_video_urls: 'Reference videos',
  resolution: 'Resolution',
  scale: 'Enlargement',
  style: 'Style',
  video_url: 'Video to upscale',
};

function labelFor(model: ImagineModel, field: ImagineField) {
  if (field.name === 'prompt') {
    if (model.kind === 'avatar') return 'How should the person move?';
    if (model.kind === 'edit') return 'What should change?';
    return 'Describe your ' + model.type;
  }
  if (field.name === 'image_url') {
    if (model.kind === 'avatar') return 'Portrait';
    if (model.kind === 'video') return 'First frame';
    return 'Image';
  }
  return labels[field.name] ?? field.name.replaceAll('_', ' ');
}

function limits(min?: number, max?: number) {
  if (min != null && max != null) return min === max ? String(max) : `${min}–${max}`;
  if (max != null) return `Up to ${max}`;
  if (min != null) return `At least ${min}`;
}

function Setting({ field, title, value, change }: FieldProps) {
  const current = String(value ?? '');
  const required = field.required;
  if (field.kind === 'bool' || field.kind === 'enum') {
    const toggle = field.kind === 'bool';
    return <Field label={title}>
      <select className="input" name={field.name} required={required} value={current} onChange={e => {
        const selected = e.target.value;
        change(!selected ? undefined : toggle ? selected === 'true' : selected);
      }}>
        {field.default == null && <option value="">{required ? 'Choose…' : 'Model default'}</option>}
        {toggle ? <><option value="true">On</option><option value="false">Off</option></> :
          field.values?.map(option => <option key={option} value={option}>
            {field.name === 'scale' ? option + '×' : option}
          </option>)}
      </select>
    </Field>;
  }
  if (field.kind === 'int') {
    return <Field label={title} help={limits(field.min, field.max)}>
      <input className="input" name={field.name} type="number" min={field.min} max={field.max} step={1}
        required={required} value={current} placeholder={required ? undefined : 'Model default'}
        onChange={e => change(e.target.value ? e.target.valueAsNumber : undefined)} />
    </Field>;
  }
  if (field.kind === 'draft') {
    return <Field label={title} help="Use the ID of a completed 480p Kling 4.5 draft.">
      <input className="input" name={field.name} type="text" autoComplete="off" spellCheck={false}
        required={required} value={current} onChange={e => change(e.target.value.trim())} />
    </Field>;
  }
  return <Field label={title + (required ? '' : ' (optional)')}
    help={field.max_length && `${current.length} / ${field.max_length} characters`}>
    <textarea className="input" name={field.name} rows={4} value={current} required={required}
      minLength={field.min_length} maxLength={field.max_length} onChange={e => change(e.target.value || undefined)} />
  </Field>;
}

function Preview({ file }: { file: Blob }) {
  const url = useUrl(file);
  const name = file instanceof File ? file.name : 'Selected file';
  return <div className="imf-preview">
    {url && (file.type.startsWith('audio/') ? <audio controls preload="metadata" src={url} aria-label={name} />
      : file.type.startsWith('video/') ? <video controls playsInline preload="metadata" src={url} aria-label={name} />
        : <img src={url} alt="" />)}
    <span>{name}</span>
  </div>;
}

function MediaField({ field, title, value, change, disabled }: FieldProps & { disabled: boolean }) {
  const help = useId();
  const picker = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const multiple = field.multiple ?? field.kind === 'url_list';
  const items: (Blob | string)[] = Array.isArray(value) ? value
    : value instanceof Blob || typeof value === 'string' ? [value] : [];
  const count = multiple && limits(field.min_items, field.max_items);
  const duration = field.measure && limits(field.measure.min, field.measure.max);
  const full = multiple && field.max_items != null && items.length >= field.max_items;
  const action = items.length && !multiple ? 'Replace file' : multiple ? 'Add files' : 'Choose file';
  function update(next: (Blob | string)[]) {
    setError('');
    change(multiple && next.length ? next : next[0]);
  }
  function add(files: FileList | null) {
    if (disabled || !files?.length) return;
    const next = Array.from(files);
    if (!multiple && files.length > 1) return setError('Choose one file at a time.');
    if (multiple && field.max_items != null && items.length + files.length > field.max_items)
      return setError(`Choose up to ${field.max_items} files in total.`);
    for (const file of next) {
      if (!file.type.startsWith(field.media + '/')) return setError(`Choose ${field.media === 'video' ? 'a' : 'an'} ${field.media} file.`);
      if (!file.size) return setError('This file is empty. Choose another one.');
      if (file.size > 100 * 1024 * 1024) return setError('Choose a smaller file, up to 100 MB.');
    }
    update(multiple ? [...items, ...next] : next);
  }
  function move(index: number, offset: number) {
    const next = items.slice();
    next.splice(index + offset, 0, ...next.splice(index, 1));
    update(next);
  }
  return <fieldset className="imf-media" aria-describedby={help}
    onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); add(e.dataTransfer.files); }}>
    <legend>{title}{!field.required && <span> (optional)</span>}</legend>
    <p className="small muted" id={help}>
      {title === 'Portrait' && 'Use a clear, front-facing photo of one person. '}
      {count && `${count} files · `}{duration && `${duration} seconds${multiple ? ' total' : ''} · `}100 MB per file
    </p>
    {items.length > 0 && <ol>
      {items.map((item, index) => <li key={index}>
        {item instanceof Blob ? <Preview file={item} /> :
          <input className="input" type="url" autoComplete="off" aria-label={`${title} link ${index + 1}`}
            placeholder="Public https:// link" autoFocus={!item} value={item} required onChange={e =>
              update(items.with(index, e.target.value.trim()))} />}
        <div className="imf-actions">
          {items.length > 1 && <>
            <IconButton label={`Move ${title} ${index + 1} up`} disabled={index === 0}
              onClick={() => move(index, -1)}><ArrowUp size={16} /></IconButton>
            <IconButton label={`Move ${title} ${index + 1} down`} disabled={index === items.length - 1}
              onClick={() => move(index, 1)}><ArrowDown size={16} /></IconButton>
          </>}
          <IconButton label={`Remove ${title} ${index + 1}`} onClick={() => update(items.filter((_, i) => i !== index))}>
            <X size={16} />
          </IconButton>
        </div>
      </li>)}
    </ol>}
    <input type="file" aria-label={title} ref={picker} hidden accept={field.media + '/*'} multiple={multiple}
      onChange={e => { add(e.target.files); e.target.value = ''; }} />
    {!full && <div className="imf-actions">
      <Button aria-label={`${action} for ${title}`} aria-describedby={help} onClick={() => picker.current?.click()}>
        <FilePlus2 size={16} aria-hidden="true" />{action}
      </Button>
      {!field.measure && (multiple || !items.length) &&
        <Button variant="quiet" aria-label={`Add link for ${title}`} onClick={() => update([...items, ''])}>
          <Link2 size={16} aria-hidden="true" />Add link
        </Button>}
    </div>}
    {error && <p className="imf-error" role="alert">{error}</p>}
  </fieldset>;
}

export function ModelFields({ model, input, onChange, disabled }: {
  model: ImagineModel;
  input: Input;
  onChange: (next: Input) => void;
  disabled: boolean;
}) {
  return <fieldset className="imf-fields" aria-label="Model settings" disabled={disabled}>
    {model.inputs.map(field => {
      const props = {
        field, title: labelFor(model, field), value: input[field.name],
        change(value: unknown) {
          const next = { ...input, [field.name]: value };
          if (value === undefined) delete next[field.name];
          onChange(next);
        },
      };
      return <div key={model.id + '/' + field.name}
        className={field.media || field.kind === 'string' || field.kind === 'draft' ? 'imf-wide' : undefined}>
        {field.media ? <MediaField {...props} disabled={disabled} /> : <Setting {...props} />}
      </div>;
    })}
  </fieldset>;
}
