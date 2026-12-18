"""Validate an upload and prepare a copy for the vision model."""

import io
from dataclasses import dataclass

from PIL import Image, ImageOps

from app.core.errors import AppError

ALLOWED_FORMATS = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}
MAX_PIXELS = 50_000_000
MIN_SIDE = 64
MODEL_MAX_SIDE = 1568


@dataclass(frozen=True)
class PreparedImage:
    original: bytes
    original_extension: str
    # Upright, resized JPEG without camera metadata such as GPS position.
    jpeg: bytes


def prepare_image(data: bytes, max_bytes: int) -> PreparedImage:
    if not data:
        raise AppError(422, "empty_image", "The image file is empty. Choose another photo.")
    if len(data) > max_bytes:
        raise AppError(413, "image_too_large", f"The image is over {max_bytes // (1024 * 1024)} MB.")
    try:
        with Image.open(io.BytesIO(data), formats=list(ALLOWED_FORMATS)) as image:
            if image.width * image.height > MAX_PIXELS:
                raise AppError(413, "image_too_large", "The image has too many pixels. Use a smaller one.")
            if min(image.size) < MIN_SIDE:
                raise AppError(422, "image_too_small", "The image is too small to identify anything in it.")
            extension = ALLOWED_FORMATS[image.format]
            upright = ImageOps.exif_transpose(image).convert("RGBA")
    except AppError:
        raise
    except Exception as exc:
        raise AppError(
            415, "unsupported_image", "This file could not be read as a JPEG, PNG or WEBP image."
        ) from exc

    # Transparent product cut-outs would otherwise turn black in a JPEG.
    flat = Image.new("RGB", upright.size, "white")
    flat.paste(upright, mask=upright.getchannel("A"))
    flat.thumbnail((MODEL_MAX_SIDE, MODEL_MAX_SIDE))
    output = io.BytesIO()
    flat.save(output, "JPEG", quality=90)
    return PreparedImage(original=data, original_extension=extension, jpeg=output.getvalue())
