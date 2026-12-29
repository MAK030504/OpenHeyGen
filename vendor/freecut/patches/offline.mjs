// Source locations refer to the revision in UPSTREAM.md. Keep the vendor tree
// intact. Stop on an obsolete patch instead of quietly re-enabling a download.
const changes = {
  'features/editor/components/editor.tsx': [
    [2, 2, 'useNavigate', "import { useNavigate, timelineError } from '/bridge.ts'"],
    [39, 39, 'useTtsGenerateDialogStore'],
    [58, 62, 'LazyTtsGenerateDialog'],
    [168, 168, 'ttsGenerateDialogOpen'],
    [185, 189, 'ttsGenerateDialogOpen'],
    [199, 199, 'useRouter'],
    [294, 300, 'router.invalidate'],
    [302, 302, 'Failed to load timeline', 'timelineError(error)'],
    [326, 326, 'router,'],
    [355, 355, 'return;', "throw Error('A save is already running. Wait for it to finish.')"],
  ],
  'features/editor/components/toolbar.tsx': [
    [2, 2, 'useNavigate', "import { useNavigate } from '/bridge.ts'"],
    [24, 24, 'LocalInferenceStatusPill'],
    [116, 116, 'LocalInferenceStatusPill'],
    [154, 170, 'github.com'],
  ],
  'features/editor/components/unsaved-changes-dialog.tsx': [
    [2, 2, 'useNavigate', "import { useNavigate } from '/bridge.ts'"],
  ],
  'features/editor/components/media-sidebar.tsx': [
    [52, 52, './ai-panel'],
    [333, 333, "id: 'ai'"],
    [777, 780, '<AiPanel'],
  ],
  'features/editor/components/settings-dialog.tsx': [
    [80, 80, "id: 'whisper'"],
    [462, 531, "activeSection === 'whisper'"],
  ],
  'features/media-library/components/media-card.tsx': [
    [163, 163, 'isTranscribable', 'const isTranscribable = false;'],
    [173, 173, 'isTaggable', 'const isTaggable = false;'],
  ],
  'features/timeline/components/timeline-item/index.tsx': [
    [2432, 2432, 'canGenerateCaptions', 'canGenerateCaptions={false}'],
  ],
  'features/media-library/transcription/lib/bridge.ts': [
    [48, 51, 'whisper.worker', "createWorker: () => { throw Error('Use Captions in Studio to transcribe a recording.') },"],
  ],
  'lib/analysis/create-lfm-worker.ts': [
    [7, 11, '?worker', "export function createLfmSceneWorker() { throw Error('Scene analysis is unavailable offline.') }"],
  ],
  'lib/analysis/create-gemma-worker.ts': [
    [7, 11, '?worker', "export function createGemmaSceneWorker() { throw Error('Scene analysis is unavailable offline.') }"],
  ],
  'features/export/components/export-dialog.tsx': [
    [135, 135, "'mp3'", "const [audioContainer, setAudioContainer] = useState<ClientAudioContainer>('wav');"],
    [254, 254, "'mp3'", "setAudioContainer('wav');"],
    [277, 277, "'mp3'"],
    [795, 795, '</Button>', `</Button>
      {isVideoResult && clientRender.result?.blob && (
        <Button variant="outline" onClick={() => window.parent.postMessage({
          type: 'timeline:video', blob: clientRender.result.blob, duration: clientRender.result.duration, mimeType: clientRender.result.mimeType
        }, location.origin)}>Save to Studio</Button>
      )}`],
  ],
  'features/export/utils/canvas-render-orchestrator.ts': [
    [802, 811, '@mediabunny/mp3-encoder'],
  ],
  // Use FreeCut's built-in resampling fallback for speed changes in exports.
  'features/export/utils/canvas-audio.ts': [
    [1260, 1348, 'soundtouchjs', '{'],
  ],
  'features/composition-runtime/components/pitch-corrected-audio.tsx': [
    [113, 113, 'audio.preservesPitch', 'audio.preservesPitch = false;'],
  ],
  'shared/media/ac3-decoder.ts': [
    [23, 37, '@mediabunny/ac3', "throw Error('Convert Dolby audio to AAC or WAV before importing this file.');"],
  ],
  'shared/typography/font-loader.ts': [
    [85, 164, 'fonts.googleapis.com', 'async function loadGoogleFont(name: string) { return getFontConfig(name).family; }'],
  ],
};

export default function offline() {
  return {
    name: 'studio-timeline-offline',
    enforce: 'pre',
    transform(source, id) {
      const path = id.split('/freecut/src/')[1];
      if (!path || !/\.tsx?$/.test(path)) return null;
      if (path === 'shared/typography/font-catalog.ts') {
        return `export const DEFAULT_TEXT_FONT_FAMILY = 'Arial';
          export const FONT_CATALOG = ['Arial', 'Georgia', 'Courier New', 'Times New Roman', 'Verdana', 'Trebuchet MS']
            .map(family => ({ value: family, family, label: family, weights: [400, 700] }));`;
      }
      const lines = source.split(/\r?\n/);
      for (const [first, last, anchor, replacement = ''] of [...(changes[path] ?? [])].reverse()) {
        if (!lines.slice(first - 1, last).join('\n').includes(anchor))
          this.error('Update the Studio patch for ' + path + ' at line ' + first);
        lines.splice(first - 1, last - first + 1, replacement);
      }
      return lines.join('\n')
        .replaceAll('FreeCut', 'Studio')
        .replace(/Back to projects/gi, 'Back to Studio');
    },
  };
}
