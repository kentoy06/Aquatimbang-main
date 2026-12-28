"""
Small copies (thumbnails) of the fish photos.

NOTE (speed): the tables, pickers and the public price board show a fish
photo at only 28-64 pixels, but the full photo is often a 300-500 KB PNG
screenshot. The server has a single worker, so every full photo it sends
makes the other requests wait. A thumbnail is the same picture made small:

    longest side = THUMB_SIZE (128 px): sharp at 64 px on HD screens (2 x 64)
    format       = WebP, quality 80 (JPEG if WebP is not available)
    result       = about 2-5 KB instead of 170-460 KB (about 100x smaller)

The whole fish stays visible (the picture is shrunk to fit, not cropped),
the same way the table shows it. The original photo is never changed; the
fish profile still shows it in full.

A thumbnail is made the first time it is asked for and saved next to the
photos (species/thumbs/), so it is made only once. Its file name includes a
fingerprint of the photo (file name + size), so a new photo gets a new
thumbnail. `python manage.py make_fish_thumbnails` makes them all at once.
"""

import hashlib
from io import BytesIO

from django.core.files.base import ContentFile

THUMB_SIZE = 128
THUMB_DIR = "species/thumbs"


def _fingerprint(photo):
    """Short code that changes whenever the photo file changes."""
    return hashlib.sha1(f"{photo.name}|{photo.size}".encode()).hexdigest()[:12]


def thumbnail_name(fish):
    """Where the thumbnail of this fish's current photo is saved."""
    return f"{THUMB_DIR}/{fish.pk}-{_fingerprint(fish.photo)}"


def make_thumbnail_bytes(source):
    """
    Shrink a picture to fit THUMB_SIZE x THUMB_SIZE.
    Returns (bytes, extension, content type).
    """
    from PIL import Image, ImageOps
    with Image.open(source) as image:
        image = ImageOps.exif_transpose(image)  # phone photos keep the right way up
        if image.mode in ("RGBA", "LA", "P"):
            # Transparent parts become white, like the white tile behind the photo.
            image = image.convert("RGBA")
            background = Image.new("RGB", image.size, (255, 255, 255))
            background.paste(image, mask=image.getchannel("A"))
            image = background
        else:
            image = image.convert("RGB")
        small = ImageOps.contain(image, (THUMB_SIZE, THUMB_SIZE), Image.LANCZOS)
        out = BytesIO()
        try:
            small.save(out, "WEBP", quality=80, method=4)
            return out.getvalue(), "webp", "image/webp"
        except (OSError, KeyError, ValueError):
            out = BytesIO()
            small.save(out, "JPEG", quality=82, optimize=True)
            return out.getvalue(), "jpg", "image/jpeg"


def get_thumbnail(fish):
    """
    (saved file name, content type) of this fish's thumbnail, made now if it
    does not exist yet. Raises an error when the photo cannot be read; the
    caller then sends the full photo instead.
    """
    storage = fish.photo.storage
    base = thumbnail_name(fish)
    for ext, kind in (("webp", "image/webp"), ("jpg", "image/jpeg")):
        if storage.exists(f"{base}.{ext}"):
            return f"{base}.{ext}", kind
    with fish.photo.open("rb") as source:
        data, ext, kind = make_thumbnail_bytes(source)
    _remove_old_thumbnails(storage, fish.pk)
    name = storage.save(f"{base}.{ext}", ContentFile(data))
    return name, kind


def _remove_old_thumbnails(storage, fish_id):
    """Delete thumbnails of this fish's earlier photos."""
    try:
        _, files = storage.listdir(THUMB_DIR)
    except (FileNotFoundError, NotADirectoryError, OSError):
        return
    for file_name in files:
        if file_name.startswith(f"{fish_id}-"):
            try:
                storage.delete(f"{THUMB_DIR}/{file_name}")
            except OSError:
                pass
