"""FastAPI Web Server for Mindustry Sorter Art Generator.

Provides REST API and static UI for converting any image into Mindustry sorter schematics.
"""

import base64
import io
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Body
from fastapi.responses import HTMLResponse, FileResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from core.palette import ITEMS, ITEMS_BY_NAME, MindustryItem, get_palette
from core.schematic import MindustrySchematic
from core.converter import ImageConverter, ConversionResult, load_image_any_format

app = FastAPI(
    title="Mindustry Sorter Art Generator",
    description="Convert any image into a Mindustry schematic made of item sorters (Mindcode compatible).",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ConvertJsonRequest(BaseModel):
    image_base64: str = Field(..., description="Base64 encoded image string (data URL or raw base64)")
    width: int = Field(32, ge=1, le=2048)
    height: int = Field(32, ge=1, le=2048)
    dither_algorithm: str = Field("floyd_steinberg", description="none, floyd_steinberg, atkinson, bayer4, bayer8")
    dither_strength: float = Field(0.8, ge=0.0, le=1.0)
    color_metric: str = Field("cielab", description="cielab or rgb_weighted")
    brightness: float = Field(1.0, ge=0.1, le=2.0)
    contrast: float = Field(1.0, ge=0.1, le=2.0)
    saturation: float = Field(1.0, ge=0.0, le=2.0)
    palette_category: str = Field("all", description="all, serpulo, erekir, custom")
    custom_items: Optional[List[str]] = None
    alpha_mode: str = Field("air", description="air or fill")
    alpha_threshold: int = Field(128, ge=0, le=255)
    background_item: str = Field("coal")
    block_type: str = Field("sorter", description="sorter, inverted-sorter, illuminator, canvas, large-canvas, display-micro, large-display")
    schematic_name: str = Field("Mindustry Art")
    schematic_tags: Optional[List[str]] = Field(default_factory=list, description="Category tags for Mindustry schematic")
    fit_mode: str = Field("contain", description="contain or stretch")
    grid_cols: int = Field(1, ge=1, le=16)
    grid_rows: int = Field(1, ge=1, le=16)


class DownloadMschRequest(BaseModel):
    schematic_base64: str
    filename: Optional[str] = "mindustry-art.msch"


class DownloadSchemacodeRequest(BaseModel):
    schemacode_text: str
    filename: Optional[str] = "mindustry-art.sdf"


class ParseSchematicRequest(BaseModel):
    schematic_data: str = Field(..., description="Base64 encoded .msch string or Schemacode definition")
    filename: Optional[str] = None


@app.get("/api/palette")
def get_palette_api():
    """Return all available Mindustry items and metadata."""
    return [
        {
            "name": item.name,
            "id": item.id,
            "logic_id": item.logic_id,
            "hex_color": item.hex_color,
            "rgb": item.rgb,
            "category": item.category,
            "display_name_en": item.display_name_en,
            "display_name_ru": item.display_name_ru,
        }
        for item in ITEMS
    ]


@app.get("/api/canvas-palettes")
def get_canvas_palettes_api():
    """Return canvas palettes for 12x12 canvas and 24x24 large canvas."""
    from core.palette import CANVAS_PALETTE_8, LARGE_CANVAS_PALETTE_16
    return {
        "canvas": [
            {"index": c.index, "hex_color": c.hex_color, "rgb": c.rgb, "name": c.name}
            for c in CANVAS_PALETTE_8
        ],
        "large-canvas": [
            {"index": c.index, "hex_color": c.hex_color, "rgb": c.rgb, "name": c.name}
            for c in LARGE_CANVAS_PALETTE_16
        ]
    }



def _process_image_conversion(
    image_bytes: bytes,
    width: int,
    height: int,
    dither_algorithm: str,
    dither_strength: float,
    color_metric: str,
    brightness: float,
    contrast: float,
    saturation: float,
    palette_category: str,
    custom_items: Optional[List[str]],
    alpha_mode: str,
    alpha_threshold: int,
    background_item: str,
    block_type: str,
    schematic_name: str,
    fit_mode: str = "contain",
    grid_cols: int = 1,
    grid_rows: int = 1,
    schematic_tags: Optional[List[str]] = None
) -> Dict[str, Any]:
    try:
        img = load_image_any_format(image_bytes)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Failed to decode image: {str(e)}")

    conv = ImageConverter(
        palette_category=palette_category,
        custom_items=custom_items,
        color_metric=color_metric,
        block_type=block_type
    )

    result: ConversionResult = conv.convert(
        image=img,
        target_width=width,
        target_height=height,
        dither_algorithm=dither_algorithm,
        dither_strength=dither_strength,
        brightness=brightness,
        contrast=contrast,
        saturation=saturation,
        alpha_threshold=alpha_threshold,
        alpha_mode=alpha_mode,
        background_item=background_item,
        schematic_name=schematic_name,
        schematic_tags=schematic_tags,
        fit_mode=fit_mode,
        grid_cols=grid_cols,
        grid_rows=grid_rows
    )

    msch_b64 = result.schematic.to_base64()
    schemacode_txt = result.schematic.to_schemacode()

    return {
        "success": True,
        "schematic_name": schematic_name,
        "schematic_tags": schematic_tags or [],
        "width": result.width,
        "height": result.height,
        "schematic_width": result.schematic.width,
        "schematic_height": result.schematic.height,
        "block_type": block_type,
        "total_blocks": result.total_blocks,
        "total_air": result.total_air,
        "item_counts": result.item_counts,
        "pixel_grid": result.pixel_grid,
        "color_grid": result.color_grid,
        "schematic_base64": msch_b64,
        "schemacode": schemacode_txt,
        "mlog": result.mlog_code,
        "instructions_count": result.instruction_count,
        "blocks": [
            {
                "x": b.x,
                "y": b.y,
                "block_type": b.block_type,
                "direction": b.direction,
                "links": b.processor_links
            }
            for b in result.schematic.blocks
        ],
    }


@app.post("/api/convert")
def convert_json(req: ConvertJsonRequest):
    """Convert image passed as base64 string in JSON body."""
    raw_b64 = req.image_base64
    if "," in raw_b64:
        raw_b64 = raw_b64.split(",", 1)[1]

    try:
        image_bytes = base64.b64decode(raw_b64)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid base64 image data: {str(e)}")

    return _process_image_conversion(
        image_bytes=image_bytes,
        width=req.width,
        height=req.height,
        dither_algorithm=req.dither_algorithm,
        dither_strength=req.dither_strength,
        color_metric=req.color_metric,
        brightness=req.brightness,
        contrast=req.contrast,
        saturation=req.saturation,
        palette_category=req.palette_category,
        custom_items=req.custom_items,
        alpha_mode=req.alpha_mode,
        alpha_threshold=req.alpha_threshold,
        background_item=req.background_item,
        block_type=req.block_type,
        schematic_name=req.schematic_name,
        fit_mode=req.fit_mode,
        grid_cols=req.grid_cols,
        grid_rows=req.grid_rows,
        schematic_tags=req.schematic_tags
    )


@app.post("/api/convert-upload")
async def convert_upload(
    file: UploadFile = File(...),
    width: int = Form(32),
    height: int = Form(32),
    dither_algorithm: str = Form("floyd_steinberg"),
    dither_strength: float = Form(0.8),
    color_metric: str = Form("cielab"),
    brightness: float = Form(1.0),
    contrast: float = Form(1.0),
    saturation: float = Form(1.0),
    palette_category: str = Form("all"),
    custom_items: Optional[str] = Form(None),
    alpha_mode: str = Form("air"),
    alpha_threshold: int = Form(128),
    background_item: str = Form("coal"),
    block_type: str = Form("sorter"),
    schematic_name: str = Form("Sorter Art"),
    fit_mode: str = Form("contain"),
    grid_cols: int = Form(1),
    grid_rows: int = Form(1)
):
    """Convert uploaded image file via multipart form."""
    image_bytes = await file.read()
    custom_list = [x.strip() for x in custom_items.split(",") if x.strip()] if custom_items else None

    return _process_image_conversion(
        image_bytes=image_bytes,
        width=width,
        height=height,
        dither_algorithm=dither_algorithm,
        dither_strength=dither_strength,
        color_metric=color_metric,
        brightness=brightness,
        contrast=contrast,
        saturation=saturation,
        palette_category=palette_category,
        custom_items=custom_list,
        alpha_mode=alpha_mode,
        alpha_threshold=alpha_threshold,
        background_item=background_item,
        block_type=block_type,
        schematic_name=schematic_name,
        fit_mode=fit_mode,
        grid_cols=grid_cols,
        grid_rows=grid_rows
    )


@app.post("/api/download/msch")
def download_msch(req: DownloadMschRequest):
    """Download .msch binary file from base64 string."""
    try:
        data = base64.b64decode(req.schematic_base64)
    except Exception as e:
        raise HTTPException(status_code=400, detail="Invalid schematic base64")

    fn = req.filename or "mindustry-art.msch"
    if not fn.endswith(".msch"):
        fn += ".msch"

    return Response(
        content=data,
        media_type="application/octet-stream",
        headers={"Content-Disposition": f'attachment; filename="{fn}"'}
    )


@app.post("/api/download/schemacode")
def download_schemacode(req: DownloadSchemacodeRequest):
    """Download Schemacode .sdf text file."""
    fn = req.filename or "mindustry-art.sdf"
    if not fn.endswith(".sdf"):
        fn += ".sdf"

    return Response(
        content=req.schemacode_text.encode("utf-8"),
        media_type="text/plain; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{fn}"'}
    )


def _schematic_to_view_result(schem: MindustrySchematic) -> Dict[str, Any]:
    w = max(1, schem.width)
    h = max(1, schem.height)

    pixel_grid = [[None for _ in range(w)] for _ in range(h)]
    color_grid = [[None for _ in range(w)] for _ in range(h)]
    item_counts: Dict[str, int] = {}
    block_type_counts: Dict[str, int] = {}

    for b in schem.blocks:
        block_type_counts[b.block_type] = block_type_counts.get(b.block_type, 0) + 1
        img_y = h - 1 - b.y
        img_x = b.x

        cell_val = None
        hex_val = None

        if b.item_name and b.item_name in ITEMS_BY_NAME:
            cell_val = b.item_name
            hex_val = ITEMS_BY_NAME[b.item_name].hex_color
            item_counts[b.item_name] = item_counts.get(b.item_name, 0) + 1
        elif b.color_rgba:
            r, g, b_val, a = b.color_rgba
            cell_val = f"rgba({r},{g},{b_val},{a})"
            hex_val = f"#{r:02x}{g:02x}{b_val:02x}"
        elif b.canvas_data:
            cell_val = b.block_type
            hex_val = "#362944"
        else:
            cell_val = b.block_type
            hex_val = "#5a5468"

        if 0 <= img_y < h and 0 <= img_x < w:
            pixel_grid[img_y][img_x] = cell_val
            color_grid[img_y][img_x] = hex_val

    primary_block_type = "sorter"
    if block_type_counts:
        primary_block_type = max(block_type_counts.items(), key=lambda x: x[1])[0]

    if primary_block_type in ("sorter", "inverted-sorter", "illuminator", "canvas", "large-canvas"):
        renderer_block_type = primary_block_type
    elif "large-logic-display" in block_type_counts:
        renderer_block_type = "large-display"
    elif "logic-display" in block_type_counts:
        renderer_block_type = "display-micro"
    else:
        renderer_block_type = "sorter"

    mlog_code = ""
    for b in schem.blocks:
        if b.processor_code:
            mlog_code = b.processor_code
            break

    total_blocks = len(schem.blocks)
    total_air = max(0, (w * h) - total_blocks)

    return {
        "success": True,
        "schematic_name": schem.name or "Mindustry Art",
        "schematic_description": schem.description or "",
        "schematic_tags": schem.labels or [],
        "width": w,
        "height": h,
        "schematic_width": w,
        "schematic_height": h,
        "block_type": renderer_block_type,
        "total_blocks": total_blocks,
        "total_air": total_air,
        "item_counts": item_counts,
        "block_type_counts": block_type_counts,
        "pixel_grid": pixel_grid,
        "color_grid": color_grid,
        "schematic_base64": schem.to_base64(),
        "schemacode": schem.to_schemacode(),
        "mlog": mlog_code,
        "blocks": [
            {
                "x": b.x,
                "y": b.y,
                "block_type": b.block_type,
                "direction": b.direction,
                "item_name": b.item_name,
                "color_rgba": b.color_rgba,
                "links": b.processor_links,
                "code": b.processor_code
            }
            for b in schem.blocks
        ]
    }


@app.post("/api/schematic/parse")
def parse_schematic_endpoint(req: ParseSchematicRequest):
    """Parse schematic from base64 string or Schemacode text."""
    try:
        schem = MindustrySchematic.from_any(req.schematic_data)
        if req.filename and (not schem.name or schem.name in ("Schematic", "Art Schematic")):
            base_fn = req.filename.rsplit(".", 1)[0]
            schem.name = base_fn
        return _schematic_to_view_result(schem)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Ошибка парсинга схемы: {str(e)}")


@app.post("/api/schematic/upload")
async def upload_schematic_endpoint(file: UploadFile = File(...)):
    """Upload and parse .msch binary file."""
    try:
        content = await file.read()
        schem = MindustrySchematic.from_any(content)
        if file.filename and (not schem.name or schem.name in ("Schematic", "Art Schematic")):
            base_fn = file.filename.rsplit(".", 1)[0]
            schem.name = base_fn
        return _schematic_to_view_result(schem)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Ошибка чтения .msch файла: {str(e)}")


# Mount static assets
app.mount("/static", StaticFiles(directory="static"), name="static")


@app.get("/")
def serve_index():
    return FileResponse("static/index.html")
