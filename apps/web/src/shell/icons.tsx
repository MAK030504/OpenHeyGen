/** Signs that the icon set does not have in this shape. Drawn on the same grid of 24, so size and stroke work as for the others. */
import { createLucideIcon } from 'lucide-react';

/** A house with a small smile. */
export const Home = createLucideIcon('house-smile', [['path', { d: 'M5.2 11.3a2 2 0 0 1 .7-1.5l4.8-4.3a2 2 0 0 1 2.6 0l4.8 4.3a2 2 0 0 1 .7 1.5v5.8a2 2 0 0 1-2 2H7.2a2 2 0 0 1-2-2z', key: 'house' }], ['path', { d: 'M9.6 14.6a3.6 3.6 0 0 0 4.8 0', key: 'smile' }]]);
/** The box with a narrow strip that folds the second panel. */
export const Fold = createLucideIcon('fold', [['rect', { x: '3', y: '4', width: '18', height: '16', rx: '3', key: 'box' }], ['path', { d: 'M8 4v16', key: 'strip' }]]);
/** Somebody behind an open book. */
export const Reader = createLucideIcon('reader', [['circle', { cx: '12', cy: '5.5', r: '2.5', key: 'head' }], ['path', { d: 'M12 21c-2.6-1.6-5.3-2.3-8.5-2.3v-8.2c3.2 0 5.9.8 8.5 2.5 2.6-1.7 5.3-2.5 8.5-2.5v8.2c-3.2 0-5.9.7-8.5 2.3z', key: 'book' }], ['path', { d: 'M12 13v8', key: 'fold' }]]);
/** One page in three parts. */
export const Layout = createLucideIcon('layout-parts', [['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2.5', key: 'page' }], ['path', { d: 'M10 3v18M10 12h11', key: 'parts' }]]);
/** Three tiles and a plus. */
export const Parts = createLucideIcon('parts', [['rect', { x: '3', y: '3', width: '6.5', height: '6.5', rx: '1.5', key: 'a' }], ['rect', { x: '3', y: '14.5', width: '6.5', height: '6.5', rx: '1.5', key: 'b' }], ['rect', { x: '14.5', y: '14.5', width: '6.5', height: '6.5', rx: '1.5', key: 'c' }], ['path', { d: 'M17.75 3v6.5M14.5 6.25H21', key: 'plus' }]]);
/** A filled stone, for what depends on a source with a price. */
export function Gold({ size = 18 }: { size?: number }) {
  return <svg className="sh-gold" width={size} height={size} viewBox="0 0 18 18" aria-hidden="true"><path d="M4.5 2h9l3.4 4.6L9 15.9 1.1 6.6z" fill="#f7b32b" /><path d="M4.5 2h9l-2 4.6h-5z" fill="#ffd76a" /><path d="M1.1 6.6h5.4L9 15.9z" fill="#f09a1c" /><path d="M11.5 6.6h5.4L9 15.9z" fill="#e08a12" /><path d="M4.5 2l2 4.6H1.1z" fill="#fbc548" /></svg>;
}
/** A phone on its side, with a mark at both ends. */
export const Lying = createLucideIcon('phone-lying', [['rect', { x: '2', y: '6', width: '20', height: '12', rx: '2.5', key: 'phone' }], ['path', { d: 'M5.5 11.5v1M18.5 11.5v1', key: 'marks' }]]);
/** A line that jumps up and down on its way to the right. */
export const Zigzag = createLucideIcon('zigzag', [['path', { d: 'M2 7h2.6c1 0 1.7.5 2 1.4l2.7 8.4c.3.9 1.6.9 1.9 0l3.4-10.2c.3-.9 1.6-.9 1.9 0l1.4 4.2', key: 'line' }], ['path', { d: 'm15 9.6 3 1.9 2-3', key: 'arrow' }], ['path', { d: 'M22 4v.01', key: 'dot' }]]);
/** Three small rings, joined to a triangle that points down to the right. */
export const Joined = createLucideIcon('rings-joined', [['circle', { cx: '5', cy: '9.8', r: '2', key: 'a' }], ['circle', { cx: '18.8', cy: '5.2', r: '2', key: 'b' }], ['circle', { cx: '15.5', cy: '18.8', r: '2', key: 'c' }], ['path', { d: 'M7 9.2l9.9-3.4M6.5 11.2l7.5 6.2M18.3 7.2l-2.3 9.6', key: 'lines' }]]);
/** A cloud that is alike on both sides, with an arrow going up into it. */
export const CloudUp = createLucideIcon('cloud-up', [['path', { d: 'M7 19.4h-.6a4.6 4.6 0 0 1-.7-9.15 6.4 6.4 0 0 1 12.6 0 4.6 4.6 0 0 1-.7 9.15H17', key: 'cloud' }], ['path', { d: 'M12 20v-9.3M8.9 13.6 12 10.5l3.1 3.1', key: 'arrow' }]]);
/** Head and shoulders, closed at the bottom. */
export const Bust = createLucideIcon('bust', [['circle', { cx: '12', cy: '7.4', r: '4.2', key: 'head' }], ['path', { d: 'M4.8 20.5c0-4 3.2-6.3 7.2-6.3s7.2 2.3 7.2 6.3z', key: 'body' }]]);
/** A small head on an open arch. */
export const Somebody = createLucideIcon('somebody', [['circle', { cx: '12', cy: '7.1', r: '4', key: 'head' }], ['path', { d: 'M6.3 20.7v-1.9a5.7 5.7 0 0 1 11.4 0v1.9', key: 'body' }]]);
/** Two of them, both closed at the bottom. */
export const Pair = createLucideIcon('pair', [['circle', { cx: '9.5', cy: '7.5', r: '4', key: 'head' }], ['path', { d: 'M2.5 20.5c0-3.7 3-6 7-6s7 2.3 7 6z', key: 'body' }], ['path', { d: 'M15.8 3.6a4 4 0 0 1 0 7.8M18 14.8c2.3.9 3.7 3 3.7 5.7h-1.6', key: 'second' }]]);
/** A box cut by a slanted line. The part behind the line is only hinted at. */
export const Slant = createLucideIcon('slant', [['path', { d: 'M9 20H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9M15.5 3 8.5 21', key: 'front' }], ['path', { d: 'M19 4.3a2 2 0 0 1 1 1.7M20 10.5v3M20 18a2 2 0 0 1-1 1.7M13.5 20h1.5', key: 'back' }]]);
/** A dial with a gap at the bottom and its hand straight up. */
export const Dial = createLucideIcon('dial', [['path', { d: 'M5.6 20a10 10 0 1 1 12.8 0', key: 'rim' }], ['path', { d: 'M12 14.5V9.5', key: 'hand' }]]);
/** A full picture in the shape of a screen, with a light mark in two corners. */
export function Screen({ size = 16 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="3" fill="currentColor" /><path d="M6 11V8.5A.5.5 0 0 1 6.5 8H9M18 13v2.5a.5.5 0 0 1-.5.5H15" fill="none" stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" /></svg>;
}
/** The flag beside American English, drawn small. */
export function Flag() {
  return <svg width={15} height={10} viewBox="0 0 15 10" aria-hidden="true"><path fill="#f4f4f6" d="M0 0h15v10H0z" /><path d="M0 .7h15M0 3.6h15M0 6.45h15M0 9.3h15" stroke="#c8454f" strokeWidth="1.43" /><path fill="#3d4a7c" d="M0 0h6.5v5.2H0z" /></svg>;
}
/** A full cloud with the arrow left open. */
export function CloudFull({ size = 14 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 20a5.5 5.5 0 0 1-1.4-10.8 7 7 0 0 1 13.4-1.1A6 6 0 0 1 17.5 20z" fill="currentColor" /><path d="M12 17v-6.2M9.3 13.2 12 10.5l2.7 2.7" fill="none" stroke="var(--surface)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
