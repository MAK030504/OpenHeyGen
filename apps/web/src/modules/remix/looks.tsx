/** Examples of each look: the project's own photos with a filter and a wash of colour on top. They show the direction, not the work of a model. */
import { Pic, type PicName } from '../common/parts.tsx';

interface Look { name: string; pic: PicName; filter: string; wash?: string }
const mix = (a: string, b: string) => `linear-gradient(to bottom right, ${a}, ${b})`;
export const LOOKS: Look[] = [
  { name: 'Anime', pic: 'presenter', filter: 'url(#rx-flat) saturate(1.3) brightness(1.06)' },
  { name: 'Claymation', pic: 'presenter', filter: 'blur(1px) saturate(1.5) contrast(1.15) brightness(1.04)' },
  { name: 'Watercolor', pic: 'presenter', filter: 'url(#rx-paint) saturate(1.2) brightness(1.22) contrast(.86)' },
  { name: 'Comic book', pic: 'coffee', filter: 'url(#rx-comic) saturate(1.5)' },
  { name: 'Impasto oil', pic: 'presenter', filter: 'url(#rx-paint) saturate(1.6) contrast(1.2)' },
  { name: 'Anime key drawing', pic: 'presenter', filter: 'url(#rx-lines) contrast(1.1)' },
  { name: 'Screen print', pic: 'presenter', filter: 'url(#rx-flat) grayscale(1) contrast(1.5)', wash: mix('rgb(255 77 109 / .75)', 'rgb(255 196 61 / .75)') },
  { name: 'Pencil sketch', pic: 'presenter', filter: 'url(#rx-pencil)' },
  { name: 'Sumi-e ink', pic: 'ocean', filter: 'url(#rx-paint) grayscale(1) invert(1) contrast(1.5) brightness(1.1)' },
  { name: 'Neon nightclub', pic: 'maker', filter: 'brightness(.62) contrast(1.35) saturate(.7)', wash: mix('rgb(255 0 170 / .7)', 'rgb(0 120 255 / .75)') },
  { name: 'Sunny beach', pic: 'maker', filter: 'brightness(1.18) saturate(1.25)', wash: mix('rgb(255 214 130 / .5)', 'rgb(110 210 255 / .5)') },
  { name: 'Painted anime', pic: 'coffee', filter: 'url(#rx-flat) saturate(1.5) brightness(1.08)' },
  { name: 'Rainy Tokyo', pic: 'maker', filter: 'brightness(.6) contrast(1.25) saturate(.8)', wash: mix('rgb(0 110 160 / .6)', 'rgb(230 60 120 / .55)') },
  { name: 'Thunderstorm', pic: 'maker', filter: 'brightness(.5) contrast(1.4) saturate(.35)', wash: mix('rgb(40 60 110 / .6)', 'rgb(150 170 230 / .4)') },
  { name: 'Snow and lights', pic: 'coffee', filter: 'brightness(1.1) saturate(.6)', wash: mix('rgb(190 220 255 / .7)', 'rgb(255 214 150 / .5)') },
  { name: 'Synthwave', pic: 'coffee', filter: 'brightness(.8) contrast(1.2) saturate(1.5)', wash: mix('rgb(255 60 190 / .7)', 'rgb(70 40 255 / .7)') },
  { name: 'Pencil and marker', pic: 'maker', filter: 'url(#rx-pencil)', wash: mix('rgb(255 220 90 / .7)', 'rgb(120 220 255 / .7)') },
  { name: 'Forest green paint', pic: 'lens', filter: 'brightness(1.4) saturate(.6)', wash: mix('rgb(20 110 60 / .75)', 'rgb(80 150 70 / .7)') },
  { name: 'Neon arcade', pic: 'lens', filter: 'brightness(1.3) saturate(1.8)', wash: mix('rgb(0 230 255 / .65)', 'rgb(255 0 150 / .7)') },
  { name: 'Optic white', pic: 'coffee', filter: 'grayscale(.85) brightness(1.4) contrast(.92)' },
  { name: 'Sand beige', pic: 'coffee', filter: 'sepia(.55) brightness(1.15) saturate(.8)' },
  { name: 'Concrete loft', pic: 'maker', filter: 'saturate(.35) contrast(1.1)' },
];
export const lookOf = (name: string): Look => LOOKS.find((l) => l.name === name) ?? LOOKS[0]!;
export function LookPic({ look }: { look: Look }) { return <span className="rx-pic"><Pic of={look.pic} at="50% 30%" look={look.filter} />{look.wash ? <i style={{ background: look.wash }} /> : null}</span>; }

const curve = '0 .07 .28 .6 .84 .95 1'; const edge = '-1 -1 -1 -1 8 -1 -1 -1 -1';
const Table = ({ values }: { values: string }) => <feComponentTransfer><feFuncR type="table" tableValues={values} /><feFuncG type="table" tableValues={values} /><feFuncB type="table" tableValues={values} /></feComponentTransfer>;
const Ink = ({ soft, weight }: { soft: number; weight: number }) => <><feColorMatrix in="SourceGraphic" type="saturate" values="0" /><feGaussianBlur stdDeviation={soft} /><feConvolveMatrix order="3" kernelMatrix={edge} divisor={weight} preserveAlpha="true" /><Table values="1 0" /><feColorMatrix type="saturate" values="0" result="ink" /></>;
/** Once on the page. The looks point to these by name. */
export function Filters() {
  return <svg className="rx-filters" aria-hidden="true"><defs>
    {/* Smooth surfaces under thin ink lines. */}
    <filter id="rx-flat" colorInterpolationFilters="sRGB"><Ink soft={.6} weight={1.6} /><feGaussianBlur in="SourceGraphic" stdDeviation="1.3" /><Table values={curve} /><feBlend mode="multiply" in2="ink" /></filter>
    <filter id="rx-comic" colorInterpolationFilters="sRGB"><Ink soft={.4} weight={.7} /><feGaussianBlur in="SourceGraphic" stdDeviation="1" /><Table values="0 .02 .22 .62 .92 1" /><feBlend mode="multiply" in2="ink" /></filter>
    <filter id="rx-paint" colorInterpolationFilters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="4" result="n" /><feGaussianBlur in="SourceGraphic" stdDeviation=".7" /><feDisplacementMap in2="n" scale="4" /></filter>
    <filter id="rx-lines" colorInterpolationFilters="sRGB"><Ink soft={.8} weight={.35} /></filter>
    <filter id="rx-pencil" colorInterpolationFilters="sRGB"><Ink soft={.6} weight={.6} /><feColorMatrix in="SourceGraphic" type="saturate" values="0" /><Table values=".5 .84 .98 1" /><feBlend mode="multiply" in2="ink" /></filter>
  </defs></svg>;
}
