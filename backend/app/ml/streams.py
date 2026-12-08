"""Helpers for opening camera streams (RTSP / HTTP / file)."""
import cv2


def probe_stream(url: str, timeout_ms: int = 5000) -> tuple[bool, str]:
    cap = cv2.VideoCapture()
    try:
        cap.set(cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, timeout_ms)
        cap.set(cv2.CAP_PROP_READ_TIMEOUT_MSEC, timeout_ms)
    except Exception:  # noqa: BLE001  (older OpenCV builds)
        pass
    try:
        if not cap.open(url):
            return False, "Could not open the stream. Check the URL, credentials and network."
        ok, frame = cap.read()
        if not ok or frame is None:
            return False, "Stream opened but no frame could be read."
        h, w = frame.shape[:2]
        return True, f"Connected. Received a {w}×{h} frame."
    except Exception as exc:  # noqa: BLE001
        return False, f"Connection failed: {exc}"
    finally:
        cap.release()


def grab_jpeg(url: str, timeout_ms: int = 5000, max_width: int = 960) -> bytes | None:
    """One JPEG frame from a camera stream, or None if the stream can't be read."""
    cap = cv2.VideoCapture()
    try:
        try:
            cap.set(cv2.CAP_PROP_OPEN_TIMEOUT_MSEC, timeout_ms)
            cap.set(cv2.CAP_PROP_READ_TIMEOUT_MSEC, timeout_ms)
        except Exception:  # noqa: BLE001
            pass
        if not cap.open(url):
            return None
        ok, frame = cap.read()
        if not ok or frame is None:
            return None
        h, w = frame.shape[:2]
        if w > max_width:
            frame = cv2.resize(frame, (max_width, int(h * max_width / w)))
        ok, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 75])
        return buf.tobytes() if ok else None
    except Exception:  # noqa: BLE001
        return None
    finally:
        cap.release()
