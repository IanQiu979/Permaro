from pathlib import Path
import os

ROOT = Path(__file__).resolve().parent
DATA = ROOT / ".local" / ("test" if os.getenv("PERMARO_TEST") else "private")
DATA.mkdir(mode=0o700, exist_ok=True)
SECRET_KEY = (DATA / "session.key").read_text()
ALLOWED_HOSTS = ["127.0.0.1"]
ROOT_URLCONF = "releases.views"
INSTALLED_APPS = [
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "releases",
]
MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]
TEMPLATES = [
    dict(
        BACKEND="django.template.backends.django.DjangoTemplates",
        DIRS=[ROOT / "templates"],
        OPTIONS={"context_processors": ["django.template.context_processors.request"]},
    )
]
DATABASES = {
    "default": dict(
        ENGINE="django.db.backends.sqlite3",
        NAME=DATA / "beta.sqlite3",
        OPTIONS=dict(
            transaction_mode="IMMEDIATE",
            timeout=10,
            init_command="PRAGMA synchronous=FULL;",
        ),
    )
}
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
LOGIN_URL = "/login/"
LOGIN_REDIRECT_URL = "/"
LOGOUT_REDIRECT_URL = "/login/"
TIME_ZONE = "Asia/Bangkok"
USE_TZ = True
SESSION_COOKIE_NAME = "permaro_session"
CSRF_COOKIE_NAME = "permaro_csrf"
SESSION_COOKIE_AGE = 8 * 3600
SESSION_COOKIE_SAMESITE = "Strict"
FILE_UPLOAD_TEMP_DIR = str(DATA)
DATA_UPLOAD_MAX_NUMBER_FILES = 128
AUTH_PASSWORD_VALIDATORS = [
    dict(NAME="django.contrib.auth.password_validation." + name)
    for name in (
        "UserAttributeSimilarityValidator",
        "MinimumLengthValidator",
        "CommonPasswordValidator",
        "NumericPasswordValidator",
    )
]

# Future TLS-terminating proxy only. The application socket stays on loopback.
if os.getenv("PERMARO_HTTPS_HOST"):
    ALLOWED_HOSTS = [os.environ["PERMARO_HTTPS_HOST"]]
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = 3600
