import { BrandMark } from '@openheygen/ui-theme';

/** The shared mark in one colour, for the rail, the assistant button and the studio. */
export function Mark({ size = 24 }: { size?: number }) { return <BrandMark plain className="sh-mark" size={size} />; }
/** The colours of the mark on the rail, for the pages that are not Home. */
export function MarkColours() { return <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true"><linearGradient id="sh-rainbow" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fda1ff" /><stop offset=".5" stopColor="#00c4ff" /><stop offset="1" stopColor="#4fdb5e" /></linearGradient></svg>; }
