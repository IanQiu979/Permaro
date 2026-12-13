import base64
import io

from django.contrib.auth.decorators import login_required
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_POST
from PIL import Image

from .models import ProfilePhoto


@never_cache
@login_required
@require_POST
def photo(request):
    if request.content_type != "application/octet-stream":
        return JsonResponse({"error": "Expected profile pixels."}, status=415)
    # Accept only fixed-size RGBA pixels. No original files, metadata or image
    # decoders reach the app server.
    size = (192, 192)
    length = 4 * size[0] * size[1]
    pixels = request.read(length + 1)
    if pixels == b"remove":
        ProfilePhoto.objects.filter(user=request.user).delete()
        return JsonResponse({"photo": ""})
    if len(pixels) != length:
        return JsonResponse({"error": "Invalid photo size."}, status=400)
    buffer = io.BytesIO()
    Image.frombytes("RGBA", size, pixels).save(buffer, "PNG")
    png = base64.b64encode(buffer.getvalue()).decode("ascii")
    ProfilePhoto.objects.update_or_create(
        user=request.user, defaults={"png_base64": png}
    )
    return JsonResponse({"photo": png})
