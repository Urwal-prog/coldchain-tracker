import os
import psycopg2
from psycopg2.extras import RealDictCursor

    # 1. Read local .env file if it exists on your laptop (never uploaded to git)
env_file = os.path.join(os.path.dirname(__file__), ".env")
if os.path.exists(env_file):
        with open(env_file) as f:
            for line in f:
                if "=" in line and not line.startswith("#"):
                    key, val = line.strip().split("=", 1)
                    os.environ.setdefault(key, val)

    # 2. Database credentials
DATABASE_URL = os.environ.get("DATABASE_URL")

DB_CONFIG = {
        "dbname": os.environ.get("DB_NAME", "coldchain_db"),
        "user": os.environ.get("DB_USER", "postgres"),
        "password": os.environ.get("DB_PASSWORD", ""),
        "host": os.environ.get("DB_HOST", "localhost"),
        "port": os.environ.get("DB_PORT", "5432")
    }

def get_db_connection():
        try:
            if DATABASE_URL:
                conn = psycopg2.connect(DATABASE_URL)
            else:
                conn = psycopg2.connect(**DB_CONFIG)
            return conn
        except Exception as e:
            print(f"Database connection error: {e}")
            return None