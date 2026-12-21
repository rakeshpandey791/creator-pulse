"""Deploy the isolated ReelRahi executor with a provider-authenticated endpoint."""

import os
from pathlib import Path
import subprocess

import modal

ROOT = Path(__file__).resolve().parent.parent
app = modal.App("reelrahi-video-executor")
image = modal.Image.from_dockerfile(
    ROOT / "docker" / "Dockerfile.video-executor",
    context_dir=ROOT,
    add_python="3.12",
)


@app.function(
    image=image,
    secrets=[modal.Secret.from_name("reelrahi-video-executor")],
    cpu=2.0,
    memory=2048,
    min_containers=0,
    max_containers=1,
    scaledown_window=5,
    timeout=240,
)
@modal.web_server(8080, startup_timeout=25, requires_proxy_auth=True)
def serve():
    # Modal's image builder skips the Dockerfile's USER instruction.
    run_as = {"user": "node", "group": "node", "extra_groups": []} if os.getuid() == 0 else {}
    subprocess.Popen(
        ["node", "/workspace/apps/worker/dist/video/executor-server.js"], **run_as
    )
