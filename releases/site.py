"""Public pages and an explicit list of presentation assets."""
from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.http import HttpResponse
from django.shortcuts import render
from django.urls import path
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET

@never_cache
@login_required
@require_GET
def walkthrough(request):
    return render(request, "walkthrough.html")


@never_cache
@require_GET
def overview(request):
    return render(request, "overview.html", {"marketing": True, "samples": True})

@never_cache
@require_GET
def about(request):
    return render(request, "about.html", {"marketing": True})

def asset(name, mime, folder="static"):
    def serve(request):
        response = HttpResponse((settings.ROOT / folder / name).read_bytes(), content_type=mime)
        response["Cache-Control"] = "no-cache"
        return response
    return path("design/" + name, serve)

@never_cache
@login_required
@require_GET
def quick_edit_demo(request):
    sample = settings.ROOT / "design" / "quick-edit" / "index.html"
    return HttpResponse(sample.read_bytes(), content_type="text/html; charset=utf-8")


pages = [
    path("quick-edit/", walkthrough, name="walkthrough"),
    asset("walkthrough.js", "text/javascript"),
    path("design/quick-edit/", quick_edit_demo, name="quick-edit-demo"),
    path("overview/", overview),
    path("about/", about),
    asset("site.css", "text/css"),
    asset("gate.js", "text/javascript"),
    asset("release.css", "text/css"),
    *[asset(f"guides/v{v}-{i}.png", "image/png") for v in (1, 2) for i in range(1,v+2)],
    asset("quick-edit/flyer.js", "text/javascript", "design"),
    asset("quick-edit/flyer.css", "text/css", "design"),
    asset("website.js", "text/javascript"),
    asset("preview.js", "text/javascript"),
    asset("preview.css", "text/css"),
    asset("workspace.png", "image/png"),
    asset("workspace-mobile.png", "image/png"),
]
