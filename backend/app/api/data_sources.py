"""Data Source API — upload CSV files, list available sources, preview data."""

import csv
import json
import os
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.db.database import get_db
from app.db.models import DataSource

router = APIRouter(prefix="/api/data-sources", tags=["data_sources"])

UPLOAD_DIR = Path.home() / "simubuild" / "data_sources"
MAX_SAMPLE_ROWS = 100
MAX_COLUMN_SAMPLES = 5  # Sample values per column to show in preview
MAX_FILE_SIZE = 500 * 1024 * 1024  # 500MB


def _parse_csv_columns(file_path: str) -> tuple[list[dict], list[dict], int]:
    """Parse CSV file: extract column metadata and sample rows."""
    columns = []
    sample_rows = []
    row_count = 0

    with open(file_path, "r", encoding="utf-8-sig", errors="replace") as f:
        reader = csv.DictReader(f)
        fieldnames = reader.fieldnames or []

        # Initialize column info
        col_samples = {name: [] for name in fieldnames}

        for row in reader:
            row_count += 1
            for name in fieldnames:
                if len(col_samples[name]) < MAX_COLUMN_SAMPLES and row.get(name, "").strip():
                    col_samples[name].append(row.get(name, "")[:100])

            if len(sample_rows) < MAX_SAMPLE_ROWS:
                sample_rows.append(row)

            # Stop early if we have enough samples and column data
            if (row_count >= 1000
                and all(len(v) >= MAX_COLUMN_SAMPLES for v in col_samples.values())
                and len(sample_rows) >= MAX_SAMPLE_ROWS):
                break

    columns = [
        {"name": name, "samples": col_samples.get(name, [])}
        for name in fieldnames
    ]

    return columns, sample_rows, row_count


@router.post("/upload")
async def upload_datasource(
    file: UploadFile = File(...),
    name: str = Form(""),
    db: AsyncSession = Depends(get_db),
):
    """Upload a CSV file and register it as a data source."""
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail={"message": "仅支持 CSV 文件"})

    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

    ds_id = "ds_" + uuid.uuid4().hex[:10]
    filename = file.filename
    save_path = UPLOAD_DIR / f"{ds_id}_{filename}"

    # Save file to disk
    try:
        contents = await file.read()
        if len(contents) > MAX_FILE_SIZE:
            raise HTTPException(status_code=400, detail={"message": f"文件大小超过 {MAX_FILE_SIZE // 1024 // 1024}MB 限制"})
        save_path.write_bytes(contents)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail={"message": f"文件保存失败: {str(e)}"})

    # Parse CSV
    try:
        columns, sample_rows, row_count = _parse_csv_columns(str(save_path))
    except Exception as e:
        # Clean up on parse failure
        save_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail={"message": f"CSV 解析失败: {str(e)}"})

    file_size = save_path.stat().st_size
    display_name = name or filename.replace(".csv", "").replace("_", " ").title()

    ds = DataSource(
        id=ds_id,
        name=display_name,
        original_filename=filename,
        file_path=str(save_path),
        file_size=file_size,
        row_count=row_count,
        columns_json=json.dumps(columns, ensure_ascii=False),
        sample_data=json.dumps(sample_rows, ensure_ascii=False),
    )
    db.add(ds)
    await db.commit()

    return {
        "id": ds_id,
        "name": display_name,
        "filename": filename,
        "columns": columns,
        "row_count": row_count,
        "file_size": file_size,
        "sample_rows": sample_rows,
    }


@router.get("")
async def list_datasources(db: AsyncSession = Depends(get_db)):
    """List all uploaded data sources."""
    result = await db.execute(select(DataSource).order_by(desc(DataSource.created_at)))
    sources = result.scalars().all()
    return [_ds_to_dict(s) for s in sources]


@router.get("/{ds_id}")
async def get_datasource(ds_id: str, db: AsyncSession = Depends(get_db)):
    """Get a single data source with column details."""
    result = await db.execute(select(DataSource).where(DataSource.id == ds_id))
    ds = result.scalar_one_or_none()
    if not ds:
        raise HTTPException(status_code=404, detail={"message": "数据源不存在"})
    return _ds_to_dict(ds)


@router.get("/{ds_id}/preview")
async def preview_datasource(ds_id: str, db: AsyncSession = Depends(get_db)):
    """Get sample data rows for preview."""
    result = await db.execute(select(DataSource).where(DataSource.id == ds_id))
    ds = result.scalar_one_or_none()
    if not ds:
        raise HTTPException(status_code=404, detail={"message": "数据源不存在"})
    return {
        "columns": json.loads(ds.columns_json) if ds.columns_json else [],
        "sample_data": json.loads(ds.sample_data) if ds.sample_data else [],
        "row_count": ds.row_count,
    }


@router.delete("/{ds_id}")
async def delete_datasource(ds_id: str, db: AsyncSession = Depends(get_db)):
    """Delete a data source and its file."""
    result = await db.execute(select(DataSource).where(DataSource.id == ds_id))
    ds = result.scalar_one_or_none()
    if not ds:
        raise HTTPException(status_code=404, detail={"message": "数据源不存在"})

    # Delete file from disk
    try:
        Path(ds.file_path).unlink(missing_ok=True)
    except Exception:
        pass

    await db.delete(ds)
    await db.commit()
    return {"status": "deleted"}


def _ds_to_dict(ds: DataSource) -> dict:
    return {
        "id": ds.id,
        "name": ds.name,
        "original_filename": ds.original_filename,
        "columns": json.loads(ds.columns_json) if ds.columns_json else [],
        "row_count": ds.row_count,
        "file_size": ds.file_size,
        "sample_data": json.loads(ds.sample_data) if ds.sample_data else [],
        "created_at": ds.created_at.isoformat() if ds.created_at else None,
    }
