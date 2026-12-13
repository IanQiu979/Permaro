import re
import subprocess
import sys

from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.contrib.auth.views import LoginView, LogoutView
from django.db import transaction
from django.db.models import OuterRef, Subquery
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import path
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST

from . import websites as web
from .gate import Blocked, digest, inspect, verify
from .models import Event, Member, Project, Review, User, Version
from .preview import PreviewUnavailable, rasterize
from .profile import photo
from .signer import approve
from .site import overview, pages

ACCESS = {
    "owner": {"rule", "team", "upload", "review", "approve", "publish"},
    "editor": {"upload", "review", "approve", "publish"},
    "reviewer": {"review", "approve"},
    "publisher": {"publish"},
}


def attachment(data, number):
    response = HttpResponse(data, content_type="application/octet-stream")
    response["Content-Disposition"] = f'attachment; filename="release-v{number}.pdf"'
    response["Content-Security-Policy"] = "sandbox; default-src 'none'"
    response["X-Robots-Tag"] = "noindex, nofollow"
    return response


@never_cache
@require_GET
def download(request, token, page="index.html"):
    p = get_object_or_404(Project, token=token, live__gt=0)
    if not p.published or digest(p.published) != p.checksum:
        return HttpResponse(status=503)
    if p.kind == "website":
        try:
            return web.response(
                web.unpack(p.published, p.checksum), page, f"/d/{token}/"
            )
        except Blocked:
            return HttpResponse(status=503)
    if page != "index.html" or request.path != f"/d/{token}/":
        raise Http404
    return attachment(p.published, p.live)


def log(p, user, number, action, result, reason=""):
    return Event.objects.create(
        project=p,
        actor=user.username,
        number=number,
        action=action,
        result=result,
        reason=reason,
        live=p.live,
    )


@never_cache
@login_required
def home(request):
    if request.method == "POST":
        name = request.POST.get("name", "").strip()
        kind = request.POST.get("kind", "pdf")
        if kind not in ("pdf", "website"):
            return HttpResponse("Choose PDF or Website.", status=400)
        if 0 < len(name) <= 80:
            with transaction.atomic():
                p = Project.objects.create(name=name, kind=kind)
                Member.objects.create(user=request.user, project=p, role="owner")
                log(p, request.user, 0, "create", "Created", name)
            return redirect("project", p.pk)
    versions = Version.objects.filter(project_id=OuterRef("project_id")).order_by("-number")
    events = Event.objects.filter(project_id=OuterRef("project_id")).order_by("-pk")
    teams = (
        request.user.member_set.select_related("project")
        .defer("project__published")
        .annotate(
            revision=Subquery(events.values("pk")[:1]),
            newest=Subquery(versions.values("number")[:1]),
            fingerprint=Subquery(versions.values("digest")[:1]),
        )
        .order_by("-id")
    )
    for item in teams:
        item.show_draft = bool(item.newest and "review" in ACCESS[item.role])
    return render(request, "home.html", {"teams": teams})


def membership(user, pk):
    return get_object_or_404(
        Member.objects.select_related("project").defer("project__published"),
        user=user,
        project_id=pk,
    )


@never_cache
@login_required
@require_POST
@transaction.atomic
def delete_project(request, pk):
    member = membership(request.user, pk)
    if member.role != "owner":
        return HttpResponse("Only the project owner can delete this project.", status=403)
    project = member.project
    revision = project.event_set.order_by("-pk").values_list("pk", flat=True).first()
    if not revision or request.POST.get("revision") != str(revision):
        return HttpResponse("Project changed. Reload Projects and check it again before deleting.", status=409)
    if request.POST.get("confirm") != project.name:
        return HttpResponse("Project name did not match. Nothing was deleted.", status=400)
    project.delete()
    return redirect("/")


def latest(p):
    return p.version_set.order_by("-number").defer("data").first()


@transaction.atomic
def preview_snapshot(user, pk, side, number, fingerprint, kind="pdf"):
    member = membership(user, pk)
    project = member.project
    if project.kind != kind:
        raise Http404
    if side == "draft" and "review" in ACCESS[member.role]:
        draft = latest(project)
        if not draft or number <= project.live or number != draft.number:
            raise Http404
        data, expected = draft.data, draft.digest
    elif side == "live" and number == project.live and number > 0:
        data, expected = project.published, project.checksum
    else:
        raise Http404
    if not data or expected != fingerprint or digest(data) != expected:
        raise Http404
    return data


