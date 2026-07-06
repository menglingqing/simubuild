"""Business dataset API — upload multi-table CSV exports and inspect consultation readiness."""

from __future__ import annotations

import json
import shutil
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.data_context.profiling import build_dataset_summary, profile_csv_file
from app.db.database import get_db
from app.db.models import Dataset, DatasetTable

router = APIRouter(prefix="/api/datasets", tags=["datasets"])

DATASET_DIR = Path.home() / "simubuild" / "datasets"
MAX_FILE_SIZE = 500 * 1024 * 1024


def _dataset_to_dict(dataset: Dataset, tables: list[DatasetTable] | None = None) -> dict:
    table_items = []
    for table in tables or []:
        table_items.append({
            "id": table.id,
            "logical_name": table.logical_name,
            "business_name": table.business_name,
            "original_filename": table.original_filename,
            "row_count": table.row_count,
            "file_size": table.file_size,
            "columns": json.loads(table.columns_json or "[]"),
            "semantic_columns": json.loads(table.semantic_columns_json or "[]"),
            "sensitive_columns": json.loads(table.sensitive_columns_json or "[]"),
            "sample_data": json.loads(table.sample_data or "[]"),
        })
    return {
        "id": dataset.id,
        "name": dataset.name,
        "status": dataset.status,
        "table_count": dataset.table_count,
        "total_rows": dataset.total_rows,
        "supported_scenarios": json.loads(dataset.supported_scenarios_json or "[]"),
        "semantic_summary": json.loads(dataset.semantic_summary_json or "{}"),
        "quality_notes": json.loads(dataset.quality_notes_json or "[]"),
        "created_at": dataset.created_at.isoformat() if dataset.created_at else None,
        "tables": table_items,
    }


@router.post("/upload")
async def upload_dataset(
    files: list[UploadFile] = File(...),
    name: str = Form(""),
    db: AsyncSession = Depends(get_db),
):
    csv_files = [file for file in files if file.filename and file.filename.lower().endswith(".csv")]
    if not csv_files:
        raise HTTPException(status_code=400, detail={"message": "请至少上传一个 CSV 文件"})

    dataset_id = "dataset_" + uuid.uuid4().hex[:10]
    dataset_name = name.strip() or "业务数据集"
    dataset_path = DATASET_DIR / dataset_id
    dataset_path.mkdir(parents=True, exist_ok=True)

    profiles = []
    table_models: list[DatasetTable] = []
    try:
        for upload in csv_files:
            filename = Path(upload.filename or "table.csv").name
            content = await upload.read()
            if len(content) > MAX_FILE_SIZE:
                raise HTTPException(status_code=400, detail={"message": f"{filename} 超过 500MB 限制"})
            save_path = dataset_path / filename
            save_path.write_bytes(content)
            profile = profile_csv_file(save_path)
            profiles.append(profile)
            table_models.append(DatasetTable(
                id="dt_" + uuid.uuid4().hex[:10],
                dataset_id=dataset_id,
                logical_name=profile["logical_name"],
                business_name=profile["business_name"],
                original_filename=filename,
                file_path=str(save_path),
                file_size=save_path.stat().st_size,
                row_count=profile["row_count"],
                columns_json=json.dumps(profile["columns"], ensure_ascii=False),
                semantic_columns_json=json.dumps(profile["semantic_columns"], ensure_ascii=False),
                sensitive_columns_json=json.dumps(profile["sensitive_columns"], ensure_ascii=False),
                sample_data=json.dumps(profile["sample_data"], ensure_ascii=False),
            ))
    except HTTPException:
        shutil.rmtree(dataset_path, ignore_errors=True)
        raise
    except Exception as exc:
        shutil.rmtree(dataset_path, ignore_errors=True)
        raise HTTPException(status_code=400, detail={"message": f"数据集解析失败: {str(exc)}"}) from exc

    summary = build_dataset_summary(profiles)
    dataset = Dataset(
        id=dataset_id,
        name=dataset_name,
        status=summary["status"],
        table_count=summary["table_count"],
        total_rows=summary["total_rows"],
        supported_scenarios_json=json.dumps(summary["supported_scenarios"], ensure_ascii=False),
        semantic_summary_json=json.dumps(summary, ensure_ascii=False),
        quality_notes_json=json.dumps(summary["missing_context"], ensure_ascii=False),
    )
    db.add(dataset)
    for table in table_models:
        db.add(table)
    await db.commit()
    return _dataset_to_dict(dataset, table_models)


@router.get("")
async def list_datasets(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Dataset).order_by(desc(Dataset.created_at)))
    datasets = result.scalars().all()
    return [_dataset_to_dict(dataset) for dataset in datasets]


@router.get("/{dataset_id}")
async def get_dataset(dataset_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Dataset).where(Dataset.id == dataset_id))
    dataset = result.scalar_one_or_none()
    if not dataset:
        raise HTTPException(status_code=404, detail={"message": "业务数据集不存在"})
    table_result = await db.execute(select(DatasetTable).where(DatasetTable.dataset_id == dataset_id))
    tables = table_result.scalars().all()
    return _dataset_to_dict(dataset, tables)


@router.delete("/{dataset_id}")
async def delete_dataset(dataset_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Dataset).where(Dataset.id == dataset_id))
    dataset = result.scalar_one_or_none()
    if not dataset:
        raise HTTPException(status_code=404, detail={"message": "业务数据集不存在"})
    table_result = await db.execute(select(DatasetTable).where(DatasetTable.dataset_id == dataset_id))
    tables = table_result.scalars().all()
    for table in tables:
        try:
            Path(table.file_path).unlink(missing_ok=True)
        except Exception:
            pass
        await db.delete(table)
    shutil.rmtree(DATASET_DIR / dataset_id, ignore_errors=True)
    await db.delete(dataset)
    await db.commit()
    return {"status": "deleted"}
