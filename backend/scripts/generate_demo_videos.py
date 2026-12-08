"""Generate the synthetic CCTV-style demo clips used by the camera tiles when a camera has no real stream.

    python backend/scripts/generate_demo_videos.py

Writes frontend/public/demo-cameras/<scene>.mp4 (640x360, 12 s, seamless loop, no audio).
Needs: numpy, opencv-python, ffmpeg on PATH. The clips are SIMULATED, every frame says so, and the UI labels them
"DEMO", so they can never be mistaken for real footage.
"""
import math
import shutil
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np

W, H, FPS, SECS = 640, 360, 15, 12
N = FPS * SECS
OUT = Path(__file__).resolve().parents[2] / "frontend" / "public" / "demo-cameras"
rng = np.random.default_rng(7)


# ---------- drawing helpers ----------
def vgrad(top, bottom, y0=0, y1=H):
    t = np.linspace(0, 1, y1 - y0)[:, None, None]
    return (np.array(top) * (1 - t) + np.array(bottom) * t).astype(np.uint8).repeat(W, axis=1)


def canvas(top, bottom):
    img = np.zeros((H, W, 3), np.uint8)
    img[:] = vgrad(top, bottom)
    return img


def rect(img, x, y, w, h, c):
    cv2.rectangle(img, (int(x), int(y)), (int(x + w), int(y + h)), c, -1)


def person(img, x, foot_y, scale, phase, shirt, pants=(60, 50, 45), helmet=None, vest=None, skin=(150, 175, 215)):
    """Simple walking figure (BGR colours). `phase` drives the leg/arm swing."""
    s = scale
    sw = math.sin(phase)
    hip_y = foot_y - 38 * s
    sh_y = hip_y - 34 * s
    for side in (-1, 1):  # legs
        off = sw * side * 12 * s
        cv2.line(img, (int(x), int(hip_y)), (int(x + off), int(foot_y)), pants, max(2, int(7 * s)))
    cv2.line(img, (int(x), int(hip_y)), (int(x), int(sh_y)), shirt, max(3, int(14 * s)))  # torso
    if vest:
        cv2.line(img, (int(x), int(hip_y - 4 * s)), (int(x), int(sh_y + 4 * s)), vest, max(2, int(11 * s)))
    for side in (-1, 1):  # arms
        off = -sw * side * 10 * s
        cv2.line(img, (int(x), int(sh_y + 4 * s)), (int(x + off), int(sh_y + 26 * s)), shirt, max(2, int(5 * s)))
    cv2.circle(img, (int(x), int(sh_y - 9 * s)), max(3, int(8 * s)), skin, -1)  # head
    if helmet:
        cv2.ellipse(img, (int(x), int(sh_y - 11 * s)), (max(3, int(9 * s)), max(2, int(7 * s))), 0, 180, 360, helmet, -1)
    # soft ground shadow
    sh = img.copy()
    cv2.ellipse(sh, (int(x), int(foot_y + 1)), (int(12 * s), max(1, int(3 * s))), 0, 0, 360, (20, 20, 20), -1)
    cv2.addWeighted(sh, 0.35, img, 0.65, 0, img)


def car(img, x, y, color, scale=1.0):
    w, h = 90 * scale, 26 * scale
    rect(img, x, y - h, w, h, color)
    rect(img, x + w * 0.22, y - h * 1.55, w * 0.5, h * 0.6, tuple(int(c * 0.8) for c in color))
    rect(img, x + w * 0.27, y - h * 1.45, w * 0.18, h * 0.42, (200, 215, 225))
    rect(img, x + w * 0.5, y - h * 1.45, w * 0.18, h * 0.42, (200, 215, 225))
    for wx in (0.22, 0.78):
        cv2.circle(img, (int(x + w * wx), int(y)), int(8 * scale), (25, 25, 25), -1)


def loop_x(i, start, cycles, margin=60, direction=1):
    """x position that wraps exactly `cycles` times per clip, so the loop is seamless."""
    span = W + 2 * margin
    p = ((start / span) + direction * cycles * i / N) % 1.0
    return p * span - margin


# ---------- scenes: static background + per-frame dynamic layer ----------
def bg_gate():
    img = canvas((235, 200, 150), (190, 215, 170))
    rect(img, 0, 215, W, 145, (95, 120, 85))
    rect(img, 0, 260, W, 100, (85, 85, 90))  # road
    for k in range(0, W, 40):
        rect(img, k, 308, 22, 4, (210, 210, 210))
    for k in range(40, 600, 22):  # fence
        rect(img, k, 150, 5, 100, (55, 55, 60))
    rect(img, 30, 144, 580, 7, (55, 55, 60))
    rect(img, 30, 238, 580, 6, (55, 55, 60))
    for px in (28, 292, 590):
        rect(img, px, 110, 26, 140, (120, 120, 125))
    for tx, r in ((70, 55), (560, 65)):
        cv2.circle(img, (tx, 120), r, (60, 105, 60), -1)
        rect(img, tx - 5, 160, 10, 60, (40, 60, 90))
    return img


