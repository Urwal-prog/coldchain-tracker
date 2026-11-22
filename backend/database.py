import os
import psycopg2
from psycopg2.extras import RealDictCursor

# Cloud Database URL (from Neon.tech / Render environment variables)
DATABASE_URL = os.environ.get("DATABASE_URL")

# Local fallback credentials (read from environment variables)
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
