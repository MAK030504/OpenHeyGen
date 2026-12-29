import { useT } from './language.ts';
import { Segmented } from '@openheygen/ui-theme';
import { ChevronRight, CircleUserRound, Monitor, Moon, Plus, Sun, SwatchBook } from 'lucide-react';
import { useState } from 'react';
import { stubs } from '../stubs/index.ts';
import { useApp } from '../services.tsx';
import type { Settings } from '../settings.ts';
import { useFrame } from './frame.ts';
import { marksOn, setMarks } from './marks.ts';
import { useSourceRows } from './top-actions.tsx';

const THEMES: Array<{ value: Settings['theme']; title: string; Icon: typeof Sun }> = [{ value: 'system', title: 'Match device', Icon: Monitor }, { value: 'light', title: 'Light', Icon: Sun }, { value: 'dark', title: 'Dark', Icon: Moon }];
export function Preferences({ phone, onNavigate }: { /** The rail of a phone has no room for Brand, so it is here. */ phone: boolean; onNavigate: () => void }) {
  const t = useT();
  const { settings, updateSettings, toast } = useApp(); const { openCreate } = useFrame(); const rows = useSourceRows();
  const [marks, setOn] = useState(marksOn);
  return <div className="sh-prefs">
    <button type="button" className="sh-source" aria-haspopup="dialog" onClick={() => { onNavigate(); openCreate(); }}><Plus size={17} aria-hidden="true" /><span>{t('Start a project')}</span><kbd>Alt C</kbd></button>
    {phone ? <a className="sh-source" href="#/brand" onClick={onNavigate}><SwatchBook size={17} aria-hidden="true" /><span>{t('Brand Systems')}</span><ChevronRight className="sh-end" size={15} aria-hidden="true" /></a> : null}
    <a className="sh-source" href="#/account" onClick={onNavigate}><CircleUserRound size={17} aria-hidden="true" /><span>{t('Your account')}</span><ChevronRight className="sh-end" size={15} aria-hidden="true" /></a>
    <label className="sh-source sh-language"><span>{t('Language')}</span>
      <select className="input" value={settings.language === 'es' ? 'es' : 'en'} onChange={e => updateSettings({language:e.target.value === 'es' ? 'es' : 'en'})}>
        <option value="en" lang="en">English</option><option value="es" lang="es">Español</option>
      </select>
    </label>
    <h2>{t('Theme')}</h2><Segmented label={t('Theme')} value={settings.theme} onChange={(theme) => updateSettings({ theme })} options={THEMES.map(({ value, title, Icon }) => ({ value, title:t(title), label: <Icon size={16} /> }))} />
    <h2>{t('AI Sources')}</h2>{rows.map(({ stage, label, Icon, ok, text }) => <a key={stage} className="sh-source" href={`#/settings?stage=${stage}`} onClick={onNavigate}><i className={ok ? 'sh-ok' : 'sh-todo'}><Icon size={17} /></i><span>{t(label)}</span><b className={ok ? undefined : 'sh-warn'}>{t(text)}</b><ChevronRight size={15} aria-hidden="true" /></a>)}
    <h2>{t('For contributors')}</h2><label className="sh-source sh-switch"><span>{t('Mark unfinished parts')}</span><input type="checkbox" role="switch" checked={marks} onChange={(e) => {
      try { setMarks(e.target.checked); setOn(e.target.checked); }
      catch { toast(t('Could not save this preference. Allow site storage and try again.')); }
    }} /></label>
    {marks && <small role="status">{t('Unfinished controls registered in this version')} · {Object.keys(stubs).length}</small>}
  </div>;
}
