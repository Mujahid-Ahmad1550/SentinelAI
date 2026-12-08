"""Video analysis engine.

Real detection only. Nothing here invents results:
  * People  -> YOLO (ultralytics) if installed, otherwise OpenCV's built-in HOG person detector (lower accuracy).
  * Zone    -> a detected person whose feet are inside the restricted polygon.
  * PPE     -> only with custom weights (PPE_MODEL_PATH); classes like "no-helmet" / "no-vest" become violations.
  * Fire    -> only with custom weights (FIRE_MODEL_PATH) or the optional low-reliability colour heuristic.
Anything that cannot be run is reported back as a warning, so the UI can say so.
"""
from __future__ import annotations

import logging
import re
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import cv2
import numpy as np

log = logging.getLogger("sentinelai.ml")

CAT_PERSON = "Person Detected"
CAT_ZONE = "Potential Zone Violation"
CAT_PPE = "Potential PPE Violation"
CAT_FIRE = "Fire / Smoke Indicator"

# detection category -> incident type
INCIDENT_TYPE = {CAT_PERSON: "Others", CAT_ZONE: "Restricted Entry", CAT_PPE: "PPE Violation", CAT_FIRE: "Fire / Smoke"}
INCIDENT_SEVERITY = {CAT_PERSON: "Low", CAT_ZONE: "High", CAT_PPE: "Medium", CAT_FIRE: "Critical"}
NO_AUTOMATION = {"access": "Unauthorized Access", "unsafe": "Potential Unsafe Activity"}
MAX_SAMPLED_FRAMES = 20000
INFER_WIDTH = 960


class AnalyzerUnavailable(RuntimeError):
    """The server cannot run analysis (ML disabled or no engine could be loaded)."""


class Cancelled(Exception):
    pass


@dataclass
class Box:
    x1: float  # all normalised 0..1
    y1: float
    x2: float
    y2: float
    conf: int  # 0..100
    name: str = "person"

    @property
    def foot(self) -> tuple[float, float]:
        return ((self.x1 + self.x2) / 2, self.y2)


@dataclass
class Candidate:
    cat: str
    label: str
    conf: int
    t: float
    boxes: list[Box]
    frame: np.ndarray = field(repr=False, default=None)  # annotated frame (kept until written to disk)


# ───────────────────────── geometry ─────────────────────────
def point_in_polygon(x: float, y: float, poly: list[list[float]]) -> bool:
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi:
            inside = not inside
        j = i
    return inside


def in_any_polygon(x: float, y: float, polygons: list[list[list[float]]]) -> bool:
    return any(point_in_polygon(x, y, p) for p in polygons)


# ───────────────────────── detectors ─────────────────────────
class HogPersonDetector:
    name = "OpenCV HOG person detector (basic accuracy)"

    def __init__(self):
        self.hog = cv2.HOGDescriptor()
        self.hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())

    def infer(self, frame: np.ndarray, min_conf: float) -> list[Box]:
        h, w = frame.shape[:2]
        rects, weights = self.hog.detectMultiScale(frame, winStride=(8, 8), padding=(8, 8), scale=1.05)
        out = []
        for (x, y, bw, bh), wt in zip(rects, np.array(weights).reshape(-1)):
            conf = int(max(0, min(95, 40 + 25 * float(wt))))
            if conf >= int(min_conf * 100):
                out.append(Box(x / w, y / h, (x + bw) / w, (y + bh) / h, conf, "person"))
        return out


class YoloModel:
    def __init__(self, path: str, device: str):
        from ultralytics import YOLO  # heavy import, only when needed
        self.model = YOLO(path)
        self.device = device
        self.path = path
        self.names = self.model.names

    def infer(self, frame: np.ndarray, min_conf: float) -> list[Box]:
        kw = {"conf": min_conf, "verbose": False}
        if self.device and self.device != "auto":
            kw["device"] = self.device
        res = self.model(frame, **kw)[0]
        h, w = frame.shape[:2]
        out = []
        if res.boxes is None:
            return out
        for xyxy, c, k in zip(res.boxes.xyxy.tolist(), res.boxes.conf.tolist(), res.boxes.cls.tolist()):
            out.append(Box(xyxy[0] / w, xyxy[1] / h, xyxy[2] / w, xyxy[3] / h, int(c * 100), str(self.names[int(k)]).lower()))
        return out


