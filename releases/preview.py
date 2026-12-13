"""Bounded rasterization. Never pass PDF data to an in-process decoder."""

import io
import struct
import subprocess
import sys
import tempfile
import threading
import time

from django.conf import settings
from PIL import Image
import psutil

slots = threading.BoundedSemaphore(2)


class PreviewUnavailable(Exception):
    pass


def rasterize(data, page):
    return bounded_worker(data, page)


def bounded_worker(data, page):
    if sys.platform != "darwin" or not slots.acquire(timeout=2):
        raise PreviewUnavailable
    try:
        return _run(data, page)
    except (
        OSError,
        ValueError,
        psutil.Error,
        struct.error,
        subprocess.SubprocessError,
    ) as exc:
        raise PreviewUnavailable from exc
    finally:
        slots.release()


def _run(data, page):
    # Anonymous temporary descriptors only. Parent checks memory independently
    # of the renderer and reaps it on timeout, renderer failure or cancellation.
    with (
        tempfile.TemporaryFile(dir=settings.DATA) as source,
        tempfile.TemporaryFile(dir=settings.DATA) as pixels,
    ):
        source.write(data)
        source.seek(0)
        with subprocess.Popen(
            [
                sys.executable,
                "-I",
                "-B",
                str(settings.ROOT / "render_page.py"),
                str(page),
            ],
            stdin=source,
            stdout=pixels,
            stderr=subprocess.DEVNULL,
            cwd="/",
            env={"LANG": "C"},
            close_fds=True,
        ) as proc:
            deadline = time.monotonic() + 7
            try:
                child = psutil.Process(proc.pid)
                while proc.poll() is None:
                    if time.monotonic() >= deadline:
                        raise PreviewUnavailable
                    try:
                        if child.memory_info().rss > 384 * 1024**2:
                            raise PreviewUnavailable
                    except psutil.NoSuchProcess:
                        break
                    time.sleep(0.02)
                if proc.wait(timeout=0.2):
                    raise PreviewUnavailable
            finally:
                if proc.poll() is None:
                    proc.kill()
        pixels.seek(0)
        if page == "edit":
            return pixels.read(11 * 1024**2)
        count, width, height = struct.unpack(">III", pixels.read(12))
        if not 1 <= count <= 2147483647:
            raise PreviewUnavailable
        if page > count and width == height == 0:
            return count, None
        if not (page <= count and 1 <= width <= 1501 and 1 <= height <= 1501):
            raise PreviewUnavailable
        size = width * height * 3
        rgb = pixels.read(size + 1)
        if len(rgb) != size:
            raise PreviewUnavailable
    output = io.BytesIO()
    Image.frombytes("RGB", (width, height), rgb).save(output, "PNG", compress_level=2)
    return count, output.getvalue()