def dyn_gate(img, i):
    car(img, loop_x(i, 0, 1, 110), 292, (60, 60, 170))
    for k, (st, sp, col) in enumerate([(100, 2, (170, 90, 50)), (380, -2, (60, 130, 80)), (500, 1, (150, 70, 140))]):
        person(img, loop_x(i, st, abs(sp), direction=1 if sp > 0 else -1), 262 + k * 7, 1.0 + k * 0.1, i / FPS * 5 + k, col)


def bg_shelves():
    img = canvas((215, 220, 225), (120, 150, 185))
    rect(img, 0, 280, W, 80, (105, 125, 150))
    for r in range(4):
        x0 = 18 + r * 156
        rect(img, x0, 40, 132, 250, (50, 70, 110))
        for lvl in range(5):
            y = 52 + lvl * 48
            rect(img, x0 + 4, y + 40, 124, 4, (40, 55, 85))
            bx = x0 + 6
            while bx < x0 + 120:
                bw = int(rng.integers(14, 26))
                bh = int(rng.integers(18, 36))
                rect(img, bx, y + 40 - bh, bw, bh, tuple(int(v) for v in rng.integers(90, 235, 3)))
                bx += bw + 3
    return img


def dyn_shelves(img, i):
    for k, (st, sp, col) in enumerate([(60, 1, (200, 120, 60)), (420, -1, (70, 90, 200)), (250, 2, (90, 170, 120))]):
        person(img, loop_x(i, st, abs(sp), direction=1 if sp > 0 else -1), 318 + (k % 2) * 14, 1.25, i / FPS * 4.5 + k * 2, col)


def bg_room():
    img = canvas((235, 238, 240), (225, 230, 235))
    rect(img, 0, 0, W, 40, (245, 245, 248))
    for k in range(60, W, 190):
        rect(img, k, 8, 90, 14, (255, 255, 255))
    rect(img, 0, 240, W, 120, (110, 100, 90))
    for k in range(3):
        x0 = 40 + k * 200
        rect(img, x0, 205, 150, 12, (170, 175, 185))
        rect(img, x0 + 8, 217, 6, 55, (90, 90, 100))
        rect(img, x0 + 136, 217, 6, 55, (90, 90, 100))
        rect(img, x0 + 45, 168, 60, 38, (40, 40, 45))
        rect(img, x0 + 49, 172, 52, 30, (190, 150, 90))
    rect(img, 560, 60, 70, 150, (200, 215, 235))  # window
    return img


