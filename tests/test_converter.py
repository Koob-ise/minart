"""Unit tests for image conversion, dithering, and alpha transparency."""

import pytest
import numpy as np
from PIL import Image

from core.converter import ImageConverter, load_image_any_format
from core.palette import ITEMS_BY_NAME


def test_converter_nearest_dither():
    # Create simple 4x4 test image with distinct colored quadrants:
    # Top-left: Orange (should match copper or pyratite)
    # Top-right: Blue (should match titanium)
    # Bottom-left: Pink (should match thorium)
    # Bottom-right: Dark gray (should match coal or silicon)
    img = Image.new("RGBA", (4, 4))
    pixels = img.load()
    for y in range(4):
        for x in range(4):
            if x < 2 and y < 2:
                pixels[x, y] = (220, 160, 110, 255)  # Orange / copper-like
            elif x >= 2 and y < 2:
                pixels[x, y] = (140, 160, 230, 255)  # Blue / titanium-like
            elif x < 2 and y >= 2:
                pixels[x, y] = (250, 160, 200, 255)  # Pink / thorium-like
            else:
                pixels[x, y] = (35, 35, 35, 255)     # Dark gray / coal-like

    conv = ImageConverter(palette_category="all")
    result = conv.convert(img, target_width=4, target_height=4, dither_algorithm="none")

    assert result.width == 4
    assert result.height == 4
    assert result.total_blocks == 16
    assert result.total_air == 0

    # Top-left in image is row 0, col 0
    assert result.pixel_grid[0][0] in ("copper", "sand", "phase-fabric")
    # Top-right is row 0, col 3
    assert result.pixel_grid[0][3] in ("titanium", "graphite")
    # Bottom-left is row 3, col 0
    assert result.pixel_grid[3][0] in ("thorium", "blast-compound")
    # Bottom-right is row 3, col 3
    assert result.pixel_grid[3][3] in ("coal", "silicon")


def test_converter_transparency_air():
    # 2x2 image: 1 opaque pixel, 3 transparent pixels
    img = Image.new("RGBA", (2, 2), (0, 0, 0, 0))
    pixels = img.load()
    pixels[0, 0] = (217, 157, 115, 255)  # Copper at top-left

    conv = ImageConverter(palette_category="serpulo")
    result = conv.convert(img, target_width=2, target_height=2, alpha_mode="air", alpha_threshold=128)

    assert result.total_blocks == 1
    assert result.total_air == 3
    # Schematic coordinate for top-left (y=0 in image) is y = 2 - 1 - 0 = 1 in Mindustry
    assert len(result.schematic.blocks) == 1
    b = result.schematic.blocks[0]
    assert b.x == 0
    assert b.y == 1
    assert b.item_name == "copper"


def test_converter_all_dithering_algorithms():
    img = Image.new("RGBA", (8, 8), (100, 150, 200, 255))
    conv = ImageConverter()

    for algo in ["none", "floyd_steinberg", "atkinson", "bayer4", "bayer8"]:
        res = conv.convert(img, target_width=8, target_height=8, dither_algorithm=algo)
        assert res.total_blocks == 64
        # Verify valid msch can be generated
        msch_bytes = res.schematic.to_msch_bytes()
        assert len(msch_bytes) > 20
        b64 = res.schematic.to_base64()
        assert len(b64) > 20


def test_converter_illuminator_mode():
    img = Image.new("RGBA", (2, 2))
    img.putpixel((0, 0), (255, 100, 50, 255))
    img.putpixel((1, 0), (50, 150, 250, 255))
    img.putpixel((0, 1), (0, 0, 0, 0))  # transparent
    img.putpixel((1, 1), (10, 200, 30, 255))

    conv = ImageConverter(block_type="illuminator")
    res = conv.convert(img, target_width=2, target_height=2, alpha_mode="air")

    assert res.total_blocks == 3
    assert res.total_air == 1
    assert len(res.schematic.blocks) == 3
    assert res.schematic.blocks[0].block_type == "illuminator"
    # First block corresponds to image (0, 0) -> mindustry y = 2 - 1 - 0 = 1
    b0 = res.schematic.blocks[0]
    assert b0.x == 0
    assert b0.y == 1
    assert b0.color_rgba == (255, 100, 50, 255)


def test_converter_canvas_mode():
    img = Image.new("RGBA", (24, 24), (200, 90, 160, 255))
    conv = ImageConverter(block_type="canvas")
    res = conv.convert(img, target_width=24, target_height=24, dither_algorithm="floyd_steinberg")

    assert res.width == 24
    assert res.height == 24
    # 24x24 pixels in 12x12 canvases = 2x2 = 4 canvas blocks
    assert res.total_blocks == 4
    assert res.schematic.width == 4  # 2 blocks * 2 tiles
    assert res.schematic.height == 4
    assert len(res.schematic.blocks) == 4
    assert all(b.block_type == "canvas" for b in res.schematic.blocks)
    assert all(len(b.canvas_data) == 54 for b in res.schematic.blocks)

    # MSCH binary serialization
    msch_bytes = res.schematic.to_msch_bytes()
    assert msch_bytes.startswith(b"msch\x01")
    b64 = res.schematic.to_base64()
    assert len(b64) > 50


def test_converter_large_canvas_mode():
    img = Image.new("RGBA", (48, 48), (70, 40, 60, 255))
    conv = ImageConverter(block_type="large-canvas")
    res = conv.convert(img, target_width=48, target_height=48, dither_algorithm="none")

    assert res.width == 48
    assert res.height == 48
    # 48x48 pixels in 24x24 large canvases = 2x2 = 4 blocks
    assert res.total_blocks == 4
    assert res.schematic.width == 6  # 2 blocks * 3 tiles
    assert res.schematic.height == 6
    assert len(res.schematic.blocks) == 4
    assert all(b.block_type == "large-canvas" for b in res.schematic.blocks)
    assert all(len(b.canvas_data) == 288 for b in res.schematic.blocks)


    code = res.schematic.to_schemacode()
    assert "@large-canvas at (" in code
    assert "# canvas data (288 bytes)" in code


