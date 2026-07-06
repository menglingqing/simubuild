import json
from pathlib import Path


DELETED_ITEMS_PATH = Path.home() / "simubuild" / "deleted_marketplace_items.json"


def load_deleted_marketplace_ids() -> set[str]:
    try:
        if not DELETED_ITEMS_PATH.exists():
            return set()
        data = json.loads(DELETED_ITEMS_PATH.read_text(encoding="utf-8"))
        if isinstance(data, list):
            return {str(item_id) for item_id in data}
    except Exception:
        pass
    return set()


def remember_deleted_marketplace_id(item_id: str) -> None:
    deleted = load_deleted_marketplace_ids()
    deleted.add(item_id)
    DELETED_ITEMS_PATH.parent.mkdir(parents=True, exist_ok=True)
    DELETED_ITEMS_PATH.write_text(
        json.dumps(sorted(deleted), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
