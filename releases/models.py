import uuid

from django.contrib.auth.models import User
from django.db import models as m


class Project(m.Model):
    kind = m.CharField(
        max_length=8, choices=[("pdf", "PDF"), ("website", "Website")], default="pdf"
    )
    name = m.CharField(max_length=80)
    token = m.UUIDField(default=uuid.uuid4, unique=True)
    separate = m.BooleanField(default=False)
    epoch = m.PositiveIntegerField(default=1)
    live = m.PositiveIntegerField(default=0)
    published = m.BinaryField(null=True)
    checksum = m.CharField(max_length=64, blank=True)


class Member(m.Model):
    project = m.ForeignKey(Project, on_delete=m.CASCADE)
    user = m.ForeignKey(User, on_delete=m.PROTECT)
    role = m.CharField(max_length=12)

    class Meta:
        unique_together = ("project", "user")


class Version(m.Model):
    project = m.ForeignKey(Project, on_delete=m.CASCADE)
    number = m.PositiveIntegerField()
    name = m.CharField(max_length=120)
    data = m.BinaryField()
    digest = m.CharField(max_length=64)
    uploader = m.ForeignKey(User, on_delete=m.PROTECT)
    reviewer = m.ForeignKey(User, on_delete=m.PROTECT, null=True, related_name="+")
    signature = m.BinaryField(null=True)

    class Meta:
        unique_together = ("project", "number")


class Review(m.Model):
    version = m.ForeignKey(Version, on_delete=m.CASCADE)
    user = m.ForeignKey(User, on_delete=m.CASCADE)
    digest = m.CharField(max_length=64)
    epoch = m.PositiveIntegerField()


class Event(m.Model):
    project = m.ForeignKey(Project, on_delete=m.CASCADE)
    actor = m.CharField(max_length=150)
    at = m.DateTimeField(auto_now_add=True)
    number = m.PositiveIntegerField()
    action = m.CharField(max_length=20)
    result = m.CharField(max_length=20)
    reason = m.TextField()
    live = m.PositiveIntegerField()


class ProfilePhoto(m.Model):
    user = m.OneToOneField(User, on_delete=m.CASCADE, related_name="profile_photo")
    png_base64 = m.TextField()
