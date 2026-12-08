from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SECRET = "change-me-use-at-least-32-random-characters"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "SentinelAI API"
    version: str = "1.0.0"
    environment: str = "development"
    secret_key: str = DEFAULT_SECRET
    access_token_minutes: int = 720
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    timezone: str = "Asia/Kolkata"

    database_url: str = "sqlite:///./data/sentinelai.db"
    auto_create_tables: bool = True

    admin_email: str = "admin@sentinelai.demo"
    admin_password: str = "Sentinel@123"
    admin_name: str = "Admin"
    reset_admin_password: bool = False
    seed_demo_data: bool = False

    storage_dir: str = "./data/storage"
    max_upload_mb: int = 500

    login_max_attempts: int = 5
    lockout_minutes: int = 15

    # ML
    ml_enabled: bool = True
    ml_device: str = "auto"
    yolo_person_model: str = "yolov8n.pt"
    ppe_model_path: str = ""
    fire_model_path: str = ""
    fire_heuristic_enabled: bool = False
    analysis_sample_fps: float = 2.0
    default_confidence: float = 0.5
    max_results_per_video: int = 60

    # live cameras
    enable_live_workers: bool = False
    camera_offline_after_seconds: int = 120
    camera_api_key: str = "change-me-camera-key"
    windy_webcams_api_key: str = ""

    # email
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "alerts@sentinelai.local"

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def storage_path(self) -> Path:
        p = Path(self.storage_dir)
        p.mkdir(parents=True, exist_ok=True)
        return p

    def validate_for_production(self) -> None:
        if not self.is_production:
            return
        problems = []
        if self.secret_key == DEFAULT_SECRET or len(self.secret_key) < 32:
            problems.append("SECRET_KEY must be a random string of 32+ characters")
        if self.admin_password == "Sentinel@123" and not self.reset_admin_password:
            problems.append("ADMIN_PASSWORD must not be the default demo password")
        if self.camera_api_key == "change-me-camera-key":
            problems.append("CAMERA_API_KEY must be changed")
        if problems:
            raise RuntimeError("Unsafe production configuration: " + "; ".join(problems))


@lru_cache
def get_settings() -> Settings:
    return Settings()
