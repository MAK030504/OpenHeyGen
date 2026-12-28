import { Popover } from '@openheygen/ui-theme';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { LANGUAGES } from '../common/languages.ts';
import { line } from '../common/local.ts';
import { SearchBox } from '../common/ui.tsx';

const AUTO = 'Auto-detect';
/** Several languages at once. One that is not in the list can be typed. */
export function LanguagePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const text = value.length ? value.join(', ') : 'Choose languages';
  return <Popover label={`Translate to: ${text}`} className="tr-field" width={404} trigger={<><span>{text}</span><ChevronDown size={16} aria-hidden="true" /></>}>{() => <List value={value} onToggle={(l) => onChange(value.includes(l) ? value.filter((x) => x !== l) : [...value, l])} />}</Popover>;
}
/** One language, or an empty text to let the source find it. */
export function OriginalPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const text = value || AUTO;
  return <Popover label={`Original language: ${text}`} className="tr-field" width={320} trigger={<><span>{text}</span><ChevronDown size={16} aria-hidden="true" /></>}>{() => <List single value={value ? [value] : []} onToggle={onChange} />}</Popover>;
}
function List({ value, onToggle, single }: { value: string[]; onToggle: (l: string) => void; single?: boolean }) {
  const [query, setQuery] = useState(''); const typed = line(query, 60); const words = typed.toLowerCase();
  const own = value.filter((v) => !LANGUAGES.includes(v)); const shown = [...own, ...LANGUAGES].filter((l) => l.toLowerCase().includes(words));
  const isNew = typed && ![...own, ...LANGUAGES].some((l) => l.toLowerCase() === words);
  const option = (l: string, label: string, checked: boolean) => <label key={label} className="pg-check"><input type={single ? 'radio' : 'checkbox'} name={single ? 'original-language' : undefined} checked={checked} onChange={() => onToggle(l)} />{label}</label>;
  return <div className="tr-langs"><SearchBox label="Search languages" maxLength={60} value={query} onChange={setQuery} />
    <div role={single ? 'radiogroup' : 'group'} aria-label="Languages">{single && AUTO.toLowerCase().includes(words) ? option('', AUTO, !value.length) : null}{shown.map((l) => option(l, l, value.includes(l)))}{isNew ? <button type="button" className="btn btn-quiet btn-block" onClick={() => { onToggle(typed); setQuery(''); }}>Use "{typed}"</button> : null}</div></div>;
}
