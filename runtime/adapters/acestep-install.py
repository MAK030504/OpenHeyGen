"""Fetch ACE-Music's MIT default pack only during explicit setup."""
import hashlib
import sys
from pathlib import Path

from huggingface_hub import snapshot_download

# https://huggingface.co/ACE-Music/Ace-Step1.5/tree/19671f406d603126926c1b7e2adc169acbcade22
revision = "19671f406d603126926c1b7e2adc169acbcade22"
folder = Path(sys.argv[1])
# Every LFS object in the four default folders. The upstream readiness check
# requires the language model even though we disable language model generation.
hashes = {
    "acestep-v15-turbo/model.safetensors": "3f6e0797fad420a39bd33979eb6e840e30989e34a3794e843d23b60ec6e422d7",
    "acestep-v15-turbo/silence_latent.pt": "a778e9dd942f5e8b2c09c55370782d318834432b03dabbcdf70e6ed49ad6358b",
    "vae/diffusion_pytorch_model.safetensors": "da17edb604c40deaf09e9b24974e590d1ca83a374070e5d0884cfa4bed9a99b0",
    "Qwen3-Embedding-0.6B/model.safetensors": "0437e45c94563b09e13cb7a64478fc406947a93cb34a7e05870fc8dcd48e23fd",
    "Qwen3-Embedding-0.6B/tokenizer.json": "def76fb086971c7867b829c23a26261e38d9d74e02139253b38aeb9df8b4b50a",
    "acestep-5Hz-lm-1.7B/model.safetensors": "f161689da73e5ecefa28ff780d51c2d92a00f056d021d7933c779ed5c6cd7db8",
    "acestep-5Hz-lm-1.7B/tokenizer.json": "35af56c3f5cb3ea2cc578aa28a8937770981d504f183ac5c8c38baf4bbd4af4d",
    "acestep-5Hz-lm-1.7B/tokenizer_config.json": "6cd70cdd89425971794f5235562edcc608b0629a6c4686ae51a8b8c8b8ba5e95",
}

components = list(dict.fromkeys(name.split("/")[0] for name in hashes))
for index, component in enumerate(components, start=1):
    print(f"STUDIO:Downloading music files · {index} of {len(components)}", flush=True)
    snapshot_download(
        repo_id="ACE-Music/Ace-Step1.5",
        revision=revision,
        local_dir=folder,
        allow_patterns=[f"{component}/*", "README.md"],
        # ACE-Step synchronizes its pinned Turbo source into the model folder.
        ignore_patterns=["*.py"],
        max_workers=1,
        token=False,
    )
    print(f"STUDIO:Checking music files · {index} of {len(components)}", flush=True)
    for name, expected in hashes.items():
        if not name.startswith(component + "/"):
            continue
        path = folder / name
        with path.open("rb") as stream:
            actual = hashlib.file_digest(stream, "sha256").hexdigest()
        if actual != expected:
            path.unlink()
            raise RuntimeError("Music file verification failed. Retry the installation.")
