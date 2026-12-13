from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from django.conf import settings

from .gate import Blocked, inspect, manifest


def approve(p, v, user):
    if p.separate and v.uploader_id == user.pk:
        raise Blocked("The uploader cannot approve under this rule.")
    inspect(v)
    if not v.review_set.filter(user=user, digest=v.digest, epoch=p.epoch).exists():
        if p.kind == "website":
            raise Blocked("Review this website and mark it as reviewed first.")
        raise Blocked("Download this version for review under the current rule first.")
    v.reviewer = user
    key = Ed25519PrivateKey.from_private_bytes(
        (settings.DATA / "sign.key").read_bytes()
    )
    v.signature = key.sign(manifest(p, v))
    v.save(update_fields=["signature", "reviewer"])
