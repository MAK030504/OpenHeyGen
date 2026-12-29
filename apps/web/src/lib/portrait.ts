import { ProviderError, type ProviderAdapter, type RunContext } from '@openheygen/contracts'

export const portraitId = 'portrait'
const setup = 'Open AI Sources → Animation and set up InfiniteTalk on your computer.'

export async function portraitInstalled(signal: AbortSignal) {
  const { moduleStatus } = await import('./local-module.tsx')
  return (await moduleStatus(portraitId, signal)).ready
}

async function check({ signal }: RunContext) {
  try {
    const ok = await portraitInstalled(signal)
    return { ok, message: ok ? 'InfiniteTalk is ready.' : setup }
  } catch {
    signal.throwIfAborted()
    return { ok: false, message: 'Connect this computer in AI Sources before setting up InfiniteTalk.' }
  }
}

// Studio supplies approved media after checking the presenter and recording. The
// same path also re-checks permission before a generated face is saved or reused.
export const portrait: ProviderAdapter = {
  manifest: {
    id: portraitId, name: 'InfiniteTalk', location: 'local', stages: ['talking-photo'],
    credentials: [], worksInBrowser: true,
    tagline: 'Animate one person speaking on a Linux PC with an NVIDIA graphics card.',
    dataSent: 'The photo, speech and movement directions go to the paired computer. No cloud service is used.',
  },
  check,
  async availableStages(ctx) {
    return (await check(ctx)).ok ? ['talking-photo'] : []
  },
  async prepare(ctx) {
    const status = await check(ctx)
    if (!status.ok) throw new ProviderError(portraitId, 'unsupported', status.message)
  },
  talkingPhoto: {
    minSeconds: 1, maxSeconds: 40, resolutions: ['480p', '720p'],
    estimate: () => ({ usd: 0, note: 'Free on this computer. Long recordings are split into takes of up to 40 seconds.' }),
    async animate({ photo, audio, motionPrompt, resolution, durationSec, permitted }, ctx) {
      if (permitted !== true) throw new ProviderError(portraitId, 'invalid-input',
        'Confirm permission for the photo and recording before animating this scene.')
      const { runModule } = await import('./local-module.tsx')
      ctx.signal.throwIfAborted()
      try {
        const { blob } = await runModule(portraitId, {
          motionPrompt: motionPrompt?.trim() ?? '', resolution, durationSec, permitted,
        }, {
          files: { photo, audio }, signal: ctx.signal,
          progress: note => ctx.onProgress?.({ phase: 'running', note }),
        })
        if (!blob?.size || blob.type !== 'video/mp4') throw Error('The result was empty. Try another photo and recording.')
        return { video: blob }
      } catch (error) {
        ctx.signal.throwIfAborted()
        throw new ProviderError(portraitId, 'unknown', error instanceof Error ? error.message : setup)
      }
    },
  },
}
