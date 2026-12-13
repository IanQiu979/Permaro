"""Versioned adaptation of the v3 snapshot gate."""

import hashlib
import json

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from django.conf import settings


class Blocked(Exception):
    pass


def digest(data):
    return hashlib.sha256(data).hexdigest()


def inspect(v):
    if digest(v.data) != v.digest:
        raise Blocked(
            "Website files changed since upload. Restore the reviewed snapshot or upload and review again."
            if v.project.kind == "website"
            else "PDF changed since upload. Upload a fresh copy."
        )


def manifest(p, v):
    return json.dumps(
        [
            1,
            p.kind,
            p.token.hex,
            v.number,
            v.name,
            v.digest,
            v.uploader_id,
            v.reviewer_id,
            p.separate,
            p.epoch,
        ],
        separators=(",", ":"),
    ).encode()


def verify(p, v):
    if not v.signature or not v.reviewer_id:
        raise Blocked("This version needs approval.")
    if p.separate and v.uploader_id == v.reviewer_id:
        raise Blocked("A different reviewer is required.")
    key = Ed25519PublicKey.from_public_bytes(
        (settings.DATA / "verify.key").read_bytes()
    )
    try:
        key.verify(v.signature, manifest(p, v))
    except InvalidSignature:
        raise Blocked("Approval signature does not match this release.")
    inspect(v)
    return v.data
