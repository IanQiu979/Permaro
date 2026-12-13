"""Create a private SQLite snapshot. Keep signing keys separately escrowed."""

import os, sqlite3, datetime

os.umask(0o077)
from settings import DATA

folder = DATA.parent / "backups" / DATA.name
folder.mkdir(mode=0o700, parents=True, exist_ok=True)
dest = folder / (datetime.datetime.now().strftime("%Y%m%d-%H%M%S-%f") + ".sqlite3")
with (
    sqlite3.connect((DATA / "beta.sqlite3").as_uri() + "?mode=ro", uri=True) as src,
    sqlite3.connect(dest) as out,
):
    src.backup(out)
    if out.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
        raise RuntimeError("Backup did not pass integrity check.")
print(dest)
