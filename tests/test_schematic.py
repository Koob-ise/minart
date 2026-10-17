"""Unit tests for Mindustry schematic encoder/decoder and Schemacode generation."""

import pytest
import io
from core.palette import ITEMS_BY_NAME
from core.schematic import (
    MindustrySchematic,
    SchematicBlock,
    pack_position,
    unpack_position,
)


def test_pack_unpack_position():
    test_cases = [
        (0, 0),
        (1, 0),
        (0, 1),
        (127, 127),
        (-1, 0),
        (0, -1),
        (-5, -10),
    ]
    for x, y in test_cases:
        packed = pack_position(x, y)
        ux, uy = unpack_position(packed)
        assert (ux, uy) == (x, y), f"Expected ({x}, {y}), got ({ux}, {uy})"


def test_schematic_msch_roundtrip():
    # Build schematic with multiple sorters
    blocks = [
        SchematicBlock(x=0, y=0, block_type="sorter", item_name="copper"),
        SchematicBlock(x=1, y=0, block_type="sorter", item_name="lead"),
        SchematicBlock(x=0, y=1, block_type="sorter", item_name="coal"),
        SchematicBlock(x=1, y=1, block_type="sorter", item_name="titanium"),
        SchematicBlock(x=2, y=1, block_type="inverted-sorter", item_name="thorium"),
    ]
    sch = MindustrySchematic(
        width=3,
        height=2,
        name="Test Art",
        description="A unit test schematic",
        blocks=blocks
    )

    # Serialize to MSCH bytes
    msch_bytes = sch.to_msch_bytes()
    assert msch_bytes.startswith(b"msch\x01")

    # Deserialize back
    recovered = MindustrySchematic.from_msch_bytes(msch_bytes)
    assert recovered.width == 3
    assert recovered.height == 2
    assert recovered.name == "Test Art"
    assert recovered.description == "A unit test schematic"
    assert len(recovered.blocks) == 5

    # Check block coordinates and items
    recovered_map = {(b.x, b.y): (b.block_type, b.item_name) for b in recovered.blocks}
    assert recovered_map[(0, 0)] == ("sorter", "copper")
    assert recovered_map[(1, 0)] == ("sorter", "lead")
    assert recovered_map[(0, 1)] == ("sorter", "coal")
    assert recovered_map[(1, 1)] == ("sorter", "titanium")
    assert recovered_map[(2, 1)] == ("inverted-sorter", "thorium")


def test_schematic_base64_roundtrip():
    blocks = [
        SchematicBlock(x=0, y=0, block_type="sorter", item_name="silicon"),
        SchematicBlock(x=1, y=0, block_type="sorter", item_name="surge-alloy"),
    ]
    sch = MindustrySchematic(width=2, height=1, name="B64 Test", blocks=blocks)

    b64 = sch.to_base64()
    assert isinstance(b64, str)
    assert len(b64) > 10

    recovered = MindustrySchematic.from_base64(b64)
    assert recovered.width == 2
    assert recovered.height == 1
    assert len(recovered.blocks) == 2
    assert recovered.blocks[0].item_name == "silicon"
    assert recovered.blocks[1].item_name == "surge-alloy"


def test_schemacode_generation():
    blocks = [
        SchematicBlock(x=0, y=0, block_type="sorter", item_name="copper"),
        SchematicBlock(x=1, y=1, block_type="sorter", item_name="graphite"),
    ]
    sch = MindustrySchematic(width=2, height=2, name="Schemacode Test", blocks=blocks)
    code = sch.to_schemacode()

    assert "schematic" in code
    assert "end" in code
    assert 'name = "Schemacode Test"' in code
    assert "@sorter at (  0,   0) item @copper" in code
    assert "@sorter at (  1,   1) item @graphite" in code


def test_illuminator_schematic_roundtrip():
    blocks = [
        SchematicBlock(x=0, y=0, block_type="illuminator", color_rgba=(255, 0, 128, 255)),
        SchematicBlock(x=1, y=0, block_type="illuminator", color_rgba=(0, 255, 64, 255)),
    ]
    sch = MindustrySchematic(width=2, height=1, name="Light Test", blocks=blocks)

    msch_bytes = sch.to_msch_bytes()
    assert msch_bytes.startswith(b"msch\x01")

    recovered = MindustrySchematic.from_msch_bytes(msch_bytes)
    assert recovered.width == 2
    assert recovered.height == 1
    assert len(recovered.blocks) == 2
    assert recovered.blocks[0].block_type == "illuminator"
    assert recovered.blocks[0].color_rgba == (255, 0, 128, 255)
    assert recovered.blocks[1].color_rgba == (0, 255, 64, 255)

    code = sch.to_schemacode()
    assert "@illuminator at (  0,   0) color rgba(255, 0, 128, 255)" in code
    assert "@illuminator at (  1,   0) color rgba(0, 255, 64, 255)" in code


def test_canvas_packing_and_schematic_roundtrip():
    from core.schematic import pack_canvas_data, unpack_canvas_data
    # 1. Test 12x12 canvas (8 colors -> 3 bits per pixel, 54 bytes)
    pixels_12 = [(i % 8) for i in range(144)]
    packed_12 = pack_canvas_data(pixels_12, 12, 3)
    assert len(packed_12) == 54
    recovered_12 = unpack_canvas_data(packed_12, 12, 3)
    assert recovered_12 == pixels_12

    # 2. Test 24x24 large canvas (16 colors -> 4 bits per pixel, 288 bytes)
    pixels_24 = [(i % 16) for i in range(576)]
    packed_24 = pack_canvas_data(pixels_24, 24, 4)
    assert len(packed_24) == 288
    recovered_24 = unpack_canvas_data(packed_24, 24, 4)
    assert recovered_24 == pixels_24

    # 3. Test .msch schematic roundtrip with Canvas blocks
    blocks = [
        SchematicBlock(x=0, y=0, block_type="canvas", canvas_data=packed_12),
        SchematicBlock(x=2, y=0, block_type="canvas", canvas_data=packed_12),
    ]
    sch = MindustrySchematic(width=4, height=2, name="Canvas Test", blocks=blocks)
    msch_bytes = sch.to_msch_bytes()
    assert msch_bytes.startswith(b"msch\x01")

    recovered_sch = MindustrySchematic.from_msch_bytes(msch_bytes)
    assert recovered_sch.width == 4
    assert recovered_sch.height == 2
    assert len(recovered_sch.blocks) == 2
    assert recovered_sch.blocks[0].block_type == "canvas"
    assert recovered_sch.blocks[0].canvas_data == packed_12
    assert recovered_sch.blocks[1].canvas_data == packed_12


