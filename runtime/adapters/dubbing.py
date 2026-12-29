"""Translate between the studio's timed cues and the pinned local speech tools."""
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile

ACTION, ROOT = sys.argv[1], Path(sys.argv[2])
VENDOR = Path(__file__).resolve().parents[1] / 'vendor'
sys.path[:0] = [str(VENDOR / 'masis-dub'), str(VENDOR / 'whisperx'), str(ROOT / 'qwen3-tts')]
RATE = 16000
OUT_RATE = 24000


def stage(text):
    print('STAGE', text, flush=True)


def fail(text):
    print('ISSUE', text, flush=True)
    raise SystemExit(1)


def install():
    from huggingface_hub import hf_hub_download
    from nltk.tokenize.punkt import PunktParameters, save_punkt_params

    # Masis already cuts the transcript into sentences. Use Punkt's built-in
    # punctuation rules for WhisperX without fetching a second training corpus.
    punkt = ROOT / 'nltk' / 'tokenizers' / 'punkt_tab' / 'english'
    punkt.mkdir(parents=True, exist_ok=True)
    save_punkt_params(PunktParameters(), str(punkt))
    models = json.loads(Path(__file__).with_name('dubbing-models.json').read_text())
    for label, model in models.items():
        for i, (filename, digest) in enumerate(model['files'].items(), 1):
            stage(f"Getting the {label} model · file {i} of {len(model['files'])}")
            file = Path(hf_hub_download(model['repo'], filename, revision=model['revision'],
                                        local_dir=ROOT / label, token=False))
            if len(digest) == 64:
                check = hashlib.sha256()
            else:
                check = hashlib.sha1(f"blob {file.stat().st_size}\0".encode())
            with file.open('rb') as stream:
                for part in iter(lambda: stream.read(1024 * 1024), b''):
                    check.update(part)
            if check.hexdigest() != digest:
                file.unlink()
                fail(f'The {label} download was damaged. Please retry setup.')


def align_english(audio, words):
    import nltk
    import whisperx
    from masis_dub.detection import segments
    from masis_dub.speakers import cut_lines
    from masis_dub.turns import Turns

    nltk.data.path[:] = [str(ROOT / 'nltk')]
    # Missing sentence data would otherwise trigger a download during inference.
    try:
        nltk.data.load('tokenizers/punkt_tab/english.pickle')
    except (LookupError, OSError):
        fail('The timing tools are incomplete. Open Advanced setup and reinstall dubbing.')
    parts = cut_lines(segments(words, Turns()))
    for part in parts:
        part['end'] = min(part['end'], len(audio) / RATE)
    if not parts or any(p['end'] <= p['start'] for p in parts):
        return words, False
    if [w for part in parts for w in part['text'].split()] != [w for _, _, w in words]:
        return words, False
    stage('Matching English words to the recording…')
    model, metadata = whisperx.load_align_model('en', 'cpu', model_name=str(ROOT / 'timing'), model_cache_only=True)
    result = whisperx.align(parts, model, metadata, audio, 'cpu',
                            progress_callback=lambda n: stage(f'Matching English words · {n:.0f}%'))
    # An unalignable sentence can have no words. Keep the full ASR transcript
    # and its original times whenever the alignment would lose words.
    refined = result['word_segments']
    if [r['word'] for r in refined] != [w for _, _, w in words]:
        return words, False
    timed = [(r.get('start', a), r.get('end', b), w) for r, (a, b, w) in zip(refined, words)]
    if any(not 0 <= a < b <= len(audio) / RATE + .001 for a, b, _ in timed):
        return words, False
    return timed, True


def transcribe(audio, request):
    from masis_dub.transcribe import transcribe as recognize
    from masis_dub.speakers import join_words
    from whisperx.utils import LANGUAGES

    code = request.get('language') or None
    if code and code not in LANGUAGES:
        fail('Choose a supported original language or let the app detect it.')
    stage('Finding speech and transcribing the recording…')
    words, code = recognize(audio, language=code, model=str(ROOT / 'transcript'))
    if not words:
        fail('No speech was found. Try a clearer clip or import a script.')
    words, aligned = align_english(audio, words) if code == 'en' else (words, False)
    parts = []
    for a, b, word in words:
        # Masis strips leading spaces. The editor needs to know where to join words.
        previous = parts[-1]['text'].strip() if parts else ''
        text = join_words([previous, word])[len(previous):] if previous else word
        parts.append({'text': text,
                      'timestamp': [float(a), float(b)]})
    result = {'words': parts, 'language': code, 'aligned': aligned}
    Path('words.json').write_text(json.dumps(result, ensure_ascii=False, allow_nan=False), encoding='utf-8')


