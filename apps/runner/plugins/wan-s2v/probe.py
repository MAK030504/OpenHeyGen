"""Check the upstream entry point and dependencies without loading any weights."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))
try:
    import generate
    import torch
    if "s2v-14B" not in generate.WAN_CONFIGS:
        raise ImportError("Missing S2V")
except Exception:
    print("Install the pinned Wan2.2 checkout and its Python dependencies.")
else:
    if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported():
        print("Wan needs an NVIDIA GPU with CUDA and bfloat16 support.")
    elif torch.cuda.get_device_properties(0).total_memory < 78 * 1024**3:
        print("Use an NVIDIA GPU with 80 GB or more of video memory.")
    else:
        print("ready")
