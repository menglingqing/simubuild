import unittest
from pathlib import Path


class ScopingCopyStaticTests(unittest.TestCase):
    def test_removed_internal_document_wording_from_runtime_copy(self):
        root = Path(__file__).resolve().parents[1]
        runtime_text = "\n".join([
            (root / "app" / "agents" / "skills.py").read_text(encoding="utf-8"),
            (root / "app" / "db" / "database.py").read_text(encoding="utf-8"),
        ])

        self.assertNotIn("商品企划任务界定单", runtime_text)
        self.assertNotIn("任务界定单", runtime_text)
        self.assertIn("咨询任务确认", runtime_text)


if __name__ == "__main__":
    unittest.main()
