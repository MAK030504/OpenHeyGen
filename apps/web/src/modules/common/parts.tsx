/** Small parts the app screens share. The boxes and colours are in parts.css. */
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import type { StubId } from '../../stubs/index.ts';
import { StubBanner, StubButton } from '../../stubs/ui.tsx';
import '../frame.css';
import './parts.css';

const FILES = { presenter: 'avatar-presenter', maker: 'hero-studio', coffee: 'hero-commercial', ocean: 'hero-ocean', lens: 'model-cinema', translate: 'show-translate', slides: 'show-slides', podcast: 'show-podcast', captions: 'show-captions', interactive: 'show-interactive', batch: 'show-batch', cinematic: 'show-cinematic', cleanup: 'show-cleanup' } as const;
export type PicName = keyof typeof FILES;
/** One of the project's own pictures, filling its box. at = the point that stays in view, zoom = how close. */
export function Pic({ of, at = '50% 50%', zoom = 1, look, className = '' }: { of: PicName; at?: string; zoom?: number; look?: string; className?: string }) {
  const style: CSSProperties = { objectPosition: at, scale: zoom === 1 ? undefined : String(zoom), transformOrigin: at, filter: look };
  return <img className={`md-pic ${className}`} src={`./showcase/${FILES[of]}.avif`} width={1280} height={720} decoding="async" alt="" style={style} />;
}
/** A pill with two or more parts, one of them on. */
export function Switch<T extends string>({ label, value, options, onChange, className = '' }: { label: string; value: T; options: Array<{ value: T; text?: ReactNode }>; onChange: (v: T) => void; className?: string }) {
  return <div className={`md-switch ${className}`} role="group" aria-label={label}>{options.map((o) => <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.text ?? o.value}</button>)}</div>;
}
export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="md-toggle"><span>{label}</span><input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /></label>;
}
/** The dark button with a coloured edge that goes round. */
export function RimButton({ stub, className = '', children, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & { stub: StubId }) {
  return <StubButton stub={stub} className={`md-rim ${className}`} {...rest}><span>{children}</span></StubButton>;
}
/** A small ring of light that turns behind a glass card. y = its middle, from the top of the page. */
export function Halo({ y, turn = 0 }: { y: number; turn?: number }) { return <div className="md-halo" aria-hidden="true"><i style={{ top: y, animationDelay: `${-48 * turn}s` }} /></div>; }
/** Goes after the last block, where it moves nothing. */
export function Note({ stub }: { stub: StubId }) { return <div className="md-note"><StubBanner stub={stub} /></div>; }
