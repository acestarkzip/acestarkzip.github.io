#!/usr/bin/env python3
"""Create compact, social-platform-friendly Open Graph image variants."""

from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "images" / "og-image.png"
OUTPUT_DIR = ROOT / "images" / "optimized"
JPEG_OUTPUT = OUTPUT_DIR / "og-image-1200.jpg"
WEBP_OUTPUT = OUTPUT_DIR / "og-image-1200.webp"
TARGET_SIZE = (1200, 627)
BACKGROUND = (8, 11, 9)


def load_rgb(path: Path) -> Image.Image:
    with Image.open(path) as original:
        image = ImageOps.exif_transpose(original)
        if "A" in image.getbands() or "transparency" in image.info:
            rgba = image.convert("RGBA")
            background = Image.new("RGBA", rgba.size, BACKGROUND + (255,))
            background.alpha_composite(rgba)
            return background.convert("RGB")
        return image.convert("RGB")


def main() -> None:
    if not SOURCE.is_file():
        raise FileNotFoundError(f"Source OG image not found: {SOURCE}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    source_bytes = SOURCE.stat().st_size
    image = load_rgb(SOURCE)
    original_size = image.size
    resized = ImageOps.fit(
        image,
        TARGET_SIZE,
        method=Image.Resampling.LANCZOS,
        centering=(0.5, 0.5),
    )

    resized.save(
        JPEG_OUTPUT,
        format="JPEG",
        quality=88,
        optimize=True,
        progressive=True,
        subsampling=0,
    )
    resized.save(
        WEBP_OUTPUT,
        format="WEBP",
        quality=84,
        method=6,
    )

    jpeg_bytes = JPEG_OUTPUT.stat().st_size
    webp_bytes = WEBP_OUTPUT.stat().st_size
    if jpeg_bytes >= source_bytes:
        raise RuntimeError(
            f"JPEG optimization did not reduce size: {jpeg_bytes} >= {source_bytes}"
        )

    print(f"Source: {SOURCE} ({original_size[0]}x{original_size[1]}, {source_bytes:,} bytes)")
    print(f"JPEG:   {JPEG_OUTPUT} ({TARGET_SIZE[0]}x{TARGET_SIZE[1]}, {jpeg_bytes:,} bytes)")
    print(f"WebP:   {WEBP_OUTPUT} ({TARGET_SIZE[0]}x{TARGET_SIZE[1]}, {webp_bytes:,} bytes)")
    print(f"JPEG reduction: {(1 - jpeg_bytes / source_bytes) * 100:.1f}%")


if __name__ == "__main__":
    main()