@never_cache
@require_GET
def preview(request, pk, side, number, fingerprint, page):
    if not request.user.is_authenticated:
        return HttpResponse(status=401)
    if not 1 <= page <= 2147483647:
        return HttpResponse(status=404)
    args = (request.user, pk, side, number, fingerprint)
    try:
        data = preview_snapshot(*args)
        # Never hold a database transaction while running an untrusted PDF.
        count, png = rasterize(data, page)
        # Reject in-flight replacement, publication or membership changes.
        preview_snapshot(*args)
    except Http404:
        return HttpResponse(status=404)
    except PreviewUnavailable:
        return HttpResponse(status=503)
    response = HttpResponse(
        png or b"", content_type="image/png", status=200 if png else 204
    )
    response["X-Page-Count"] = str(count)
    response["Cross-Origin-Resource-Policy"] = "same-origin"
    response["Content-Security-Policy"] = "sandbox; default-src 'none'"
    response["X-Content-Type-Options"] = "nosniff"
    return response


@never_cache
@require_GET
def site_frame(request, pk, side, number, fingerprint, page):
    if not request.user.is_authenticated:
        return HttpResponse(status=401)
    args = (request.user, pk, side, number, fingerprint, "website")
    try:
        data = preview_snapshot(*args)
        response = web.response(web.unpack(data, fingerprint), page)
        preview_snapshot(*args)
        return response
    except (Http404, Blocked):
        return HttpResponse("Version changed or unavailable.", status=404)


def site_details(p, v, role, user):
    if p.kind != "website":
        return {}
    info = {"website": True}
    if p.live:
        try:
            files = web.unpack(p.published, p.checksum)
            info["live_files"] = sorted(files)
            if "upload" in ACCESS[role]:
                info["source"] = files["index.html"].decode("utf-8")
        except Blocked:
            info["live_error"] = True
    if v and "review" in ACCESS[role]:
        try:
            info["draft_files"] = sorted(web.unpack(v.data, v.digest))
            info["reviewed"] = v.review_set.filter(
                user=user, digest=v.digest, epoch=p.epoch
            ).exists()
        except Blocked:
            info["draft_error"] = True
    return info


@never_cache
@login_required
@require_GET
@transaction.atomic
def project(request, pk):
    m = membership(request.user, pk)
    p = m.project
    v = latest(p)
    if v and v.number == p.live:
        v = None
    release = p.event_set.filter(number=p.live).order_by("-id")
    notice = request.GET.get("event", "")
    event = (
        p.event_set.filter(actor=request.user.username).order_by("-id").first()
        if re.fullmatch("[0-9]{1,16}", notice)
        else None
    )
    return render(
        request,
        "project.html",
        dict(
            **site_details(p, v, m.role, request.user),
            p=p,
            v=v,
            m=m,
            can=ACCESS[m.role],
            link=request.build_absolute_uri("/d/" + str(p.token) + "/"),
            event=event if event and str(event.id) == notice else None,
            members=p.member_set.select_related("user"),
            events=p.event_set.order_by("-id"),
            approval=release.filter(result="Approved").first() if p.live else None,
            publication=release.filter(result="Published").first() if p.live else None,
        ),
    )


def read_pdf(file):
    if not file or not re.fullmatch(
        r"[\w .()_-]{1,116}\.pdf", file.name, re.IGNORECASE
    ):
        raise Blocked("Choose a PDF with a simple filename up to 120 characters.")
    if file.size > 10 * 1024**2:
        raise Blocked("PDF exceeds 10 MiB.")
    data = file.read()
    if (
        not data.startswith(b"%PDF-")
        or not data.rstrip().endswith(b"%%EOF")
        or subprocess.run(
            [sys.executable, "-I", str(settings.ROOT / "validate.py")],
            input=data,
            timeout=8,
            check=False,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        ).returncode
    ):
        raise Blocked("Choose a readable, unencrypted PDF with at least one page.")
    return data


