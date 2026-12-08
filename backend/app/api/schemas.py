from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator
from pydantic.alias_generators import to_camel

from app.core.permissions import ENVS, SEVERITIES, STATUSES, TYPES, ZONE_STATUSES, ZONE_TYPES


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class LoginIn(CamelModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class ForgotIn(CamelModel):
    email: EmailStr


class ResetIn(CamelModel):
    token: str
    new_password: str


class ChangePasswordIn(CamelModel):
    current_password: str
    new_password: str


class ProfileIn(CamelModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=30)


class UserCreate(CamelModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    role: str = "Viewer"
    active: bool = True
    password: str | None = None


class UserPatch(CamelModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    email: EmailStr | None = None
    role: str | None = None
    active: bool | None = None
    phone: str | None = None


class PermissionsIn(CamelModel):
    permissions: list[bool]


class CameraCreate(CamelModel):
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{2,20}$")
    env: str
    location: str = Field(min_length=3, max_length=120)
    scene: str = "room"
    zone: str = "Public Zone"
    ip: str = ""
    stream_url: str = ""
    resolution: str = "1920×1080"
    fps: int = 25

    @field_validator("env")
    @classmethod
    def _env(cls, v):
        if v not in ENVS:
            raise ValueError("env must be campus or industry")
        return v


class CameraPatch(CamelModel):
    location: str | None = Field(default=None, min_length=3, max_length=120)
    ip: str | None = None
    stream_url: str | None = None
    enabled: bool | None = None
    scene: str | None = None
    zone: str | None = None
    polygons: list[list[list[float]]] | None = None

    @field_validator("ip")
    @classmethod
    def _ip(cls, v):
        import re
        if v and not re.match(r"^(\d{1,3}\.){3}\d{1,3}$", v):
            raise ValueError("Enter a valid IPv4 address.")
        return v


class ZoneIn(CamelModel):
    id: str | None = None
    env: str
    name: str = Field(min_length=3, max_length=120)
    zone_type: str = "Public Zone"
    status: str | None = None
    cameras: list[str] = Field(min_length=1)
    notes: str = ""
    gx: float | None = None
    gy: float | None = None
    w: float | None = None
    d: float | None = None
    h: float | None = None

    @field_validator("env")
    @classmethod
    def _env(cls, v):
        if v not in ENVS:
            raise ValueError("env must be campus or industry")
        return v

    @field_validator("zone_type")
    @classmethod
    def _zt(cls, v):
        if v not in ZONE_TYPES:
            raise ValueError(f"zoneType must be one of {ZONE_TYPES}")
        return v

    @field_validator("status")
    @classmethod
    def _st(cls, v):
        if v is not None and v not in ZONE_STATUSES:
            raise ValueError(f"status must be one of {ZONE_STATUSES}")
        return v


class StatusIn(CamelModel):
    status: str
    notes: str | None = Field(default=None, max_length=4000)

    @field_validator("status")
    @classmethod
    def _s(cls, v):
        if v not in STATUSES:
            raise ValueError(f"status must be one of {STATUSES}")
        return v


class IncidentPatch(CamelModel):
    notes: str | None = Field(default=None, max_length=4000)
    severity: str | None = None

    @field_validator("severity")
    @classmethod
    def _sev(cls, v):
        if v is not None and v not in SEVERITIES:
            raise ValueError(f"severity must be one of {SEVERITIES}")
        return v


class IncidentCreate(CamelModel):
    type: str
    camera_id: str
    severity: str | None = None
    notes: str = ""
    title: str | None = None
    confidence: int = 0

    @field_validator("type")
    @classmethod
    def _t(cls, v):
        if v not in TYPES:
            raise ValueError(f"type must be one of {TYPES}")
        return v


# ───────────── video analysis ─────────────
REVIEWS = ["Requires Human Review", "Confirmed by reviewer", "Dismissed by reviewer"]


class AnalyzeIn(CamelModel):
    video_id: str
    environment: str
    categories: list[str] = Field(min_length=1)
    confidence: float | None = Field(default=None, ge=0.05, le=0.99)
    camera_id: str | None = None  # use this camera's restricted polygons for zone checks
    polygon: list[list[float]] | None = None  # or a one-off restricted area, normalised 0..1

    @field_validator("environment")
    @classmethod
    def _env(cls, v):
        if v not in ENVS:
            raise ValueError("environment must be campus or industry")
        return v

    @field_validator("polygon")
    @classmethod
    def _poly(cls, v):
        if v is not None and (len(v) < 3 or any(len(p) != 2 or not (0 <= p[0] <= 1 and 0 <= p[1] <= 1) for p in v)):
            raise ValueError("polygon needs 3+ points with x,y between 0 and 1")
        return v


class ReviewIn(CamelModel):
    review: str

    @field_validator("review")
    @classmethod
    def _r(cls, v):
        if v not in REVIEWS:
            raise ValueError(f"review must be one of {REVIEWS}")
        return v


# ───────────── reports ─────────────
REPORT_TYPES = ["daily", "weekly", "monthly", "campus", "industry"]


class ReportIn(CamelModel):
    type: str
    date_from: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    date_to: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")

    @field_validator("type")
    @classmethod
    def _t(cls, v):
        if v not in REPORT_TYPES:
            raise ValueError(f"type must be one of {REPORT_TYPES}")
        return v


# ───────────── notifications / settings / ingest ─────────────
class NotifPrefsIn(CamelModel):
    prefs: dict[str, bool]
    email: str = ""

    @field_validator("email")
    @classmethod
    def _e(cls, v):
        import re
        if v and not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", v):
            raise ValueError("Enter a valid email.")
        return v


class SettingIn(CamelModel):
    value: dict


class HeartbeatIn(CamelModel):
    camera_id: str
    online: bool = True


class IngestAlertIn(CamelModel):
    camera_id: str
    type: str
    confidence: int = Field(default=0, ge=0, le=100)
    severity: str | None = None
    notes: str = Field(default="", max_length=2000)

    @field_validator("type")
    @classmethod
    def _t(cls, v):
        if v not in TYPES:
            raise ValueError(f"type must be one of {TYPES}")
        return v

    @field_validator("severity")
    @classmethod
    def _s(cls, v):
        if v is not None and v not in SEVERITIES:
            raise ValueError(f"severity must be one of {SEVERITIES}")
        return v
