"""A single paired LiveTalking peer. The job owns the model and peer lifetime."""
import asyncio
from contextlib import chdir
import json
import os
from pathlib import Path
import struct
import threading
import time

from aiortc import RTCSessionDescription
import cv2
from PIL import Image, ImageOps, UnidentifiedImageError

from config import parse_args
from avatars.musetalk_avatar import MuseReal, load_model
from server.rtc_manager import RTCManager
from server.session_manager import session_manager
from lipsync_faces import FaceParsing
from musetalk.utils.blending import get_image_prepare_material


def validate_reply(wav):
    # The room sends canonical mono PCM16, padded to complete 20 ms packets.
    length = len(wav) - 44
    if length < 1280 or length % 640 or len(wav) > 8_000_000:
        raise ValueError("Invalid reply length")
    header = struct.unpack_from("<4sI8sIHHIIHH4sI", wav)
    if header != (b"RIFF", length + 36, b"WAVEfmt ", 16, 1, 1, 16000, 32000, 2, 16, b"data", length):
        raise ValueError("Expected 16 kHz mono WAV")


def portrait():
    # Only accept a picture. Never deserialize a supplied avatar package.
    try:
        with Image.open("portrait", formats=("JPEG", "PNG", "WEBP")) as image:
            if image.width * image.height > 56_000_000 or min(image.size) < 96:
                raise ValueError("BAD_PORTRAIT")
            image = ImageOps.exif_transpose(image).convert("RGB")
            image.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
            image.crop((0, 0, image.width & ~1, image.height & ~1)).save("photo.png")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as error:
        raise ValueError("BAD_PORTRAIT") from error
    parser = FaceParsing()
    box = parser.detect(["photo.png"])[0]
    frame = cv2.imread("photo.png")
    mask, crop = get_image_prepare_material(frame, box, fp=parser.mask(0))
    # LiveTalking uses array slices, so intersect the padded PIL crop with the frame.
    x, y, right, bottom = crop
    bounds = (max(0, x), max(0, y), min(frame.shape[1], right), min(frame.shape[0], bottom))
    mask = mask[bounds[1]-y:bounds[3]-y, bounds[0]-x:bounds[2]-x]
    x, y, right, bottom = box
    face = cv2.resize(frame[y:bottom, x:right], (256, 256), interpolation=cv2.INTER_LANCZOS4)
    print("STAGE Loading the speech and animation models…", flush=True)
    with chdir(os.environ["LIVE_MODEL_HOME"]):
        model = load_model()
    print("STAGE Preparing the portrait…", flush=True)
    latent = model[0].get_latents_for_unet(face)
    avatar = ([frame], [cv2.cvtColor(mask, cv2.COLOR_GRAY2BGR)], [box], [bounds], [latent])
    return model, avatar


async def main():
    opt = parse_args()
    opt.sessionid = "private"
    model, photo = portrait()
    presenter = MuseReal(opt, model, photo)
    session_manager.add_session(opt.sessionid, presenter)
    manager = RTCManager(opt)
    ended = asyncio.Event()
    last_seen = time.monotonic()
    # Fail closed if the upstream render or inference thread terminates unexpectedly.
    threading.excepthook = lambda _: print("RENDER_FAILED", flush=True)
    offer = RTCSessionDescription(sdp=Path("offer.sdp").read_bytes().decode("utf-8"), type="offer")
    peer = await manager._create_pc_and_answer(presenter, opt.sessionid, offer)

    @peer.on("connectionstatechange")
    def state():
        if peer.connectionState in ("failed", "closed"):
            ended.set()

    @peer.on("datachannel")
    def audio(channel):
        if channel.label != "replies":
            channel.close()
            return
        channel.on("close", ended.set)
        wav = bytearray()

        @channel.on("message")
        def receive(data):
            nonlocal last_seen
            last_seen = time.monotonic()
            # LiveTalking already sends its start/end notifications and pong on this channel.
            if data == "stop":
                wav.clear()
                presenter.flush_talk()
            elif isinstance(data, bytes):
                if len(wav) + len(data) > 8_000_000:
                    ended.set()
                    return
                wav.extend(data)
            elif data.startswith("play:") and len(data) < 20 and data[5:].isdigit():
                try:
                    validate_reply(wav)
                    presenter.put_audio_file(bytes(wav), {"turn": data[5:]})
                except (ValueError, RuntimeError):
                    channel.send(json.dumps({"status": "error", "turn": data[5:]}))
                finally:
                    wav.clear()

    print("ANSWER " + json.dumps(peer.localDescription.sdp), flush=True)
    try:
        while not ended.is_set() and time.monotonic() - last_seen < 90:
            await asyncio.sleep(1)
    finally:
        session_manager.remove_session(opt.sessionid)
        await manager.shutdown()


if __name__ == "__main__":
    asyncio.run(main())
