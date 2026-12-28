/** Three soft colour fields that turn slowly behind a page. low = only in the lower half, middle = not behind the title, near = smaller and paler, around the cards of one page. */
export function Glow({ area }: { area: 'low' | 'middle' | 'full' | 'near' }) {
  return <div className="sh-glow" data-area={area} aria-hidden="true"><i /></div>;
}
