"""Static folder snapshots. No extraction to disk and no raw HTML responses."""

import base64
import io
import posixpath
import re
from html import escape
from html.parser import HTMLParser
from urllib.parse import quote, unquote, urlsplit
from zipfile import BadZipFile, ZipFile, ZipInfo

from django.http import HttpResponse

from .gate import Blocked, digest

MiB = 1024**2
IMAGES = {"png": "png", "jpg": "jpeg", "jpeg": "jpeg", "webp": "webp", "gif": "gif"}
TYPES = {"html", "css", *IMAGES}
CSP = (
    "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; "
    "base-uri 'none'; form-action 'none'; frame-ancestors 'self'"
)


def extension(path):
    return posixpath.splitext(path)[1][1:].lower()


def folder(form, uploads):
    paths = form.getlist("paths")
    files = {}
    if not paths or len(paths) != len(uploads) or len(paths) > 100:
        raise Blocked(
            "Choose a folder with 1–100 files including index.html at its root."
        )
    for path, upload in zip(paths, uploads):
        parts = path.split("/")
        if (
            len(path) > 240
            or len(parts) > 16
            or any(
                not re.fullmatch(r"[\w@() -][\w@(). -]*", s) or s.endswith((" ", "."))
                for s in parts
            )
            or path in files
            or parts[-1] != upload.name
        ):
            raise Blocked(
                "Invalid or duplicate path. Use simple relative names without hidden files."
            )
        if extension(path) not in TYPES:
            raise Blocked(
                f"Unsupported file: {path}. Choose static HTML, CSS and PNG, JPEG, GIF or WebP images only."
            )
        files[path] = upload.read()
    return files


def edit(project, latest, form, *, preview):
    # change() already checked the latest version number and the policy epoch.
    draft = latest if latest and latest.number > project.live else None
    if (
        not project.live
        or form.get("source") != project.checksum
        or form.get("live") != str(project.live)
        or form.get("digest") != (draft.digest if draft else "")
        or form.get("approved") != ("1" if draft and draft.signature else "0")
    ):
        raise Blocked("Project changed. Reload before editing the live site.")
    if draft and not preview and form.get("replace") != str(draft.number):
        raise Blocked("Confirm replacement of the current private draft.")
    files = unpack(project.published, project.checksum)
    source = form.get("html", "").replace("\r\n", "\n").encode()
    if len(source) > MiB:
        raise Blocked("index.html exceeds the 1 MiB text file limit.")
    files["index.html"] = source
    return files


def pack(files):
    if "index.html" not in files:
        raise Blocked("Missing index.html. Put it directly inside the selected folder.")
    if sum(map(len, files.values())) > 10 * MiB:
        raise Blocked("The website exceeds 10 MiB.")
    result = io.BytesIO()
    with ZipFile(result, "w") as archive:
        for path, data in sorted(files.items()):
            ext = extension(path)
            if ext in ("html", "css"):
                if len(data) > MiB:
                    raise Blocked(f"{path} exceeds the 1 MiB text file limit.")
                try:
                    data.decode("utf-8")
                except UnicodeError:
                    raise Blocked(f"Save {path} as UTF-8.")
            elif (
                ext not in IMAGES
                or not data.startswith(
                    {
                        "png": b"\x89PNG\r\n\x1a\n",
                        "jpeg": b"\xff\xd8\xff",
                        "gif": b"GIF8",
                        "webp": b"RIFF",
                    }[IMAGES[ext]]
                )
                or (ext == "webp" and data[8:12] != b"WEBP")
            ):
                raise Blocked(f"Unsupported image contents in {path}.")
            # Fixed timestamp, sorted names and stored bytes, independent of upload order.
            archive.writestr(ZipInfo(path), data)
    budget = [32 * MiB]
    for path in files:
        if extension(path) == "html":
            render_page(files, path, budget)
    return result.getvalue()


def unpack(data, checksum):
    if not data or digest(data) != checksum:
        raise Blocked("Website files changed. The preview is unavailable.")
    try:
        with ZipFile(io.BytesIO(data)) as archive:
            return {name: archive.read(name) for name in archive.namelist()}
    except (BadZipFile, KeyError):
        raise Blocked("Unreadable website snapshot.")


# Rebuild markup from a small inert vocabulary. Never emit raw markup from
# uploaded tags, event handlers, navigation targets or resource hints.
TAGS = {
    "main",
    "article",
    "section",
    "header",
    "footer",
    "nav",
    "aside",
    "address",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "div",
    "span",
    "a",
    "b",
    "i",
    "u",
    "s",
    "em",
    "strong",
    "small",
    "sub",
    "sup",
    "mark",
    "code",
    "pre",
    "kbd",
    "samp",
    "abbr",
    "cite",
    "q",
    "blockquote",
    "br",
    "hr",
    "ul",
    "ol",
    "li",
    "dl",
    "dt",
    "dd",
    "figure",
    "figcaption",
    "img",
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "td",
    "th",
    "caption",
    "colgroup",
    "col",
    "details",
    "summary",
    "time",
    "button",
    "label",
    "progress",
    "meter",
    "picture",
    "wbr",
    "del",
    "ins",
    "bdi",
    "bdo",
    "ruby",
    "rt",
    "rp",
}
ATTRS = {
    "class",
    "id",
    "title",
    "alt",
    "width",
    "height",
    "lang",
    "dir",
    "role",
    "style",
    "colspan",
    "rowspan",
    "open",
    "hidden",
    "aria-label",
}
URL = re.compile(r"""url\(([^()]{1,1024})\)""", re.IGNORECASE)


