from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.projects import router as projects_router
from app.api.stream import router as stream_router
from app.api.steps import router as steps_router
from app.api.marketplace import router as marketplace_router
from app.api.data_sources import router as datasource_router
from app.api.simu import router as simu_router
from app.db.database import init_db

app = FastAPI(title="SimuBuild", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(projects_router)
app.include_router(stream_router)
app.include_router(steps_router)
app.include_router(marketplace_router)
app.include_router(datasource_router)
app.include_router(simu_router)


@app.on_event("startup")
async def startup():
    await init_db()


@app.get("/health")
def health():
    return {"status": "ok", "version": "0.1.0"}
