"""Integration tests for FastAPI endpoints."""

from fastapi.testclient import TestClient
from app import app
from PIL import Image
import io
import base64

client = TestClient(app)


def test_get_palette_api():
    response = client.get("/api/palette")
    assert response.status_code == 200
    items = response.json()
    assert len(items) == 22
    names = [i["name"] for i in items]
    assert "copper" in names
    assert "titanium" in names
    assert "coal" in names


def test_convert_json_api():
    # Create simple 8x8 in-memory PNG
    img = Image.new("RGBA", (8, 8), (217, 157, 115, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64_img = base64.b64encode(buf.getvalue()).decode("ascii")

    req_data = {
        "image_base64": b64_img,
        "width": 8,
        "height": 8,
        "dither_algorithm": "none",
        "dither_strength": 0.8,
        "color_metric": "cielab",
        "palette_category": "all",
        "alpha_mode": "air",
        "schematic_name": "API Test"
    }

    response = client.post("/api/convert", json=req_data)
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["width"] == 8
    assert data["height"] == 8
    assert data["total_blocks"] == 64
    assert "schematic_base64" in data
    assert "schemacode" in data
    assert "@sorter" in data["schemacode"]


def test_download_msch_api():
    # Make a dummy conversion first
    img = Image.new("RGBA", (2, 2), (217, 157, 115, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64_img = base64.b64encode(buf.getvalue()).decode("ascii")

    conv_res = client.post("/api/convert", json={"image_base64": b64_img, "width": 2, "height": 2}).json()
    msch_b64 = conv_res["schematic_base64"]

    dl_res = client.post("/api/download/msch", json={"schematic_base64": msch_b64, "filename": "test.msch"})
    assert dl_res.status_code == 200
    assert dl_res.headers["content-type"] == "application/octet-stream"
    assert dl_res.content.startswith(b"msch\x01")


def test_canvas_palettes_api():
    response = client.get("/api/canvas-palettes")
    assert response.status_code == 200
    data = response.json()
    assert "canvas" in data
    assert "large-canvas" in data
    assert len(data["canvas"]) == 8
    assert len(data["large-canvas"]) == 16


def test_convert_canvas_api():
    img = Image.new("RGBA", (24, 24), (200, 100, 150, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64_img = base64.b64encode(buf.getvalue()).decode("ascii")

    req_data = {
        "image_base64": b64_img,
        "width": 24,
        "height": 24,
        "block_type": "canvas",
        "dither_algorithm": "floyd_steinberg",
    }

    response = client.post("/api/convert", json=req_data)
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["width"] == 24
    assert data["schematic_width"] == 4
    assert data["schematic_height"] == 4
    assert data["total_blocks"] == 4


def test_convert_16_displays_api():
    """Verify that a 4x4 large-display video wall (704x704) converts successfully without 422 error."""
    img = Image.new("RGBA", (16, 16), (255, 128, 0, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64_img = base64.b64encode(buf.getvalue()).decode("ascii")

    req_data = {
        "image_base64": b64_img,
        "width": 704,
        "height": 704,
        "block_type": "large-display",
        "grid_cols": 4,
        "grid_rows": 4,
        "dither_algorithm": "none",
    }

    response = client.post("/api/convert", json=req_data)
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True

    from core.schematic import MindustrySchematic
    schem = MindustrySchematic.from_base64(data["schematic_base64"])
    displays = [b for b in schem.blocks if b.block_type == "large-logic-display"]
    procs = [b for b in schem.blocks if b.block_type == "micro-processor"]
    assert len(displays) == 16
    assert len(procs) == 16

    assert "schematic_base64" in data

