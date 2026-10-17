"""Unit and integration tests for Mindustry Logic Display & Processor Art."""

import io
import pytest
import numpy as np
from PIL import Image

from core.schematic import (
    MindustrySchematic,
    SchematicBlock,
    build_processor_config,
    parse_processor_config,
)
from core.logic_art import (
    greedy_rect_mesh,
    generate_display_mlog,
    build_processor_display_schematic,
)
from core.converter import ImageConverter
from fastapi.testclient import TestClient
from app import app


client = TestClient(app)


def test_processor_config_roundtrip():
    """Test compressing and decompressing processor bytecode & links."""
    mlog = "draw clear 255 0 0 0 0 0\ndrawflush display1\nstop\n"
    links = [("display1", 3, 0), ("message1", 1, -1)]

    compressed = build_processor_config(mlog, links)
    assert len(compressed) > 0

    ver, code, parsed_links = parse_processor_config(compressed)
    assert ver == 1
    assert code == mlog
    assert parsed_links == links


def test_greedy_rect_mesh():
    """Test 2D greedy rectangle meshing."""
    # 4x4 grid with a 2x3 block of color 1, and background -1
    grid = np.full((4, 4), -1, dtype=int)
    grid[1:3, 1:4] = 1  # 2 rows, 3 cols

    rects = greedy_rect_mesh(grid)
    assert len(rects) == 1
    x, y, w, h, cid = rects[0]
    assert x == 1
    assert y == 1
    assert w == 3
    assert h == 2
    assert cid == 1


def test_generate_display_mlog():
    """Test mlog draw instructions generation."""
    # Simple 2x2 color grid: 3 copper, 1 lead
    grid = [
        ["#d99d73", "#d99d73"],
        ["#d99d73", "#8c7fa9"],
    ]
    instructions, stats = generate_display_mlog(grid, display_size=80)
    assert len(instructions) >= 3
    # Instructions should use draw color and draw rect without draw clear or stop
    assert not any(i.startswith("draw clear") for i in instructions)
    assert "stop" not in instructions
    # Should end with drawflush display1 for smooth infinite loop
    assert instructions[-1] == "drawflush display1"
    assert stats["display_size"] == 80


def test_build_processor_display_schematic():
    """Test building MindustrySchematic with logic display and linked processor."""
    grid = [
        ["#ffffff" for _ in range(16)]
        for _ in range(16)
    ]
    # Put a contrasting dot
    grid[5][5] = "#000000"

    schem = build_processor_display_schematic(grid, display_type="logic-display")
    assert schem.width >= 3
    assert schem.height >= 3
    assert any(b.block_type == "logic-display" for b in schem.blocks)
    proc_blocks = [b for b in schem.blocks if b.block_type == "micro-processor"]
    assert len(proc_blocks) >= 1
    for p in proc_blocks:
        assert p.processor_code is not None
        assert p.processor_links is not None
        assert any(link[0] == "display1" for link in p.processor_links)
        for name, dx, dy in p.processor_links:
            if name == "display1":
                assert (dx**2 + dy**2)**0.5 <= 4.0, "Link distance too far!"

    # Test serialization to .msch and back
    msch_data = schem.to_msch_bytes()
    assert msch_data.startswith(b"msch\x01")
    parsed = MindustrySchematic.from_msch_bytes(msch_data)
    assert len(parsed.blocks) == len(schem.blocks)
    parsed_procs = [b for b in parsed.blocks if b.block_type == "micro-processor"]
    assert len(parsed_procs) >= 1
    assert parsed_procs[0].processor_code is not None
    assert "drawflush display1" in parsed_procs[0].processor_code


def test_image_converter_display_micro():
    """Test converting an image using display-micro block type."""
    img = Image.new("RGBA", (20, 20), (255, 100, 50, 255))
    conv = ImageConverter(block_type="display-micro")
    res = conv.convert(img, target_width=20, target_height=20)

    assert res.mlog_code is not None
    assert res.instruction_count > 0
    assert "drawflush display1" in res.mlog_code
    assert res.schematic.width >= 3
    assert any(b.block_type == "logic-display" for b in res.schematic.blocks)


