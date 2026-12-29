"""Adapted from ACE-Step 1.5 docs/en/INFERENCE.md, MIT (LICENSE-acestep.txt).
https://github.com/ACE-Music/ACE-Step-1.5/tree/2e59c9d00d62c86ddb3d3b779203a20663f001f7
Only text-to-music. No source audio, reference, model download or arbitrary task.
"""
import json
import os
import sys
from pathlib import Path

root = Path.cwd()
sys.path.insert(0, str(root))
output = Path(sys.argv[1]).resolve()
if sys.argv[2:] == ["--job-file"]:
    request = output / "score.json"
    try:
        job = json.loads(request.read_text(encoding="utf-8"))
    finally:
        request.unlink(missing_ok=True)
else:
    job = json.load(sys.stdin)


last_stage = None


def stage(name):
    global last_stage
    if name != last_stage:
        last_stage = name
        print("STUDIO:" + json.dumps({"stage": name}), flush=True)


def report(value, *args, **kwargs):
    # The background diffusion estimator repeats the same description with
    # time-based fractions. Only relay transitions that the worker has reached.
    desc = kwargs.get("desc", "")
    if desc.startswith("Preparing inputs"):
        stage("preparing")
    elif desc.startswith("Generating music"):
        stage("generating")
    elif desc.startswith("Decoding audio"):
        stage("decoding")
    elif desc.startswith("Preparing audio data"):
        stage("saving")


stage("loading")
from acestep.handler import AceStepHandler
from acestep.inference import GenerationConfig, GenerationParams, generate_music
from acestep.model_downloader import check_main_model_exists, get_checkpoints_dir

if not check_main_model_exists(get_checkpoints_dir()):
    stage("missing")
    sys.exit(1)
handler = AceStepHandler()
_, ready = handler.initialize_service(
    project_root=str(root), config_path="acestep-v15-turbo",
    device=os.environ.get("ACESTEP_DEVICE", "auto"),
)
if not ready:
    sys.exit(1)
params = GenerationParams(
    caption=job["prompt"], lyrics=job["lyrics"].strip() or "[Instrumental]",
    instrumental=not job["lyrics"].strip(), bpm=job["tempo"], duration=job["seconds"],
    thinking=False, use_cot_metas=False, use_cot_caption=False, use_cot_language=False,
)
stage("preparing")
result = generate_music(
    handler, None, params, GenerationConfig(batch_size=1, audio_format="mp3"),
    save_dir=str(output), progress=report,
)
if not result.success or not result.audios or not result.audios[0].get("path"):
    sys.exit(1)
stage("saving")
path = Path(result.audios[0]["path"]).resolve()
if path.parent != output or path.suffix != ".mp3" or not 0 < path.stat().st_size <= 20 * 1024 * 1024:
    sys.exit(1)
path.replace(output / "score.mp3")