class Engines:
    def __init__(self):
        self.person = None
        self.person_name = ""
        self.person_is_yolo = False
        self.ppe: YoloModel | None = None
        self.fire: YoloModel | None = None
        self.warnings: list[str] = []


_lock = threading.Lock()
_cache: dict[tuple, Engines] = {}


def _resolve(path: str) -> str | None:
    if not path:
        return None
    return path if Path(path).exists() else None


def get_engines(settings) -> Engines:
    """Loads models once per configuration. Raises AnalyzerUnavailable if analysis is switched off."""
    if not settings.ml_enabled:
        raise AnalyzerUnavailable("AI analysis is switched off on this server (ML_ENABLED=false).")
    key = (settings.yolo_person_model, settings.ppe_model_path, settings.fire_model_path, settings.ml_device)
    with _lock:
        if key in _cache:
            return _cache[key]
        eng = Engines()
        try:
            eng.person = YoloModel(settings.yolo_person_model, settings.ml_device)
            eng.person_name = f"YOLO ({settings.yolo_person_model})"
            eng.person_is_yolo = True
        except ImportError:
            eng.warnings.append("ultralytics (YOLO) is not installed, so the basic OpenCV HOG person detector was used. "
                                "Install requirements-ml.txt for much better accuracy.")
        except Exception as exc:  # noqa: BLE001  (bad weights file, no internet for auto-download, ...)
            log.warning("YOLO person model failed to load: %s", exc)
            eng.warnings.append(f"YOLO could not be loaded ({exc}); the basic OpenCV HOG person detector was used.")
        if eng.person is None:
            eng.person = HogPersonDetector()
            eng.person_name = eng.person.name
        for attr, path_s, label in (("ppe", settings.ppe_model_path, "PPE"), ("fire", settings.fire_model_path, "fire/smoke")):
            if not path_s:
                continue
            p = _resolve(path_s)
            if not p:
                eng.warnings.append(f"{label} model file not found at '{path_s}'; {label} detection was not run.")
                continue
            try:
                setattr(eng, attr, YoloModel(p, settings.ml_device))
            except Exception as exc:  # noqa: BLE001
                eng.warnings.append(f"{label} model could not be loaded ({exc}); {label} detection was not run.")
        _cache[key] = eng
        return eng


def reset_engine_cache() -> None:
    with _lock:
        _cache.clear()


def engine_status(settings) -> dict:
    """Cheap description for the System Information tab (does not load any model)."""
    try:
        import importlib.util
        has_yolo = importlib.util.find_spec("ultralytics") is not None
    except Exception:  # noqa: BLE001
        has_yolo = False
    return {
        "mlEnabled": settings.ml_enabled,
        "personEngine": ("YOLO" if has_yolo else "OpenCV HOG (basic)") if settings.ml_enabled else "off",
        "ppeModel": bool(_resolve(settings.ppe_model_path)),
        "fireModel": bool(_resolve(settings.fire_model_path)),
        "fireHeuristic": settings.fire_heuristic_enabled,
    }


# ───────────────────────── helpers ─────────────────────────
_NO_PPE = re.compile(r"^(no|without|missing)[-_ ]*(hard[-_ ]*hat|hardhat|helmet|vest|safety|ppe|mask)")


def _ppe_kind(name: str) -> str | None:
    n = name.lower()
    if not _NO_PPE.match(n):
        return None
    return "vest" if "vest" in n else "helmet" if re.search(r"hard[-_ ]*hat|hardhat|helmet", n) else "ppe"


def fire_color_ratio(frame: np.ndarray) -> float:
    """Share of pixels that look like flame (bright orange/red). Low reliability — only used when explicitly enabled."""
    hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
    mask = cv2.inRange(hsv, (0, 120, 200), (25, 255, 255))
    return float(mask.sum() / 255) / mask.size