def speak(audio, request):
    import numpy as np
    import soundfile as sf
    from masis_dub.speakers import MIN_REF, MAX_LINE
    from masis_dub.synth import Voice, voice_line
    from masis_dub.voices.qwen3 import Qwen3Model

    lang = request.get('language')
    if request.get('consent') is not True or not isinstance(lang, str) or not Qwen3Model.supports(lang):
        fail('Choose a supported language and confirm permission for each speaker.')
    refs, takes = request.get('references'), request.get('lines')
    if not isinstance(refs, list) or not isinstance(takes, list) or not 1 <= len(refs) <= len(takes) <= 200:
        fail('Choose at least one voice sample and up to 200 lines.')
    lines = []
    seen = set()
    for i, row in enumerate(refs + takes):
        if not isinstance(row, dict):
            fail('Check the selected samples and lines, then try again.')
        a, b, text = row.get('start'), row.get('end'), row.get('text')
        if not (type(a) in (float, int) and type(b) in (float, int) and
                0 <= a < b <= len(audio) / RATE + .15 and isinstance(text, str) and text.strip() and len(text) <= 500):
            fail('Check for missing text, lines longer than 500 characters or times outside the video.')
        line = {'id': i, 'a': a, 'b': min(b, len(audio) / RATE), 'text': text}
        if int(a * RATE) >= int(line['b'] * RATE):
            fail('A cue begins after the audio ends. Check the cue times.')
        if i < len(refs):
            if not MIN_REF - 1e-6 <= line['b'] - a <= MAX_LINE + 1e-6 or np.max(np.abs(audio[int(a * RATE):int(line['b'] * RATE)])) < .001:
                fail('Choose a clear original voice sample between 1.2 and 12 seconds long.')
            # The pinned Voice.prompt adds 50 ms before and 80 ms after a line.
            # Keep that padding inside the excerpt the user actually selected.
            line['a'] += .05
            line['b'] -= .08
        else:
            ref, index = row.get('reference'), row.get('index')
            if type(ref) is not int or not 0 <= ref < len(refs) or type(index) is not int or not 0 <= index < 200 or index in seen:
                fail('Check the selected speaker for each cue.')
            seen.add(index)
            line.update(ref=ref, say=text, index=index)
        lines.append(line)

    stage('Loading the local voice model…')
    voice = Voice(audio, RATE, str(Path.cwd()), Qwen3Model())
    # Return individual takes so recordings, locked text, simultaneous speakers
    # and later background edits all use the same draft and export path.
    with zipfile.ZipFile('takes.zip', 'x', compression=zipfile.ZIP_STORED) as archive:
        for n, line in enumerate(lines[len(refs):], 1):
            number = line['index'] + 1
            stage(f"Speaking line {n} of {len(takes)} · cue {number}")
            samples, _, speed = voice_line(voice, line, lines, audio, RATE, lang, OUT_RATE)
            # Masis allows spill into a pause. The editor fits that remainder
            # back into the cue, so enforce the speed limit across both steps.
            fit = max(1., len(samples) / (OUT_RATE * (line['b'] - line['a'])))
            if speed * fit > 2:
                fail(f'Cue {number} needs more than double speed. Shorten the line or extend its time.')
            peak = np.max(np.abs(samples)) if samples.size else 0
            if not np.isfinite(peak) or peak < .0001:
                fail(f'Cue {number} is silent. Check its original timing or try another voice sample.')
            if len(samples) > OUT_RATE * 60 or archive.fp.tell() + len(samples) * 2 + 1024 > 96 * 1024 ** 2:
                fail('The recordings are too long. Split the clip or use shorter lines.')
            wav = io.BytesIO()
            sf.write(wav, samples / max(1., peak / .98), OUT_RATE, format='WAV', subtype='PCM_16')
            archive.writestr(f"take-{line['index']}.wav", wav.getvalue())


if ACTION == 'install':
    install()
else:
    import numpy as np
    request = json.loads(Path('request.json').read_text(encoding='utf-8'))
    audio = np.fromfile('speech.f32', dtype='<f4')
    if not np.isfinite(audio).all() or np.max(np.abs(audio)) > 8:
        fail('The soundtrack could not be read. Choose another recording.')
    if ACTION == 'transcribe':
        transcribe(audio, request)
    elif ACTION == 'speak':
        speak(audio, request)
        # Only the requested recordings should remain while the client collects them.
        for reference in Path.cwd().glob('ref-*.wav'):
            reference.unlink()
        Path('request.json').unlink()
