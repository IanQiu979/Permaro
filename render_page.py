"""One-shot macOS worker. Load code before locking down, parse only after."""

import ctypes
import math
import resource
import struct
import sys

import pypdfium2 as pdfium
from PIL import ImageFile  # Preload the pixel encoder before sandboxing.


def restrict(max_mb=8):
    for kind, limit in (
        (resource.RLIMIT_CORE, 0),
        (resource.RLIMIT_CPU, 4),
        (resource.RLIMIT_FSIZE, max_mb * 1024 * 1024),
        (resource.RLIMIT_NOFILE, 32),
    ):
        limit = min(limit, resource.getrlimit(kind)[1])
        resource.setrlimit(kind, (limit, limit))
    sandbox = ctypes.CDLL("/usr/lib/libsandbox.dylib")
    sandbox.sandbox_init.argtypes = [
        ctypes.c_char_p,
        ctypes.c_uint64,
        ctypes.POINTER(ctypes.c_char_p),
    ]
    error = ctypes.c_char_p()
    profile = b"""(version 1)
      (deny default)
      (allow sysctl-read)
      (allow file-read* (subpath "/System/Library/Fonts") (subpath "/System/Library/Frameworks"))
    """
    if sandbox.sandbox_init(profile, 0, ctypes.byref(error)) != 0:
        raise RuntimeError("sandbox unavailable")


def render():
    number = int(sys.argv[1])
    restrict()
    data = sys.stdin.buffer.read(10 * 1024**2 + 1)
    if len(data) > 10 * 1024**2:
        raise ValueError
    doc = pdfium.PdfDocument(data)
    count = len(doc)
    if number > count:
        return struct.pack(">III", count, 0, 0)
    page = doc[number - 1]
    w, h = page.get_size()
    if not all(math.isfinite(s) and 0 < s <= 100000 for s in (w, h)):
        raise ValueError
    scale = 1500 / max(w, h)
    image = page.render(scale=scale, draw_annots=True).to_pil().convert("RGB")
    return struct.pack(">III", count, *image.size) + image.tobytes()


if __name__ == "__main__":
    if sys.argv[1] == "edit":
        import os
        sys.path.insert(0, os.path.dirname(__file__))
        from edit_pdf import run
        restrict(11)
        run()
    else:
        sys.stdout.buffer.write(render())
