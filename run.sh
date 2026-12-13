#!/bin/sh
set -eu
cd "$(dirname "$0")"
. ./env.sh
if [ ! -x .venv/bin/python ]; then
  uv venv --python python3
  uv pip install -r requirements.txt
fi
.venv/bin/python manage.py bootstrap
exec .venv/bin/python manage.py "${@:-serve}"
