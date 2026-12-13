umask 077
export TMPDIR="$PWD/.local/tmp" UV_CACHE_DIR="$PWD/.local/cache" UV_PYTHON_DOWNLOADS=never PYTHONDONTWRITEBYTECODE=1
mkdir -p "$TMPDIR"