def dyn_room(img, i):
    for k, (st, sp, col) in enumerate([(80, 1, (180, 100, 70)), (460, -1, (80, 120, 190))]):
        person(img, loop_x(i, st, sp and abs(sp), direction=1 if sp > 0 else -1), 300 + k * 18, 1.5, i / FPS * 4 + k * 2, col)
    # seated worker
    person(img, 130, 275, 1.1, 0, (90, 150, 90))
    # monitor flicker
    for k in range(3):
        if (i // 7 + k) % 3 == 0:
            rect(img, 40 + k * 200 + 49, 172, 52, 30, (205, 170, 110))


def bg_corridor():
    img = canvas((205, 210, 215), (205, 210, 215))
    cv2.fillPoly(img, [np.array([[0, 0], [220, 110], [420, 110], [640, 0]])], (232, 234, 238))
    cv2.fillPoly(img, [np.array([[0, 360], [220, 250], [420, 250], [640, 360]])], (110, 100, 95))
    cv2.fillPoly(img, [np.array([[0, 0], [220, 110], [220, 250], [0, 360]])], (150, 140, 135))
    cv2.fillPoly(img, [np.array([[640, 0], [420, 110], [420, 250], [640, 360]])], (130, 122, 118))
    rect(img, 220, 110, 200, 140, (250, 248, 245))
    rect(img, 280, 140, 80, 110, (130, 215, 245))
    for k in range(1, 5):  # ceiling lights
        t = k / 5
        y = 6 + t * 90
        w = 120 - t * 70
        rect(img, 320 - w / 2, y, w, 6, (255, 255, 255))
    return img


def dyn_corridor(img, i):
    for k, (off, col, sh) in enumerate([(0.0, (190, 110, 70), 0), (0.5, (80, 130, 190), 1)]):
        t = (i / N + off) % 1.0  # 0 = far end, 1 = camera
        s = 0.35 + t * 1.45
        y = 250 + t * 100
        x = 320 + (-40 if sh else 40) * t
        if t > 0.04:
            person(img, x, y, s, i / FPS * (5 + t * 2) + k, col)


def bg_yard():
    img = canvas((240, 215, 175), (200, 220, 175))
    rect(img, 0, 210, W, 150, (110, 112, 120))
    rect(img, 30, 80, 190, 130, (225, 228, 232))
    rect(img, 30, 80, 190, 16, (150, 160, 175))
    for r in range(3):
        for c in range(5):
            rect(img, 44 + c * 36, 108 + r * 32, 22, 20, (150, 190, 215))
    rect(img, 300, 140, 140, 70, (205, 210, 218))
    for tx in (500, 580):
        cv2.circle(img, (tx, 150), 42, (60, 110, 60), -1)
        rect(img, tx - 5, 150, 10, 60, (35, 55, 85))
    rect(img, 0, 300, W, 4, (210, 210, 210))
    return img


def dyn_yard(img, i):
    car(img, loop_x(i, 300, 1, 110, direction=-1), 330, (190, 150, 60), 1.15)
    for k, (st, sp, col) in enumerate([(80, 1, (60, 90, 190)), (400, -2, (180, 110, 70)), (250, 1, (80, 160, 110))]):
        person(img, loop_x(i, st, abs(sp), direction=1 if sp > 0 else -1), 255 + k * 10, 1.0 + k * 0.1, i / FPS * 5 + k, col)


def bg_factory():
    img = canvas((200, 205, 210), (175, 180, 185))
    rect(img, 0, 250, W, 110, (95, 100, 108))
    rect(img, 0, 50, W, 8, (80, 90, 100))
    for k in range(3):
        x0 = 30 + k * 205
        rect(img, x0, 150, 160, 110, (150, 120, 90))
        rect(img, x0 + 20, 120, 50, 36, (45, 130, 235))
        rect(img, x0, 238, 160, 6, (35, 150, 245))
        cv2.circle(img, (x0 + 120, 185), 14, (60, 60, 70), -1)
    rect(img, 0, 262, W, 20, (70, 72, 78))  # conveyor
    return img


def dyn_factory(img, i):
    for k in range(9):  # boxes on conveyor
        bx = ((k * 80 + i * (W + 80) / N) % (W + 80)) - 40
        rect(img, bx, 244, 30, 22, (80, 150, 200))
    for k, (st, sp) in enumerate([(120, 1), (430, -1)]):
        person(img, loop_x(i, st, abs(sp), direction=sp), 318 + k * 14, 1.5, i / FPS * 4 + k * 2, (200, 170, 110),
               helmet=(40, 190, 250), vest=(40, 120, 255))


SCENES = {
    "gate": (bg_gate, dyn_gate), "shelves": (bg_shelves, dyn_shelves), "room": (bg_room, dyn_room),
    "corridor": (bg_corridor, dyn_corridor), "yard": (bg_yard, dyn_yard), "factory": (bg_factory, dyn_factory),
}

_yy, _xx = np.mgrid[0:H, 0:W]
VIGNETTE = (1 - 0.45 * (((_xx - W / 2) / (W / 2)) ** 2 + ((_yy - H / 2) / (H / 2)) ** 2) / 2)[..., None].astype(np.float32)
SCAN = np.ones((H, W, 1), np.float32)
SCAN[::3] = 0.93


def cctv(frame, i):
    f = frame.astype(np.float32)
    g = f.mean(axis=2, keepdims=True)
    f = f * 0.55 + g * 0.45  # desaturate
    f = f * VIGNETTE * SCAN
    f += np.random.default_rng(i).normal(0, 5, f.shape).astype(np.float32)  # sensor noise
    f = np.clip(f, 0, 255).astype(np.uint8)
    f = cv2.GaussianBlur(f, (3, 3), 0)
    cv2.putText(f, "DEMO FOOTAGE - SIMULATED", (W - 232, H - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (255, 255, 255), 1, cv2.LINE_AA)
    return f


def render(scene):
    bg_fn, dyn_fn = SCENES[scene]
    bg = bg_fn()
    out = OUT / f"{scene}.mp4"
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
           "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "29", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(out)]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(N):
        frame = bg.copy()
        dyn_fn(frame, i)
        p.stdin.write(cctv(frame, i).tobytes())
    p.stdin.close()
    if p.wait() != 0:
        sys.exit(f"ffmpeg failed for {scene}")
    print(f"{out.name}: {out.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg not found on PATH")
    OUT.mkdir(parents=True, exist_ok=True)
    for name in SCENES:
        render(name)