def _draw(frame: np.ndarray, boxes: list[Box], polygons: list, color=(0, 200, 0), flag=(0, 0, 255)) -> np.ndarray:
    img = frame.copy()
    h, w = img.shape[:2]
    for poly in polygons or []:
        pts = np.array([[int(x * w), int(y * h)] for x, y in poly], np.int32)
        cv2.polylines(img, [pts], True, (0, 140, 255), 2)
    for b in boxes:
        c = flag if b.name.startswith(("no", "without", "missing", "fire", "smoke")) else color
        cv2.rectangle(img, (int(b.x1 * w), int(b.y1 * h)), (int(b.x2 * w), int(b.y2 * h)), c, 2)
        cv2.putText(img, f"{b.name} {b.conf}%", (int(b.x1 * w), max(14, int(b.y1 * h) - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.5, c, 1, cv2.LINE_AA)
    return img


def _spread(items: list[Candidate], limit: int) -> list[Candidate]:
    """Keep at most `limit` items spread evenly over time."""
    if len(items) <= limit:
        return items
    step = len(items) / limit
    return [items[int(i * step)] for i in range(limit)]


def probe_video(path: str) -> dict:
    cap = cv2.VideoCapture(path)
    try:
        if not cap.isOpened():
            raise ValueError("The file could not be opened as a video.")
        fps = cap.get(cv2.CAP_PROP_FPS) or 0
        frames = cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0
        w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
        h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
        ok, frame = cap.read()
        if not ok or frame is None:
            raise ValueError("The video has no readable frames.")
        if not (w and h):
            h, w = frame.shape[:2]
        duration = (frames / fps) if fps and frames > 0 else 0.0
        return {"fps": float(fps), "width": w, "height": h, "duration": float(duration)}
    finally:
        cap.release()


# ───────────────────────── main entry ─────────────────────────
def analyze_video(
    path: str, *, categories: list[str], polygons: list, min_conf: float, sample_fps: float, max_results: int,
    out_dir: Path, settings, progress: Callable[[int], None] | None = None, cancelled: Callable[[], bool] | None = None,
    engines: Engines | None = None,
) -> tuple[list[dict], list[str], dict]:
    """Returns (detections, warnings, summary). Writes annotated evidence JPEGs into out_dir."""
    eng = engines or get_engines(settings)
    warnings = list(eng.warnings)
    want = set(categories)
    do_person = "person" in want
    do_zone = bool({"zone"} & want)
    do_ppe = bool({"helmet", "vest"} & want)
    do_fire = "fire" in want

    for cid, nice in NO_AUTOMATION.items():
        if cid in want:
            warnings.append(f"“{nice}” has no automatic detector, so it was not analysed. Report these manually as incidents.")
    if do_zone and not polygons:
        warnings.append("Zone check was not run: no restricted area is defined. Pick a camera with a restricted area or draw one.")
        do_zone = False
    if do_ppe and not eng.ppe:
        warnings.append("Helmet / vest detection was not run: no PPE model is configured (set PPE_MODEL_PATH).")
        do_ppe = False
    if do_fire and not eng.fire and not settings.fire_heuristic_enabled:
        warnings.append("Fire / smoke detection was not run: no fire model is configured (set FIRE_MODEL_PATH).")
        do_fire = False
    elif do_fire and not eng.fire:
        warnings.append("Fire / smoke used a simple colour heuristic. It is unreliable; treat every hit as a prompt to look.")
    need_people = do_person or do_zone
    if not (need_people or do_ppe or do_fire):
        return [], warnings, {"engine": eng.person_name, "framesAnalysed": 0, "note": "Nothing could be analysed with the selected categories."}

    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        raise ValueError("The video could not be opened.")
    try:
        fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        step = max(1, int(round(fps / max(sample_fps, 0.1))))
        cands: list[Candidate] = []
        last_emit = {CAT_PERSON: -1e9, CAT_ZONE: -1e9, CAT_PPE: -1e9, CAT_FIRE: -1e9}
        cooldown = {CAT_PERSON: 4.0, CAT_ZONE: 2.0, CAT_PPE: 3.0, CAT_FIRE: 3.0}
        idx = sampled = 0
        person_frames = zone_frames = max_people = 0
        last_pct = -1
        while sampled < MAX_SAMPLED_FRAMES:
            if idx % step:
                if not cap.grab():
                    break
                idx += 1
                continue
            ok, frame = cap.read()
            if not ok or frame is None:
                break
            t = idx / fps
            idx += 1
            sampled += 1
            if cancelled and sampled % 5 == 0 and cancelled():
                raise Cancelled()
            if total and progress:
                pct = min(99, int(idx / total * 100))
                if pct != last_pct:
                    last_pct = pct
                    progress(pct)
            h, w = frame.shape[:2]
            if w > INFER_WIDTH:
                frame = cv2.resize(frame, (INFER_WIDTH, int(h * INFER_WIDTH / w)))

            people: list[Box] = []
            if need_people:
                people = eng.person.infer(frame, min_conf)
                if eng.person_is_yolo:
                    people = [b for b in people if b.name == "person"]
            if people:
                person_frames += 1
                max_people = max(max_people, len(people))
            if do_person and people and t - last_emit[CAT_PERSON] >= cooldown[CAT_PERSON]:
                last_emit[CAT_PERSON] = t
                cands.append(Candidate(CAT_PERSON, "person", max(b.conf for b in people), t, people, _draw(frame, people, polygons if do_zone else [])))
            if do_zone and people:
                inside = [b for b in people if in_any_polygon(*b.foot, polygons)]
                if inside:
                    zone_frames += 1
                    if t - last_emit[CAT_ZONE] >= cooldown[CAT_ZONE]:
                        last_emit[CAT_ZONE] = t
                        cands.append(Candidate(CAT_ZONE, "zone", max(b.conf for b in inside), t, inside, _draw(frame, inside, polygons, flag=(0, 0, 255), color=(0, 0, 255))))
            if do_ppe:
                bad = [b for b in eng.ppe.infer(frame, min_conf) if (k := _ppe_kind(b.name)) and (k == "ppe" or ("helmet" in want if k == "helmet" else "vest" in want))]
                if bad and t - last_emit[CAT_PPE] >= cooldown[CAT_PPE]:
                    last_emit[CAT_PPE] = t
                    cands.append(Candidate(CAT_PPE, "ppe", max(b.conf for b in bad), t, bad, _draw(frame, bad, [])))
            if do_fire:
                hit: list[Box] = []
                if eng.fire:
                    hit = [b for b in eng.fire.infer(frame, min_conf) if re.search(r"fire|smoke|flame", b.name)]
                elif fire_color_ratio(frame) > 0.04:
                    hit = [Box(0, 0, 1, 1, 50, "fire (colour heuristic)")]
                if hit and t - last_emit[CAT_FIRE] >= cooldown[CAT_FIRE]:
                    last_emit[CAT_FIRE] = t
                    cands.append(Candidate(CAT_FIRE, "fire", max(b.conf for b in hit), t, hit, _draw(frame, hit, [])))
    finally:
        cap.release()

    total_found = len(cands)
    # keep results manageable but make sure every category is represented
    kept: list[Candidate] = []
    cats = sorted({c.cat for c in cands})
    for cat in cats:
        kept += _spread([c for c in cands if c.cat == cat], max(1, max_results // len(cats)))
    kept.sort(key=lambda c: c.t)

    out_dir.mkdir(parents=True, exist_ok=True)
    detections = []
    for n, c in enumerate(kept, 1):
        rel = f"{n:03d}.jpg"
        cv2.imwrite(str(out_dir / rel), c.frame, [cv2.IMWRITE_JPEG_QUALITY, 82])
        b = max(c.boxes, key=lambda x: x.conf)
        detections.append({"cat": c.cat, "label": c.label, "conf": c.conf, "t": round(c.t, 2), "file": rel,
                           "bbox": [round(b.x1, 4), round(b.y1, 4), round(b.x2, 4), round(b.y2, 4)],
                           "meta": {"objects": len(c.boxes), "names": sorted({x.name for x in c.boxes})}})
    summary = {
        "engine": eng.person_name, "framesAnalysed": sampled, "sampleFps": sample_fps, "peopleMaxInFrame": max_people,
        "framesWithPeople": person_frames, "framesWithZoneViolation": zone_frames, "detectionsFound": total_found,
        "detectionsKept": len(detections), "capped": total_found > len(detections),
    }
    if progress:
        progress(100)
    return detections, warnings, summary
