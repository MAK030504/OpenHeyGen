import Fuse from 'fuse.js';
import { useTabDraft } from '../../pages/common/tab-draft.ts';
import { channels, KINDS, TOOLS } from './registry.ts';

const search = new Fuse(TOOLS, { keys: ['name', 'text', 'kind', 'channel', 'keywords'], threshold: 0.32, ignoreLocation: true });
const initial = { query: '', kind: 'All', channel: 'All' };

/** Both catalogs use the same filters, including when returning from setup. */
export function useDirectory() {
  const { draft, patch, clear } = useTabDraft('integration-filters', initial, state =>
    KINDS.some(value => value === state.kind) && channels.some(value => value === state.channel));
  const { query, kind, channel } = draft;
  const list = query.trim() ? search.search(query.trim()).map(result => result.item) : TOOLS;
  const hits = list.filter(tool => (kind === 'All' || tool.kind === kind) && (channel === 'All' || tool.channel === channel));
  return { query, kind, channel, hits, patch, clear };
}
