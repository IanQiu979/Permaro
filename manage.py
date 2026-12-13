import os, sys, secrets
from pathlib import Path

os.umask(0o077)
os.environ["DJANGO_SETTINGS_MODULE"] = "settings"
if sys.argv[1:] == ["bootstrap"]:
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

    folder = (
        Path(__file__).resolve().parent
        / ".local"
        / ("test" if os.getenv("PERMARO_TEST") else "private")
    )
    folder.mkdir(parents=True, exist_ok=True)
    if not any(folder.iterdir()):
        key = Ed25519PrivateKey.generate()
        (folder / "sign.key").write_bytes(key.private_bytes_raw())
        (folder / "verify.key").write_bytes(key.public_key().public_bytes_raw())
        (folder / "session.key").write_text(secrets.token_hex(64))
    for file in ["sign.key", "verify.key", "session.key"]:
        if not (folder / file).is_file():
            sys.exit("Incomplete keys. Restore the original private directory.")
    sys.argv[1:] = ["migrate", "--noinput"]

import django

django.setup()
if sys.argv[1:] == ["serve"]:
    from django.core.wsgi import get_wsgi_application
    from waitress import serve

    port = 8766 if os.getenv("PERMARO_TEST") else 18765
    scheme = "https" if os.getenv("PERMARO_HTTPS_HOST") else "http"
    print(f"Permaro listening on 127.0.0.1:{port}", flush=True)
    serve(
        get_wsgi_application(),
        host="127.0.0.1",
        port=port,
        url_scheme=scheme,
        max_request_body_size=11 * 1024**2,
    )
elif sys.argv[1:2] == ["member"]:
    from django.contrib.auth.forms import UserCreationForm
    from getpass import getpass

    name = sys.argv[2]
    form = UserCreationForm(
        data=dict(
            username=name, password1=getpass(), password2=getpass("Repeat password: ")
        )
    )
    if not form.is_valid():
        sys.exit(form.errors.as_text())
    form.save()
else:
    from django.core.management import execute_from_command_line

    execute_from_command_line(sys.argv)
