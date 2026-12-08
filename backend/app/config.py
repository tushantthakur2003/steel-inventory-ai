import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
# Load .env from backend/ or project root if present
load_dotenv(BASE_DIR / ".env")
load_dotenv(BASE_DIR.parent / ".env")

APP_ENV = os.getenv("APP_ENV", "development").strip().lower()
IS_PRODUCTION = APP_ENV == "production"


def _resolve_jwt_secret() -> str:
    env_secret = os.getenv("JWT_SECRET_KEY", "").strip()
    if env_secret:
        if IS_PRODUCTION and len(env_secret) < 32:
            raise RuntimeError(
                "JWT_SECRET_KEY must be at least 32 characters in production."
            )
        return env_secret

    if IS_PRODUCTION:
        raise RuntimeError(
            "JWT_SECRET_KEY environment variable is required when APP_ENV=production."
        )

    # Local development fallback: persist a random secret in backend/.dev_secret (gitignored)
    dev_secret_file = BASE_DIR / ".dev_secret"
    if dev_secret_file.exists():
        stored = dev_secret_file.read_text(encoding="utf-8").strip()
        if len(stored) >= 32:
            return stored
    generated = secrets.token_urlsafe(48)
    try:
        dev_secret_file.write_text(generated, encoding="utf-8")
    except OSError:
        pass
    return generated


JWT_SECRET_KEY = _resolve_jwt_secret()
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "480"))

# Database configuration
_raw_db_url = os.getenv("DATABASE_URL", "").strip()
if _raw_db_url.startswith("postgres://"):
    # Normalize Render/Heroku legacy scheme for SQLAlchemy 2.x
    _raw_db_url = _raw_db_url.replace("postgres://", "postgresql://", 1)

DB_FILENAME = os.getenv("STEEL_DB_FILENAME", "steel_inventory_live.db")
DB_PATH = str(BASE_DIR / DB_FILENAME)
DATABASE_URL = _raw_db_url or f"sqlite:///{DB_PATH}"
IS_POSTGRES = DATABASE_URL.startswith("postgresql://") or DATABASE_URL.startswith("postgresql+")
DB_ENGINE_NAME = "postgresql" if IS_POSTGRES else "sqlite"

# CORS origins
_raw_cors = os.getenv(
    "CORS_ORIGINS",
    "http://127.0.0.1:5173,http://localhost:5173" if not IS_PRODUCTION else "",
).strip()
CORS_ORIGINS = [o.strip() for o in _raw_cors.split(",") if o.strip()]

# Demo data guardrails: disabled automatically in production unless explicitly enabled
_allow_demo_env = os.getenv("ALLOW_DEMO_RESET", "").strip().lower()
if _allow_demo_env in ("true", "1", "yes"):
    ALLOW_DEMO_RESET = True
elif _allow_demo_env in ("false", "0", "no"):
    ALLOW_DEMO_RESET = False
else:
    ALLOW_DEMO_RESET = not IS_PRODUCTION

# Optional bootstrap admin credentials for automated cloud deployments
DEFAULT_ADMIN_EMAIL = os.getenv("DEFAULT_ADMIN_EMAIL", "").strip().lower()
DEFAULT_ADMIN_PASSWORD = os.getenv("DEFAULT_ADMIN_PASSWORD", "").strip()
DEFAULT_ADMIN_NAME = os.getenv("DEFAULT_ADMIN_NAME", "System Administrator").strip()
