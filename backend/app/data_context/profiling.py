from __future__ import annotations

import csv
from pathlib import Path
from typing import Any

MAX_SAMPLE_ROWS = 50
MAX_COLUMN_SAMPLES = 5

SENSITIVE_COLUMNS = {
    "real_name",
    "mobile_phone",
    "phone",
    "addr",
    "address",
    "head_img_url",
    "customer_name",
}

SEMANTIC_COLUMNS = {
    "spu_id": "商品款ID",
    "sku_id": "SKU ID",
    "custom_id": "顾客ID",
    "order_id": "订单ID",
    "title": "商品标题",
    "sale_price": "标价",
    "sum_sale_price": "销售金额",
    "sum_deal_price": "成交金额",
    "sum_amount": "销售件数",
    "market_time": "上市时间",
    "pay_time": "支付时间",
    "create_time": "创建时间",
    "season": "季节",
    "section": "波段",
    "series": "系列",
    "style": "风格",
    "main_fabric": "主面料",
    "color_name": "颜色",
    "size_name": "尺码",
    "sex": "性别",
    "province_name": "省份",
    "city_name": "城市",
    "grade_name": "会员等级",
    "total_consumption": "累计消费",
    "consume_count": "消费次数",
}

BUSINESS_TABLE_NAMES = {
    "spu": "商品款表",
    "sku": "SKU表",
    "order": "订单表",
    "customer": "顾客表",
    "other": "其他数据表",
}


def _contains_any(value: str, candidates: list[str]) -> bool:
    lowered = value.lower()
    return any(candidate in lowered for candidate in candidates)


def infer_logical_name(filename: str, columns: list[str]) -> str:
    lowered_columns = {column.lower() for column in columns}
    lowered_name = filename.lower()
    if _contains_any(lowered_name, ["order", "sale"]) or {"order_id", "sum_sale_price"} & lowered_columns:
        return "order"
    if _contains_any(lowered_name, ["custom", "customer", "member"]) or {"custom_id", "consume_count"} & lowered_columns:
        return "customer"
    if "sku" in lowered_name or {"sku_id", "color_name", "size_name"} & lowered_columns:
        return "sku"
    if "spu" in lowered_name or {"spu_id", "market_time", "main_fabric"} & lowered_columns:
        return "spu"
    return "other"


def profile_csv_file(path: str | Path) -> dict[str, Any]:
    file_path = Path(path)
    sample_rows: list[dict[str, str]] = []
    row_count = 0
    with file_path.open("r", encoding="utf-8-sig", errors="replace", newline="") as handle:
        reader = csv.DictReader(handle)
        fieldnames = reader.fieldnames or []
        col_samples: dict[str, list[str]] = {name: [] for name in fieldnames}
        for row in reader:
            row_count += 1
            safe_row = {
                key: value
                for key, value in row.items()
                if key and key.lower() not in SENSITIVE_COLUMNS
            }
            if len(sample_rows) < MAX_SAMPLE_ROWS:
                sample_rows.append(safe_row)
            for name in fieldnames:
                value = (row.get(name) or "").strip()
                if value and len(col_samples[name]) < MAX_COLUMN_SAMPLES and name.lower() not in SENSITIVE_COLUMNS:
                    col_samples[name].append(value[:120])
    logical_name = infer_logical_name(file_path.name, fieldnames)
    sensitive_columns = [name for name in fieldnames if name.lower() in SENSITIVE_COLUMNS]
    semantic_columns = [
        {"column": name, "business_name": SEMANTIC_COLUMNS[name.lower()]}
        for name in fieldnames
        if name.lower() in SEMANTIC_COLUMNS
    ]
    columns = [
        {"name": name, "samples": col_samples.get(name, [])}
        for name in fieldnames
    ]
    return {
        "logical_name": logical_name,
        "business_name": BUSINESS_TABLE_NAMES[logical_name],
        "original_filename": file_path.name,
        "row_count": row_count,
        "columns": columns,
        "semantic_columns": semantic_columns,
        "sensitive_columns": sensitive_columns,
        "sample_data": sample_rows,
    }


def build_dataset_summary(table_profiles: list[dict[str, Any]]) -> dict[str, Any]:
    logical_names = {profile.get("logical_name") for profile in table_profiles}
    supported = []
    if {"spu", "sku", "order"} <= logical_names:
        supported.extend(["爆款复盘", "价格带判断", "商品结构分析"])
    if {"customer", "order"} <= logical_names:
        supported.append("客群购买分析")
    if "spu" in logical_names:
        supported.append("新品方向判断")
    if not supported:
        supported.append("数据字段待确认")

    sensitive = sorted({
        column
        for profile in table_profiles
        for column in profile.get("sensitive_columns", [])
    })
    total_rows = sum(int(profile.get("row_count") or 0) for profile in table_profiles)
    coverage_notes = [
        "可支持历史销售、价格带、商品结构和会员购买分析"
        if {"spu", "sku", "order", "customer"} <= logical_names
        else "可支持部分历史数据分析，需先确认表关系和字段口径"
    ]
    missing_context = ["不包含竞品实时表现", "不包含社媒趋势", "不包含未购买顾客真实阻碍"]
    return {
        "table_count": len(table_profiles),
        "total_rows": total_rows,
        "supported_scenarios": list(dict.fromkeys(supported)),
        "coverage_notes": coverage_notes,
        "missing_context": missing_context,
        "sensitive_fields_excluded": sensitive,
        "status": "ready" if table_profiles and "数据字段待确认" not in supported else "needs_mapping",
    }
