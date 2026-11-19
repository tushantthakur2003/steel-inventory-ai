import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# Path to SQLite DB file (Configurable via STEEL_DB_FILENAME, defaults to dedicated live enterprise DB)
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_FILENAME = os.getenv("STEEL_DB_FILENAME", "steel_inventory_live.db")
DB_PATH = os.path.join(BASE_DIR, DB_FILENAME)
SQLALCHEMY_DATABASE_URL = f"sqlite:///{DB_PATH}"

# For SQLite, check_same_thread is required to allow FastAPI multi-threaded requests
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
