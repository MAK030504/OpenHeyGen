// Run with Node 22+. The catalogue and comparison pages are public.
import { readFile, writeFile, rename } from 'node:fs/promises'
import { fetchCatalog, withRates, usd } from '../../packages/providers/src/imagineart-rates.mjs'
import { competitorSources, parseCompetitors } from './competitors.mjs'

const here = file => new URL(file, import.meta.url)
const output = here('../../packages/providers/src/rates.json')
const readme = here('../../README.md')
const start = '<!-- openheygen-rates -->'
const end = '<!-- /openheygen-rates -->'
const compare = data => JSON.stringify(data, (key, value) => key === 'date' ? undefined : value)

function table({date, models}) {
  // Keep the same output type and resolution across the ten entries.
  const rows = models.filter(m => m.kind === 'image' && !m.deprecated_at)
    .map(model => [model, model.providers.find(p => p.provider === 'ImagineArt' && p.unit === 'image' &&
      p.resolution.toLowerCase() === '1k' && !p.mode && !p.approximate)])
    .filter(([, p]) => p)
    .sort(([a,p], [b,q]) => p.usd - q.usd || a.id.localeCompare(b.id)).slice(0, 10)
  if (rows.length < 10) throw Error('Fewer than ten comparable 1K image models. Review the README selection.')
  const lines = rows.map(([m,p]) => {
    const name = m.name.replace(/[^\p{L}\p{N} .+()-]/gu, '')
    const others = m.providers.filter(v => v.provider !== 'ImagineArt' && v.unit === p.unit &&
      v.resolution.toLowerCase() === '1k' && !v.mode && !v.approximate)
    const values = others.map(v => v.provider + ' ' + usd(v.usd)).join(', ')
    return '| ' + name + ' | ' + usd(p.usd) + ' | ' + (values || '—') + ' |'
  })
  return [start, 'Ten lowest ImagineArt rates for one 1K image on ' + date + ', in US dollars. A dash means no matching public quote was found.', '',
    '| Model | ImagineArt · Official | Other providers at 1K |', '| --- | ---: | --- |', ...lines, end].join('\n')
}

async function replace(url, contents) {
  const temp = new URL(url.href + '.tmp')
  await writeFile(temp, contents)
  await rename(temp, url)
}

async function update() {
  const doc = await readFile(readme, 'utf8')
  const from = doc.indexOf(start)
  const to = doc.indexOf(end)
  if (from < 0 || to <= from || doc.lastIndexOf(start) !== from || doc.lastIndexOf(end) !== to)
    throw Error('Expected one pair of openheygen-rates markers in the README. Restore the table markers and try again.')
  const prior = JSON.parse(await readFile(output, 'utf8'))
  const catalog = await fetchCatalog()
  const pages = new Map()
  for (const url of competitorSources) {
    const response = await fetch(url, {signal: AbortSignal.timeout(60000), headers: {Accept:'text/html'}})
    if (!response.ok) throw Error(url + ' returned HTTP ' + response.status)
    pages.set(url, await response.text())
  }
  const comparisons = parseCompetitors(pages, catalog.date, catalog.models)
  if (!comparisons.length || comparisons.some(row => !catalog.models.some(m => m.id === row.model) ||
      !Number.isFinite(row.usd) || row.usd < 0 || !row.provider || !pages.has(row.source) ||
      !['image', 'video', 'second', 'edit'].includes(row.unit) || typeof row.resolution !== 'string'))
    throw Error('Unrecognized provider rows. Inspect the public tables.')
  const fresh = withRates(catalog, comparisons)
  for (const model of fresh.models) delete model.description
  fresh.sources = [...competitorSources, 'https://api.imagine.art/v1/models', 'https://api.imagine.art/v1/cost', 'https://api.imagine.art/v1/cost/rate']
  if (compare(prior) === compare(fresh)) return console.log('No model or rate changes.')
  const next = doc.slice(0, from) + table(fresh) + doc.slice(to + end.length)
  await replace(output, JSON.stringify(fresh, null, 2) + '\n')
  await replace(readme, next)
  console.log('Updated ' + fresh.models.length + ' models and ' + comparisons.length + ' provider quotes for ' + fresh.date)
}

update().catch(error => {
  console.error('Rates update stopped. ' + error.message, error.cause?.message || '')
  process.exitCode = 1
})
