# Studio timeline

Source [walterlow/freecut](https://github.com/walterlow/freecut/tree/ba4ecbe54442a5679e9fcb2c11c19e83ea28aa4f), commit `ba4ecbe54442a5679e9fcb2c11c19e83ea28aa4f`. MIT, see LICENSE. This revision has the IndexedDB project API. Newer releases require a user-selected workspace directory.

The files under src are upstream files. Keep the editor, timeline, composition, import and export, storage, settings and project services. Leave out upstream entry points, routes, project list, branding, public assets, analytics, remote model panels and workers, tests, docs and development tools. The reduced package and lock file start from the same snapshot. Use the browser's available codecs, native fonts and the built-in audio resampler. No SoundTouch, auxiliary encoder or model packages.

The Studio adapter opens a local cut of the scenes. Studio retains the script, presenter generation, captions and interactive authoring. The timeline owns multitrack edits, keyframes, saved playback position and its final rendered movie. The parent only speaks the window messaging protocol. Build-time changes are isolated in patches. Serve the index and generated notices together under timeline/.
