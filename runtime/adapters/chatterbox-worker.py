"""Run one request in a private working directory. Only installation uses the network."""
import hashlib
import json
from pathlib import Path
import sys

REVISION = "5bb1f6ee58e50c3b8d408bc82a6d3740c2db6e18"
FILES = {
    "ve.pt": "4b16d836bc598509860f6fa068165a8bb5e9ac84f05582dfcf278a5a372879f1",
    "t3_mtl23ls_v3.safetensors": "5abca8321ede76f8e61f1cc0d19aea6c946b28871017ce8726f8a69203f05953",
    "s3gen.pt": "9b9ff07e60b20c136e2b1b3d7563a24604e8d2c4c267888d1ee929dd0151d2a3",
    "grapheme_mtl_merged_expanded_v1.json": "d27fb3f2fd38ca39b7bbfbf83a13b3c617e551df",
    "Cangjie5_TC.json": "d77891f84ca1db0d6f7058a4ee081d4bb0bfe88e",
    "s3gen.safetensors": "2b78103c654207393955e4900aac14a12de8ef25f4b09424f1ef91941f161d4e",
}


def fail(message):
    print("ERROR", message)
    sys.exit(1)


def install(root):
    print("STEP Checking the local voice tools…")
    try:
        from chatterbox import ChatterboxMultilingualTTS, ChatterboxVC
        from perth import PerthImplicitWatermarker
        if not all((ChatterboxMultilingualTTS, ChatterboxVC, PerthImplicitWatermarker)):
            raise ImportError()
    except Exception:
        fail("The voice tools could not load. Check the setup requirements and reinstall them.")
    from huggingface_hub import hf_hub_download
    for i, (name, expected) in enumerate(FILES.items(), 1):
        print(f"STEP Getting voice file {i} of {len(FILES)}…")
        try:
            file = Path(hf_hub_download(
                "ResembleAI/chatterbox", filename=name, revision=REVISION,
                token=False, local_dir=root,
            ))
        except Exception:
            fail("Could not download a voice file. Check your connection and disk space, then try setup again.")
        print(f"STEP Checking voice file {i} of {len(FILES)}…")
        # Git blob IDs for the two small dictionaries, LFS digests for the tensors.
        digest = (hashlib.sha1(f"blob {file.stat().st_size}\0".encode())
                  if len(expected) == 40 else hashlib.sha256())
        with file.open("rb") as handle:
            for block in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(block)
        if digest.hexdigest() != expected:
            file.unlink()
            fail("A voice file was damaged. Run setup again to replace it.")


def check_recording(path, minimum, maximum):
    import soundfile as sf
    try:
        sound = sf.info(path)
        if (sound.format != "WAV" or sound.channels != 1 or sound.subtype != "PCM_16"
                or not minimum <= sound.duration <= maximum):
            raise ValueError()
        with sf.SoundFile(path) as recording:
            if not any(abs(block).max() > 0.001 for block in recording.blocks(blocksize=16384, dtype="float32")):
                fail("The recording is silent. Check your microphone and try again.")
    except (OSError, ValueError, RuntimeError):
        fail(f"Choose a clear recording between {minimum} and {maximum} seconds long.")


def render(root, action):
    print("STEP Checking your recording…")
    check_recording("voice.wav", 5, 15)
    if action == "convert":
        check_recording("source.wav", 1, 30)

    print("STEP Loading the local voice model…")
    import torch
    import soundfile as sf
    from chatterbox import ChatterboxMultilingualTTS, ChatterboxVC, SUPPORTED_LANGUAGES

    device = "cuda" if torch.cuda.is_available() else "mps" if torch.backends.mps.is_available() else "cpu"
    if action == "convert":
        model = ChatterboxVC.from_local(root, device)
        print("STEP Converting your recording…")
        audio = model.generate(audio="source.wav", target_voice_path="voice.wav")
    else:
        settings = json.loads(Path("speech.json").read_text(encoding="utf-8"))
        if settings["language"] not in SUPPORTED_LANGUAGES:
            fail("Choose a supported language for your script.")
        model = ChatterboxMultilingualTTS.from_local(root, device, t3_model="v3")
        print("STEP Reading the script in your voice…")
        audio = model.generate(
            settings["text"], language_id=settings["language"], audio_prompt_path="voice.wav",
            exaggeration=settings["expression"], cfg_weight=settings["guidance"],
        )
    if audio.numel() == 0 or not torch.isfinite(audio).all() or audio.abs().max() < 0.0001:
        fail("No speech came back. Try a clearer voice sample or a shorter line.")
    print("STEP Saving the recording…")
    sf.write("result.wav", audio.flatten().cpu().numpy(), model.sr, subtype="PCM_16")


if __name__ == "__main__":
    command, directory = sys.argv[1:]
    if command == "install":
        install(Path(directory))
    else:
        try:
            render(Path(directory), command)
        except (ImportError, FileNotFoundError):
            fail("Some voice tools are missing. Run setup again to repair them.")
        except (RuntimeError, MemoryError):
            fail("The voice model could not finish. Close other memory-heavy apps or try a shorter recording.")
        except Exception:
            fail("Could not produce speech. Try a clear solo sample and a shorter line.")