def test_api_convert_display_micro():
    """Test /api/convert endpoint with display-micro block type."""
    import base64
    img = Image.new("RGBA", (10, 10), (0, 128, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64_str = base64.b64encode(buf.getvalue()).decode("ascii")

    resp = client.post("/api/convert", json={
        "image_base64": b64_str,
        "width": 10,
        "height": 10,
        "block_type": "display-micro"
    })
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert data["mlog"] is not None
    assert "drawflush display1" in data["mlog"]
    assert data["instructions_count"] > 0
    assert len(data["schematic_base64"]) > 0


def test_drawflush_interval():
    """Verify that drawflush display1 is called approximately every 200 instructions."""
    # Create a 30x30 checkerboard grid to produce hundreds of separate rectangles
    grid = [
        ["#ff0000" if (x + y) % 2 == 0 else "#00ff00" for x in range(30)]
        for y in range(30)
    ]
    instructions, stats = generate_display_mlog(grid, display_size=80, flush_interval=200)
    flush_count = sum(1 for line in instructions if line == "drawflush display1")
    # For ~450 rectangles, flush should be emitted at least twice
    assert flush_count >= 2

    # Check distance between flushes doesn't exceed 205 instructions
    flush_indices = [i for i, line in enumerate(instructions) if line == "drawflush display1"]
    for i in range(len(flush_indices) - 1):
        gap = flush_indices[i + 1] - flush_indices[i]
        assert gap <= 210, f"Gap between drawflush was {gap}, expected <= 210"


def test_multi_display_schematic():
    """Test generating a multi-display video wall (2x2 grid) with processors."""
    grid = [["#ffffff" for _ in range(160)] for _ in range(160)]
    grid[40][40] = "#ff0000"
    grid[120][120] = "#00ff00"

    schem = build_processor_display_schematic(
        grid,
        display_type="logic-display",
        grid_cols=2,
        grid_rows=2,
    )
    # Check that we have 4 displays
    displays = [b for b in schem.blocks if b.block_type == "logic-display"]
    assert len(displays) == 4

    # micro-processor is used
    processors = [b for b in schem.blocks if b.block_type == "micro-processor"]
    assert len(processors) >= 4

    # Verify all processors have valid bytecode and links within 5 tiles
    for proc in processors:
        assert proc.processor_code is not None
        assert any(link[0] == "display1" for link in proc.processor_links)
        for name, dx, dy in proc.processor_links:
            if name == "display1":
                dist = (dx**2 + dy**2)**0.5
                assert dist <= 5.0, f"Processor link distance {dist:.2f} is too far (expected <= 5.0)"

    # Verify MSCH serialization roundtrip
    msch_bytes = schem.to_msch_bytes()
    assert msch_bytes.startswith(b"msch\x01")
    parsed = MindustrySchematic.from_msch_bytes(msch_bytes)
    assert len(parsed.blocks) == len(schem.blocks)


def test_multi_canvas_conversion():
    """Test converting an image across a 2x3 grid of canvases."""
    img = Image.new("RGBA", (24, 36), (100, 150, 200, 255))
    conv = ImageConverter(block_type="canvas")
    res = conv.convert(img, grid_cols=2, grid_rows=3)

    assert res.schematic.width == 4   # 2 cols * 2 tiles
    assert res.schematic.height == 6  # 3 rows * 2 tiles
    assert len(res.schematic.blocks) == 6  # 2 * 3 = 6 canvas blocks
    for b in res.schematic.blocks:
        assert b.block_type == "canvas"
        assert b.canvas_data is not None
        assert len(b.canvas_data) == 54  # 12x12 pixels * 3 bits/pixel = 432 bits = 54 bytes


def test_four_displays_api_conversion():
    """Test converting an image with 4 displays (2x2 grid) via API."""
    import base64
    img = Image.new("RGBA", (40, 40), (255, 0, 0, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64_str = base64.b64encode(buf.getvalue()).decode("ascii")

    resp = client.post("/api/convert", json={
        "image_base64": b64_str,
        "width": 160,
        "height": 160,
        "grid_cols": 2,
        "grid_rows": 2,
        "block_type": "display-micro"
    })
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True

    # Parse schematic base64 and verify 4 displays
    schem = MindustrySchematic.from_base64(data["schematic_base64"])
    displays = [b for b in schem.blocks if b.block_type == "logic-display"]
    assert len(displays) == 4, f"Expected 4 displays, got {len(displays)}"
    processors = [b for b in schem.blocks if b.block_type == "micro-processor"]
    assert len(processors) >= 4, f"Expected >= 4 processors, got {len(processors)}"


def test_display_dimension_fallback_selection():
    """Test when user passes width=2, height=2 (intending 2x2 displays)."""
    img = Image.new("RGBA", (40, 40), (0, 255, 100, 255))
    conv = ImageConverter(block_type="display-micro")
    res = conv.convert(img, target_width=2, target_height=2, grid_cols=1, grid_rows=1)
    displays = [b for b in res.schematic.blocks if b.block_type == "logic-display"]
    assert len(displays) == 4, f"Expected fallback to 4 displays (2x2), got {len(displays)}"