class StaticPage(HTMLParser):
    def __init__(self, files, path, budget, base):
        super().__init__()
        self.files, self.path, self.budget, self.base = files, path, budget, base
        self.output = []
        self.title = []
        self.style = False
        self.suppress = None

    def resolve(self, source, ref):
        try:
            url = urlsplit(ref.strip())
        except ValueError:
            return ""
        if url.scheme or url.netloc or not url.path:
            return ""
        target = unquote(url.path)
        name = posixpath.normpath(
            posixpath.join(posixpath.dirname(source), target)
        ).lstrip("/")
        if target.endswith("/"):
            name = posixpath.join(name, "index.html")
        return name if name in self.files else ""

    def charge(self, n):
        self.budget[0] -= n
        if self.budget[0] < 0:
            raise Blocked(
                "Website too large after embedding assets. Reduce repeated images or styles."
            )

    def image(self, source, ref):
        key = self.resolve(source, ref)
        mime = IMAGES.get(extension(key))
        if not mime:
            return ""
        data = self.files[key]
        self.charge(4 * ((len(data) + 2) // 3))
        return f"data:image/{mime};base64," + base64.b64encode(data).decode()

    def css(self, source, value):
        self.charge(len(value))

        def replace(match):
            image = self.image(source, match[1].strip().strip("'\""))
            return 'url("' + image + '")' if image else "none"

        return URL.sub(replace, value).replace("<", r"\3c ")

    def handle_starttag(self, tag, attrs):
        if self.suppress:
            return
        values = {k: v or "" for k, v in attrs}
        if tag in (
            "script",
            "title",
            "iframe",
            "object",
            "noscript",
            "template",
            "svg",
        ):
            self.suppress = tag
        elif tag == "style":
            self.style = True
            self.output.append("<style>")
        elif tag == "link" and "stylesheet" in values.get("rel", "").lower().split():
            key = self.resolve(self.path, values.get("href", ""))
            if extension(key) == "css":
                self.output.append(
                    "<style>"
                    + self.css(key, self.files[key].decode("utf-8-sig"))
                    + "</style>"
                )
        elif tag in TAGS or tag in ("body", "html"):
            safe = {}
            for key, val in values.items():
                if key in ATTRS or re.fullmatch(r"data-[a-z0-9_-]+", key):
                    safe[key] = self.css(self.path, val) if key == "style" else val
            if tag == "img":
                src = self.image(self.path, values.get("src", ""))
                if src:
                    safe["src"] = src
            if tag == "a":
                href = values.get("href", "")
                target = self.resolve(self.path, href)
                if href.startswith("#"):
                    safe["href"] = href
                elif self.base and extension(target) == "html":
                    safe["href"] = self.base + quote(target)
            fields = "".join(f' {k}="{escape(v)}"' for k, v in safe.items())
            self.output.append(f"<{tag}{fields}>")

    def handle_endtag(self, tag):
        if self.suppress:
            if self.suppress == tag:
                self.suppress = None
        elif tag in TAGS or tag == "style":
            if tag == "style":
                self.style = False
            self.output.append(f"</{tag}>")

    def handle_data(self, value):
        if self.suppress == "title":
            self.title.append(escape(value))
        elif not self.suppress:
            self.output.append(
                self.css(self.path, value) if self.style else escape(value)
            )


def render_page(files, path="index.html", budget=None, base=""):
    page = StaticPage(files, path, budget or [32 * MiB], base)
    if not files[path].strip():
        raise Blocked(f"{path} is empty.")
    try:
        page.feed(files[path].decode("utf-8-sig"))
        page.close()
    except (ValueError, AssertionError):
        raise Blocked(f"Check the HTML in {path}.")
    return (
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        + "<title>"
        + "".join(page.title)
        + "</title>"
        + "".join(page.output)
    )


def response(files, path="index.html", base=""):
    if path not in files or extension(path) != "html":
        return HttpResponse(status=404)
    result = HttpResponse(render_page(files, path, base=base))
    result["Content-Security-Policy"] = CSP
    result["Referrer-Policy"] = "no-referrer"
    result["X-Frame-Options"] = "SAMEORIGIN"
    result["X-Content-Type-Options"] = "nosniff"
    result["X-Robots-Tag"] = "noindex, nofollow"
    return result
