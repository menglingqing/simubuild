from pathlib import Path

TEMPLATE_DIR = Path(__file__).parent / "templates"

def get_template_dir() -> Path:
    return TEMPLATE_DIR
