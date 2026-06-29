import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

class Config:
    deepseek_api_key: str = os.getenv("DEEPSEEK_API_KEY", "")
    deepseek_base_url: str = os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com/v1")
    deepseek_model: str = os.getenv("DEEPSEEK_MODEL", "deepseek-chat")
    projects_root: Path = Path.home() / "simubuild" / "projects"
    data_dir: Path = Path.home() / "simubuild" / "data"
    database_url: str = f"sqlite+aiosqlite:///{data_dir / 'simubuild.db'}"

    @classmethod
    def validate(cls) -> None:
        if not cls.deepseek_api_key:
            raise ValueError("DEEPSEEK_API_KEY is not set in .env")

config = Config()
