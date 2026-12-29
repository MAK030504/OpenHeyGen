import { useT } from './language.ts';
import type { Stage } from '@openheygen/contracts';
import { AudioLines, SmilePlus, type LucideIcon } from 'lucide-react';
import { sourceState } from '../pages/common/sources.tsx';
import { useApp } from '../services.tsx';
import { Assistant } from './assistant.tsx';
import { Gold } from './icons.tsx';

const JOBS: Array<{ stage: Stage; label: string; Icon: LucideIcon }> = [{ stage: 'voice', label: 'Voice', Icon: AudioLines }, { stage: 'talking-photo', label: 'Animation', Icon: SmilePlus }];
export function useSourceRows() {
  const app = useApp();
  return JOBS.map(({ stage, label, Icon }) => {
    const s = sourceState(app, stage);
    return { stage, label, Icon, ok: s.kind === 'ready', text: s.kind === 'none' ? 'Set up' : s.kind === 'incomplete' ? 'Add key' : s.provider.manifest.name };
  });
}
export function SourcesPill({ current }: { current: boolean }) {
  const t = useT();
  const rows = useSourceRows(); const summary = rows.map((r) => `${t(r.label)}: ${t(r.text)}`).join('. ');
  return <a className="sh-pill sh-sources" href="#/settings" aria-current={current ? 'page' : undefined} aria-label={`${t('AI sources')}. ${summary}`} title={summary}>
    <Gold /><span>{t('Sources')}</span></a>;
}
/** Top right on every page, and stays there while it scrolls. The room it takes is in --sh-actions, so titles can stay clear of it. */
export function TopActions({ current }: { current: boolean }) {
  return <div className="sh-actions"><Assistant /><SourcesPill current={current} /></div>;
}