def change(p, user, action, form, file, n):
    last = latest(p)
    current = last.number if last else 0
    if action == "team":
        role = form.get("role")
        target = User.objects.filter(
            username=form.get("username", "").strip(), is_active=True
        ).first()
        if (
            not target
            or target == user
            or role not in ("editor", "reviewer", "publisher", "remove")
        ):
            raise Blocked("Choose another registered user and a valid role.")
        if role == "remove":
            p.member_set.filter(user=target).delete()
        else:
            Member.objects.update_or_create(
                project=p, user=target, defaults={"role": role}
            )
        return "Updated", f"{target.username} · {role}", None
    if str(p.epoch) != form.get("epoch") or n != current:
        raise Blocked("The rule or version changed. Check the current draft.")
    if action == "rule":
        p.separate = not p.separate
        p.epoch += 1
        p.save(update_fields=["epoch", "separate"])
        if current > p.live:
            Version.objects.filter(pk=last.pk).update(signature=None, reviewer=None)
        return (
            "Updated",
            "Different reviewer required" if p.separate else "Self-approval allowed",
            None,
        )
    if action in ("upload", "save-site", "site-preview"):
        if p.kind == "website":
            if action == "upload":
                files = web.folder(form, file)
            else:
                files = web.edit(p, last, form, preview=action == "site-preview")
                if action == "site-preview":
                    return None, None, web.response(files)
            data = web.pack(files)
            name = (
                "Website · 1 file"
                if len(files) == 1
                else f"Website · {len(files)} files"
            )
        else:
            if action != "upload":
                raise Http404
            data = read_pdf(file)
            name = file.name
        Version.objects.create(
            project=p,
            number=n + 1,
            name=name,
            uploader=user,
            data=data,
            digest=digest(data),
        )
        return "Uploaded", name, None
    if n <= p.live or not last or last.digest != form.get("digest"):
        raise Blocked("Select the current private draft.")
    if action == "review":
        inspect(last)
        Review.objects.get_or_create(
            version=last, user=user, epoch=p.epoch, digest=last.digest
        )
        if p.kind == "website":
            return "Reviewed", "Private website snapshot reviewed.", None
        return "Downloaded", "Private review copy", attachment(last.data, n)
    if action == "approve":
        if last.signature:
            raise Blocked("Already approved.")
        approve(p, last, user)
        return "Approved", "Still private until published.", None
    if action == "publish":
        p.published = verify(p, last)
        p.live, p.checksum = n, last.digest
        p.save(update_fields=["live", "published", "checksum"])
        return "Published", last.name, None
    raise Http404


@never_cache
@login_required
@require_POST
@transaction.atomic
def act(request, pk, action):
    m = membership(request.user, pk)
    p = m.project
    if action in ("save-site", "site-preview") and p.kind != "website":
        raise Http404
    capability = "upload" if action in ("save-site", "site-preview") else action
    if capability not in ACCESS["owner"]:
        raise Http404
    raw = request.POST.get("version", "")
    n = int(raw) if re.fullmatch("[0-9]{1,10}", raw) else -1
    response = None
    # A failed operation rolls back to the savepoint before recording the block.
    try:
        with transaction.atomic():
            if capability not in ACCESS[m.role]:
                raise Blocked("Your role cannot perform this action.")
            if (
                p.kind == "pdf"
                and sum(len(items) for _, items in request.FILES.lists()) > 1
            ):
                raise Blocked("Choose one PDF.")
            upload = (
                request.FILES.getlist("site")
                if p.kind == "website"
                else request.FILES.get("pdf")
            )
            result, reason, response = change(
                p, request.user, action, request.POST, upload, n
            )
    except Blocked as error:
        result, reason = "Blocked", str(error)
    except (ValueError, OSError, subprocess.TimeoutExpired):
        result, reason = (
            "Blocked",
            "Verification unavailable. Check the service and retry.",
        )
    if action == "site-preview":
        return response or HttpResponse(reason, status=400, content_type="text/plain")
    number = n + 1 if result == "Uploaded" else max(0, n)
    event = log(p, request.user, number, action, result, reason)
    return response or redirect(f"/p/{pk}/?event={event.pk}")


@never_cache
def index(request):
    if request.method == "GET" and not request.user.is_authenticated:
        return overview(request)
    return home(request)


urlpatterns = [
    *pages,
    path("", index),
    path("login/", LoginView.as_view(template_name="login.html")),
    path("logout/", LogoutView.as_view()),
    path("account/photo/", photo, name="profile-photo"),
    path("p/<int:pk>/", project, name="project"),
    path("p/<int:pk>/delete/", delete_project, name="delete-project"),
    path(
        "p/<int:pk>/preview/<str:side>/<int:number>/<str:fingerprint>/<int:page>.png",
        preview,
        name="preview",
    ),
    path(
        "p/<int:pk>/site/<str:side>/<int:number>/<str:fingerprint>/<path:page>",
        site_frame,
        name="site-frame",
    ),
    path("p/<int:pk>/<str:action>/", act),
    path("d/<uuid:token>/<path:page>", download),
    path("d/<uuid:token>/", download),
    path(
        "style.css",
        lambda r: HttpResponse(
            (settings.ROOT / "static/style.css").read_bytes(), content_type="text/css"
        ),
    ),
]
