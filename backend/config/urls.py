from django.conf import settings
from django.http import FileResponse, Http404
from django.urls import include, path, re_path


def spa(request, *args, **kwargs):
    """Serve the React app's index.html for client-side routes (/app, /pricing, ...).

    WhiteNoise answers real files from the build first; anything else that is not
    the API falls through to here and the browser router takes over.
    """
    index = settings.FRONTEND_DIST / "index.html"
    if not index.is_file():
        raise Http404("Frontend build not found.")
    return FileResponse(index.open("rb"), content_type="text/html")


urlpatterns = [
    path("api/", include("routing.urls")),
    re_path(r"^(?!api/).*$", spa),
]
