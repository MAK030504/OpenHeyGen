import type { Card } from './player.ts';
import type { MiniSearch } from './portable.ts';

export function bindCard(root: ShadowRoot | Document, card: Card, search: typeof MiniSearch, preview?: boolean): () => void;
