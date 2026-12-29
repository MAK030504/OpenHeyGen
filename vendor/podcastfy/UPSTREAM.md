# Podcastfy

[souzatharsis/podcastfy](https://github.com/souzatharsis/podcastfy/tree/053b54a0917e35edb2808049499292361ccaae7b)
at `053b54a0917e35edb2808049499292361ccaae7b` is distributed under
[Apache-2.0](LICENSE). See [NOTICE](NOTICE) for attribution.

The unmodified upstream files here are `podcastfy/content_generator.py`,
`LICENSE` and `NOTICE`. The browser supplies source text, and Studio handles
speech, presenters and video. The command line, URL and file extractors,
speech engines, model dependencies, examples, configuration files, tests and
other upstream files are omitted.

On explicit installation, `runner.patch.py` copies the generator and notices
into a private Python environment. It replaces the provider and remote prompt
bootstrap with an injected chain, removes the deprecated remote cleaner and
disables image inputs. The adapter in
[`apps/runner/src/podcast/adapter.py`](../../apps/runner/src/podcast/adapter.py)
calls `ContentGenerator.generate_qa_content` with a local prompt and the
writer chosen for this request. Setup uses the standard library and bundled
source only. The writer runs separately.
