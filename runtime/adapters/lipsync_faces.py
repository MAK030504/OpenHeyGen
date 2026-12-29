"""Connect OpenCV YuNet to MuseTalk's crop and mask callbacks."""
import json
import os
from pathlib import Path

import cv2
from PIL import Image, ImageDraw
from musetalk.utils.blending import get_crop_box


class FaceParsing:
    def __init__(self):
        self.detector = cv2.FaceDetectorYN.create(os.environ["YUNET_MODEL"], "", (320, 320), 0.85)
        self.mouths = {}

    @staticmethod
    def progress(phase, index, count):
        if index % max(1, count // 100) == 0 or index == count - 1:
            print(f"STAGE {phase} · {index + 1} of {count}", flush=True)

    def detect(self, paths):
        boxes, missed = [], []
        turn = 0
        review = None
        for i, path in enumerate(paths):
            self.progress("Finding the speaker", i, len(paths))
            image = cv2.imread(path)
            h, w = image.shape[:2]
            scale = min(1, 480 / max(h, w))
            small = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
            self.detector.setInputSize((small.shape[1], small.shape[0]))
            _, faces = self.detector.detect(small)
            if faces is not None and len(faces) > 1:
                raise ValueError("MULTIPLE_FACES")
            box = None
            if faces is not None and len(faces):
                # YuNet returns a rectangle followed by both eyes, nose and mouth corners.
                x, y, width, height, ex, _, ex2, _, nose, _, mx, my, mx2, my2 = faces[0, :14] / scale
                left, top = max(0, round(x)), max(0, round(y))
                right, bottom = min(w, round(x + width)), min(h, round(y + height))
                cx, cy = (mx + mx2) / 2, (my + my2) / 2
                if min(right - left, bottom - top) >= 48 and left < cx < right and (top + bottom) / 2 < cy < bottom:
                    box = (left, top, right, bottom)
                    crop, _ = get_crop_box(box, 1.5)
                    self.mouths[i] = (cx - crop[0], cy - crop[1], width, height)
                    # Select a frame for manual review, without claiming a measured head angle.
                    offset = abs(nose - (ex + ex2) / 2) / width
                    if offset > turn:
                        turn, review = offset, i
            if box is None:
                missed.append(i)
            boxes.append(box)
        if not self.mouths:
            raise ValueError("NO_FACE")
        Path("review.json").write_text(json.dumps({"missed": missed, "review": review}))
        return boxes

    def mask(self, index):
        x, y, w, h = self.mouths[index]

        def lower_face(image, mode):
            mask = Image.new("L", image.size)
            ImageDraw.Draw(mask).ellipse((x - .35 * w, y - .2 * h, x + .35 * w, y + .22 * h), fill=255)
            return mask
        return lower_face
