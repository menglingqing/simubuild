from __future__ import annotations

import json
from typing import Any


def build_business_data_context(
    dataset_id: str,
    dataset_name: str,
    table_profiles: list[dict[str, Any]],
    summary: dict[str, Any],
) -> dict[str, Any]:
    tables = [
        {
            "logical_name": table.get("logical_name", "other"),
            "business_name": table.get("business_name", "其他数据表"),
            "row_count": table.get("row_count", 0),
            "semantic_columns": table.get("semantic_columns", []),
        }
        for table in table_profiles
    ]
    return {
        "dataset_id": dataset_id,
        "dataset_name": dataset_name,
        "tables": tables,
        "supported_scenarios": summary.get("supported_scenarios", []),
        "coverage_notes": summary.get("coverage_notes", []),
        "missing_context": summary.get("missing_context", []),
        "sensitive_fields_excluded": summary.get("sensitive_fields_excluded", []),
    }


def dataset_to_context(dataset, tables) -> dict[str, Any]:
    table_profiles = [
        {
            "logical_name": table.logical_name,
            "business_name": table.business_name,
            "row_count": table.row_count,
            "semantic_columns": json.loads(table.semantic_columns_json or "[]"),
            "sensitive_columns": json.loads(table.sensitive_columns_json or "[]"),
        }
        for table in tables
    ]
    summary = json.loads(dataset.semantic_summary_json or "{}")
    return build_business_data_context(dataset.id, dataset.name, table_profiles, summary)
