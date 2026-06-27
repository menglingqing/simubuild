import shutil
import time
import random
import requests
from pathlib import Path
from typing import Optional

import docker
from docker.errors import BuildError, APIError, NotFound

from app.sandbox import TEMPLATE_DIR


class SandboxError(Exception):
    def __init__(self, message: str, code: str = "SANDBOX_ERROR"):
        super().__init__(message)
        self.code = code


class SandboxManager:
    def __init__(self):
        self.client: Optional[docker.DockerClient] = None
        self.used_ports: dict[str, int] = {}
        self._projects_root = Path.home() / "simubuild" / "projects"

    def _ensure_client(self):
        if self.client is None:
            self.client = docker.from_env()

    def _allocate_port(self) -> int:
        for _ in range(50):
            port = random.randint(3000, 3999)
            if port not in self.used_ports.values():
                return port
        raise SandboxError("No available ports in range 3000-3999", "PORT_EXHAUSTED")

    def _copy_templates(self, project_dir: str) -> None:
        """Copy template files to project dir. Never overwrites existing files."""
        project_path = Path(project_dir)
        project_path.mkdir(parents=True, exist_ok=True)
        self._copy_dir_contents(TEMPLATE_DIR, project_path)

    @staticmethod
    def _build_volumes(project_path: Path, data_source_path: str | None = None) -> dict:
        """Build volume mounts for the Docker container."""
        volumes = {str(project_path / "src"): {"bind": "/app/src", "mode": "rw"}}
        if data_source_path:
            ds_path = Path(data_source_path)
            if ds_path.exists():
                # Mount CSV into public/ so the page can fetch it at /data.csv
                volumes[str(ds_path)] = {"bind": "/app/public/data.csv", "mode": "ro"}
        return volumes

    @staticmethod
    def _copy_dir_contents(src: Path, dst: Path) -> None:
        """Recursively copy src → dst, skipping files that already exist."""
        dst.mkdir(parents=True, exist_ok=True)
        for item in src.iterdir():
            dest = dst / item.name
            if item.is_file():
                if not dest.exists():
                    shutil.copy2(item, dest)
            elif item.is_dir():
                SandboxManager._copy_dir_contents(item, dest)

    def build_and_run(self, project_id: str, project_dir: str, data_source_path: str | None = None) -> str:
        self._ensure_client()
        project_path = Path(project_dir)

        port = self._allocate_port()
        image_tag = f"simubuild-{project_id}:latest"
        container_name = f"simubuild-{project_id}"

        print(f"[Sandbox] Building {project_id} from {project_path}")
        print(f"[Sandbox] Files: {list(project_path.iterdir())}")
        src_dir = project_path / "src"
        if src_dir.exists():
            print(f"[Sandbox] src/ files: {list(src_dir.iterdir())}")

        # Stop existing container if any
        self.stop(project_id)

        try:
            self.client.images.build(
                path=str(project_path),
                tag=image_tag,
                rm=True,
            )
        except BuildError as e:
            print(f"[Sandbox] BUILD ERROR: {e}")
            raise SandboxError(f"Docker build failed: {e}", "SANDBOX_BUILD_FAIL")

        print(f"[Sandbox] Build done, running container on port {port}")

        try:
            container = self.client.containers.run(
                image=image_tag,
                ports={"5173/tcp": port},
                volumes=self._build_volumes(project_path, data_source_path),
                detach=True,
                remove=True,
                name=container_name,
                mem_limit="512m",
                nano_cpus=500_000_000,  # 0.5 CPU
                network_mode="bridge",
            )
        except APIError as e:
            if "port is already allocated" in str(e):
                self.used_ports.pop(project_id, None)
                return self.build_and_run(project_id, project_dir)
            raise SandboxError(f"Docker run failed: {e}", "SANDBOX_RUN_FAIL")

        preview_url = f"http://localhost:{port}"

        # Health check — wait for Vite to be ready (wall-clock timeout)
        deadline = time.monotonic() + 60
        last_error = ""
        while time.monotonic() < deadline:
            try:
                resp = requests.get(preview_url, timeout=3)
                if resp.status_code == 200:
                    break
                last_error = f"HTTP {resp.status_code}"
            except requests.RequestException as e:
                last_error = str(e)[:100]
            time.sleep(1.5)
        else:
            self.stop(project_id)
            raise SandboxError(
                f"Preview container failed to start within 60s (last: {last_error})",
                "SANDBOX_TIMEOUT",
            )

        self.used_ports[project_id] = port
        return preview_url

    def stop(self, project_id: str) -> None:
        self._ensure_client()
        try:
            container = self.client.containers.get(f"simubuild-{project_id}")
            container.stop(timeout=5)
        except (NotFound, APIError):
            pass

    def rebuild(self, project_id: str, project_dir: str) -> str:
        self.stop(project_id)
        return self.build_and_run(project_id, project_dir)

    def hot_update(self, project_id: str, file_path: str, new_content: str) -> None:
        full_path = self._projects_root / project_id / "src" / file_path
        full_path.parent.mkdir(parents=True, exist_ok=True)
        full_path.write_text(new_content, encoding="utf-8")

    def cleanup_all(self) -> None:
        self._ensure_client()
        try:
            containers = self.client.containers.list(
                filters={"name": "simubuild-"}, all=True
            )
            for c in containers:
                try:
                    c.stop(timeout=3)
                except Exception:
                    pass
        except Exception:
            pass


sandbox_manager = SandboxManager()
