"""Image to Mindustry Sorter, Illuminator & Canvas Schematic Converter.

Supports all image formats (PNG, JPG, WebP, GIF, BMP, TIFF, SVG, etc.),
intelligent color matching (CIELAB & Weighted RGB), multiple dithering algorithms
(Floyd-Steinberg, Atkinson, Bayer 4x4/8x8), transparency handling,
Item Sorters (@sorter, @inverted-sorter), Light Sources (@illuminator with TrueColor RGBA),
and Erekir Canvases (@canvas, @large-canvas with exact bit-packed colors).
"""

import io
from dataclasses import dataclass
from typing import List, Dict, Tuple, Optional, Any, Union
import numpy as np
from PIL import Image, ImageEnhance, ImageOps

from core.palette import (
    ITEMS,
    ITEMS_BY_NAME,
    MindustryItem,
    CanvasColor,
    CANVAS_PALETTE_8,
    LARGE_CANVAS_PALETTE_16,
    get_palette,
    rgb_to_lab,
)
from core.schematic import MindustrySchematic, SchematicBlock, pack_canvas_data
from core.logic_art import build_processor_display_schematic, generate_display_mlog


@dataclass
class ConversionResult:
    schematic: MindustrySchematic
    pixel_grid: List[List[Optional[str]]]  # [row][col], item name or hex string
    color_grid: List[List[Optional[str]]]  # [row][col] hex colors
    item_counts: Dict[str, int]
    total_blocks: int
    total_air: int
    width: int
    height: int
    mlog_code: Optional[str] = None
    instruction_count: int = 0


# Standard Bayer Dithering Matrices
BAYER_4X4 = (np.array([
    [ 0,  8,  2, 10],
    [12,  4, 14,  6],
    [ 3, 11,  1,  9],
    [15,  7, 13,  5]
], dtype=np.float32) / 16.0) - 0.5

BAYER_8X8 = (np.array([
    [ 0, 32,  8, 40,  2, 34, 10, 42],
    [48, 16, 56, 24, 50, 18, 58, 26],
    [12, 44,  4, 36, 14, 46,  6, 38],
    [60, 28, 52, 20, 62, 30, 54, 22],
    [ 3, 35, 11, 43,  1, 33,  9, 41],
    [51, 19, 59, 27, 49, 17, 57, 25],
    [15, 47,  7, 39, 13, 45,  5, 37],
    [63, 31, 55, 23, 61, 29, 53, 21]
], dtype=np.float32) / 64.0) - 0.5


def load_image_any_format(file_or_bytes: Union[bytes, io.BytesIO, str]) -> Image.Image:
    """Load image from bytes, stream or path, handling animation frames and alpha channels."""
    if isinstance(file_or_bytes, bytes):
        stream = io.BytesIO(file_or_bytes)
    elif isinstance(file_or_bytes, str):
        stream = open(file_or_bytes, "rb")
    else:
        stream = file_or_bytes

    img = Image.open(stream)
    try:
        img.seek(0)
    except (EOFError, AttributeError):
        pass

    if img.mode != "RGBA":
        img = img.convert("RGBA")

    return img


class ImageConverter:
    """Configurable converter from any image to Mindustry schematics."""

    def __init__(
        self,
        palette_category: str = "all",
        custom_items: Optional[List[str]] = None,
        color_metric: str = "cielab",  # "cielab" or "rgb_weighted"
        block_type: str = "sorter"     # "sorter", "inverted-sorter", "illuminator", "canvas", or "large-canvas"
    ):
        self.color_metric = color_metric
        self.block_type = block_type
        self.palette_category = palette_category
        self.is_canvas = block_type in ("canvas", "large-canvas")
        self.is_display = block_type in ("display-micro", "large-display", "logic-display", "large-logic-display")
        self.is_large_display = block_type in ("large-display", "large-logic-display")

        if self.is_display:
            self.display_type = "large-logic-display" if self.is_large_display else "logic-display"
            self.display_pixels = 176 if self.is_large_display else 80

        if block_type == "canvas":
            self.canvas_size = 12
            self.canvas_block_size = 2
            self.canvas_bpp = 3
            self.canvas_palette = CANVAS_PALETTE_8
            self.palette_names = [c.name for c in self.canvas_palette]
            self.palette_rgb = np.array([c.rgb for c in self.canvas_palette], dtype=np.float32)
            self.palette_lab = np.array([c.lab for c in self.canvas_palette], dtype=np.float32)
            self.palette_hex_list = [c.hex_color for c in self.canvas_palette]
            self.palette_hex = {c.name: c.hex_color for c in self.canvas_palette}
        elif block_type == "large-canvas":
            self.canvas_size = 24
            self.canvas_block_size = 3
            self.canvas_bpp = 4
            self.canvas_palette = LARGE_CANVAS_PALETTE_16
            self.palette_names = [c.name for c in self.canvas_palette]
            self.palette_rgb = np.array([c.rgb for c in self.canvas_palette], dtype=np.float32)
            self.palette_lab = np.array([c.lab for c in self.canvas_palette], dtype=np.float32)
            self.palette_hex_list = [c.hex_color for c in self.canvas_palette]
            self.palette_hex = {c.name: c.hex_color for c in self.canvas_palette}
        else:
            self.palette = get_palette(palette_category, custom_items)
            if not self.palette:
                self.palette = list(ITEMS)
            self.palette_names = [item.name for item in self.palette]
            self.palette_rgb = np.array([item.rgb for item in self.palette], dtype=np.float32)
            self.palette_lab = np.array([item.lab for item in self.palette], dtype=np.float32)
            self.palette_hex_list = [item.hex_color for item in self.palette]
            self.palette_hex = {item.name: item.hex_color for item in self.palette}

    def _find_nearest_item_rgb(self, rgb_pixel: np.ndarray) -> int:
        diff = self.palette_rgb - rgb_pixel
        weights = np.array([2.0, 4.0, 3.0], dtype=np.float32)
        dist_sq = np.sum((diff ** 2) * weights, axis=-1)
        return int(np.argmin(dist_sq))

    def _find_nearest_item_lab(self, lab_pixel: np.ndarray) -> int:
        diff = self.palette_lab - lab_pixel
        dist_sq = np.sum(diff ** 2, axis=-1)
        return int(np.argmin(dist_sq))

    def convert(
        self,
        image: Image.Image,
        target_width: int = 32,
        target_height: int = 32,
        resample_filter: str = "lanczos",
        dither_algorithm: str = "floyd_steinberg",
        dither_strength: float = 0.8,
        brightness: float = 1.0,
        contrast: float = 1.0,
        saturation: float = 1.0,
        alpha_threshold: int = 128,
        alpha_mode: str = "air",
        background_item: str = "coal",
        schematic_name: str = "Mindustry Art",
        schematic_description: str = "Generated with Mindustry Art Creator",
        fit_mode: str = "contain",
        grid_cols: int = 1,
        grid_rows: int = 1,
        schematic_tags: Optional[List[str]] = None
    ) -> ConversionResult:
        """Process image and generate complete Mindustry schematic."""
        if self.is_canvas:
            c_size = self.canvas_size
            b_size = self.canvas_block_size
            if grid_cols > 1 or grid_rows > 1:
                grid_w = max(1, min(16, int(grid_cols)))
                grid_h = max(1, min(16, int(grid_rows)))
            elif target_width <= 8 and target_height <= 8:
                grid_w = max(1, int(target_width))
                grid_h = max(1, int(target_height))
            else:
                grid_w = max(1, round(target_width / c_size))
                grid_h = max(1, round(target_height / c_size))
            max_grid = 128 // b_size
            grid_w = min(max_grid, grid_w)
            grid_h = min(max_grid, grid_h)
            w = grid_w * c_size
            h = grid_h * c_size
            schem_w = grid_w * b_size
            schem_h = grid_h * b_size
        elif self.is_display:
            disp_px = self.display_pixels
            if grid_cols is not None and grid_rows is not None and (grid_cols > 1 or grid_rows > 1):
                grid_w = max(1, min(8, int(grid_cols)))
                grid_h = max(1, min(8, int(grid_rows)))
            elif target_width <= 8 and target_height <= 8:
                grid_w = max(1, min(8, int(target_width)))
                grid_h = max(1, min(8, int(target_height)))
            else:
                grid_w = max(1, min(8, round(target_width / disp_px)))
                grid_h = max(1, min(8, round(target_height / disp_px)))
            w = grid_w * disp_px
            h = grid_h * disp_px
            disp_size_tiles = 6 if self.is_large_display else 3
            schem_w = grid_w * disp_size_tiles + 2
            schem_h = grid_h * disp_size_tiles
        else:
            w = max(1, min(128, int(target_width)))
            h = max(1, min(128, int(target_height)))
            schem_w = w
            schem_h = h

        resample_modes = {
            "nearest": Image.Resampling.NEAREST,
            "bilinear": Image.Resampling.BILINEAR,
            "bicubic": Image.Resampling.BICUBIC,
            "lanczos": Image.Resampling.LANCZOS,
        }
        resample = resample_modes.get(resample_filter.lower(), Image.Resampling.LANCZOS)

        processed = image.copy()

        if brightness != 1.0:
            enhancer = ImageEnhance.Brightness(processed)
            processed = enhancer.enhance(max(0.1, brightness))
        if contrast != 1.0:
            enhancer = ImageEnhance.Contrast(processed)
            processed = enhancer.enhance(max(0.1, contrast))
        if saturation != 1.0:
            enhancer = ImageEnhance.Color(processed)
            processed = enhancer.enhance(max(0.0, saturation))

        resized = processed.resize((w, h), resample=resample)
        rgba_np = np.array(resized, dtype=np.float32)

        rgb_np = rgba_np[:, :, :3]
        alpha_np = rgba_np[:, :, 3]
        is_transparent = alpha_np < alpha_threshold

        pixel_grid: List[List[Optional[str]]] = [[None for _ in range(w)] for _ in range(h)]
        color_grid: List[List[Optional[str]]] = [[None for _ in range(w)] for _ in range(h)]
        quantized_indices = np.zeros((h, w), dtype=np.int32)
        item_counts: Dict[str, int] = {}

        is_truecolor = (self.block_type == "illuminator" or self.is_display)

        if is_truecolor:
            # Full 24-bit TrueColor RGBA
            for y in range(h):
                for x in range(w):
                    if is_transparent[y, x]:
                        if alpha_mode == "fill":
                            pixel_grid[y][x] = "rgba(0,0,0,255)"
                            color_grid[y][x] = "#000000"
                            item_counts["#000000"] = item_counts.get("#000000", 0) + 1
                        continue

                    r = int(np.clip(rgb_np[y, x, 0], 0, 255))
                    g = int(np.clip(rgb_np[y, x, 1], 0, 255))
                    b = int(np.clip(rgb_np[y, x, 2], 0, 255))
                    hex_color = f"#{r:02x}{g:02x}{b:02x}"
                    rgba_str = f"rgba({r},{g},{b},255)"
                    pixel_grid[y][x] = rgba_str
                    color_grid[y][x] = hex_color
                    item_counts[hex_color] = item_counts.get(hex_color, 0) + 1

        else:
            # Sorter or Canvas mode: quantize with dithering
            dither_algo = dither_algorithm.lower()

            color_cache: Dict[Tuple[int, int, int], int] = {}

            def get_nearest_idx(r_val: float, g_val: float, b_val: float) -> int:
                ir = max(0, min(255, int(round(r_val))))
                ig = max(0, min(255, int(round(g_val))))
                ib = max(0, min(255, int(round(b_val))))
                key = (ir, ig, ib)
                cached = color_cache.get(key)
                if cached is not None:
                    return cached
                if self.color_metric == "cielab":
                    pix_lab = np.array(rgb_to_lab((ir, ig, ib)), dtype=np.float32)
                    res_idx = self._find_nearest_item_lab(pix_lab)
                else:
                    res_idx = self._find_nearest_item_rgb(np.array([ir, ig, ib], dtype=np.float32))
                color_cache[key] = res_idx
                return res_idx

            if dither_algo in ("bayer4", "bayer8"):
                matrix = BAYER_4X4 if dither_algo == "bayer4" else BAYER_8X8
                m_size = matrix.shape[0]
                tile_y = (h + m_size - 1) // m_size
                tile_x = (w + m_size - 1) // m_size
                pattern = np.tile(matrix, (tile_y, tile_x))[:h, :w]
                spread = (32.0 if self.is_canvas else 48.0) * max(0.0, min(2.0, dither_strength))
                adjusted_rgb = np.clip(rgb_np + pattern[:, :, None] * spread, 0, 255)

                for y in range(h):
                    for x in range(w):
                        if is_transparent[y, x]:
                            if alpha_mode == "fill":
                                default_name = self.palette_names[0]
                                item_name = default_name if self.is_canvas else (background_item if background_item in ITEMS_BY_NAME else default_name)
                                pixel_grid[y][x] = self.palette_hex_list[0] if self.is_canvas else item_name
                                color_grid[y][x] = self.palette_hex_list[0] if self.is_canvas else self.palette_hex.get(item_name, "#000000")
                                quantized_indices[y, x] = 0
                                item_counts[pixel_grid[y][x]] = item_counts.get(pixel_grid[y][x], 0) + 1
                            continue

                        pix = adjusted_rgb[y, x]
                        idx = get_nearest_idx(pix[0], pix[1], pix[2])

                        quantized_indices[y, x] = idx
                        hex_c = self.palette_hex_list[idx]
                        name = hex_c if self.is_canvas else self.palette_names[idx]
                        pixel_grid[y][x] = name
                        color_grid[y][x] = hex_c
                        item_counts[name] = item_counts.get(name, 0) + 1

            elif dither_algo in ("floyd_steinberg", "atkinson"):
                work_rgb = rgb_np.copy()
                strength = max(0.0, min(1.0, dither_strength))

                for y in range(h):
                    for x in range(w):
                        if is_transparent[y, x]:
                            if alpha_mode == "fill":
                                default_name = self.palette_names[0]
                                item_name = default_name if self.is_canvas else (background_item if background_item in ITEMS_BY_NAME else default_name)
                                pixel_grid[y][x] = self.palette_hex_list[0] if self.is_canvas else item_name
                                color_grid[y][x] = self.palette_hex_list[0] if self.is_canvas else self.palette_hex.get(item_name, "#000000")
                                quantized_indices[y, x] = 0
                                item_counts[pixel_grid[y][x]] = item_counts.get(pixel_grid[y][x], 0) + 1
                            continue

                        old_pix = work_rgb[y, x]
                        clamped_pix = np.clip(old_pix, 0, 255)
                        idx = get_nearest_idx(clamped_pix[0], clamped_pix[1], clamped_pix[2])

                        quantized_indices[y, x] = idx
                        new_pix = self.palette_rgb[idx]
                        hex_c = self.palette_hex_list[idx]
                        name = hex_c if self.is_canvas else self.palette_names[idx]

                        pixel_grid[y][x] = name
                        color_grid[y][x] = hex_c
                        item_counts[name] = item_counts.get(name, 0) + 1

                        err = (old_pix - new_pix) * strength

                        if dither_algo == "floyd_steinberg":
                            if x + 1 < w:
                                work_rgb[y, x + 1] += err * (7.0 / 16.0)
                            if y + 1 < h:
                                if x - 1 >= 0:
                                    work_rgb[y + 1, x - 1] += err * (3.0 / 16.0)
                                work_rgb[y + 1, x] += err * (5.0 / 16.0)
                                if x + 1 < w:
                                    work_rgb[y + 1, x + 1] += err * (1.0 / 16.0)
                        else:
                            # Atkinson
                            w_atk = 1.0 / 8.0
                            if x + 1 < w:
                                work_rgb[y, x + 1] += err * w_atk
                            if x + 2 < w:
                                work_rgb[y, x + 2] += err * w_atk
                            if y + 1 < h:
                                if x - 1 >= 0:
                                    work_rgb[y + 1, x - 1] += err * w_atk
                                work_rgb[y + 1, x] += err * w_atk
                                if x + 1 < w:
                                    work_rgb[y + 1, x + 1] += err * w_atk
                            if y + 2 < h:
                                work_rgb[y + 2, x] += err * w_atk
            else:
                # "none" -> Pure nearest color quantization
                for y in range(h):
                    for x in range(w):
                        if is_transparent[y, x]:
                            if alpha_mode == "fill":
                                default_name = self.palette_names[0]
                                item_name = default_name if self.is_canvas else (background_item if background_item in ITEMS_BY_NAME else default_name)
                                pixel_grid[y][x] = self.palette_hex_list[0] if self.is_canvas else item_name
                                color_grid[y][x] = self.palette_hex_list[0] if self.is_canvas else self.palette_hex.get(item_name, "#000000")
                                quantized_indices[y, x] = 0
                                item_counts[pixel_grid[y][x]] = item_counts.get(pixel_grid[y][x], 0) + 1
                            continue

                        pix = rgb_np[y, x]
                        idx = get_nearest_idx(pix[0], pix[1], pix[2])

                        quantized_indices[y, x] = idx
                        hex_c = self.palette_hex_list[idx]
                        name = hex_c if self.is_canvas else self.palette_names[idx]
                        pixel_grid[y][x] = name
                        color_grid[y][x] = hex_c
                        item_counts[name] = item_counts.get(name, 0) + 1

        # Build Mindustry schematic blocks
        if self.is_display:
            schematic = build_processor_display_schematic(
                color_grid=color_grid,
                display_type=self.display_type,
                schematic_name=schematic_name,
                schematic_description=schematic_description,
                fit_mode=fit_mode,
                grid_cols=grid_w,
                grid_rows=grid_h,
                labels=schematic_tags or []
            )
            mlog_chunks = [b.processor_code for b in schematic.blocks if b.processor_code]
            full_mlog = "\n\n# --- NEXT PROCESSOR ---\n\n".join(mlog_chunks)
            total_instructions = sum(len([line for line in c.strip().splitlines() if line.strip()]) for c in mlog_chunks)
            active_counts = {k: v for k, v in item_counts.items() if v > 0}

            return ConversionResult(
                schematic=schematic,
                pixel_grid=pixel_grid,
                color_grid=color_grid,
                item_counts=active_counts,
                total_blocks=len(schematic.blocks),
                total_air=0,
                width=w,
                height=h,
                mlog_code=full_mlog,
                instruction_count=total_instructions
            )

        blocks: List[SchematicBlock] = []

        if self.is_canvas:
            c_size = self.canvas_size
            b_size = self.canvas_block_size
            bpp = self.canvas_bpp

            for gy in range(grid_h):
                img_gy = (grid_h - 1) - gy
                for gx in range(grid_w):
                    img_gx = gx
                    block_indices = []
                    for py in range(c_size):
                        curr_y = img_gy * c_size + py
                        for px in range(c_size):
                            curr_x = img_gx * c_size + px
                            block_indices.append(int(quantized_indices[curr_y, curr_x]))

                    packed_data = pack_canvas_data(block_indices, c_size, bpp)

                    if b_size == 2:
                        sx = gx * 2
                        sy = gy * 2
                    else:
                        sx = gx * 3 + 1
                        sy = gy * 3 + 1

                    blocks.append(
                        SchematicBlock(
                            x=sx,
                            y=sy,
                            block_type=self.block_type,
                            canvas_data=packed_data,
                            direction=0
                        )
                    )

        elif is_truecolor:
            for img_y in range(h):
                mind_y = h - 1 - img_y
                for img_x in range(w):
                    cell = pixel_grid[img_y][img_x]
                    if cell is not None:
                        parts = cell.replace("rgba(", "").replace(")", "").split(",")
                        rgba = (int(parts[0]), int(parts[1]), int(parts[2]), int(parts[3]))
                        blocks.append(
                            SchematicBlock(
                                x=img_x,
                                y=mind_y,
                                block_type="illuminator",
                                color_rgba=rgba,
                                direction=0
                            )
                        )
        else:
            for img_y in range(h):
                mind_y = h - 1 - img_y
                for img_x in range(w):
                    cell = pixel_grid[img_y][img_x]
                    if cell is not None:
                        blocks.append(
                            SchematicBlock(
                                x=img_x,
                                y=mind_y,
                                block_type=self.block_type,
                                item_name=cell,
                                direction=0
                            )
                        )

        schematic = MindustrySchematic(
            width=schem_w,
            height=schem_h,
            name=schematic_name,
            description=schematic_description,
            blocks=blocks,
            labels=schematic_tags or []
        )

        total_blocks = len(blocks)
        used_tiles = total_blocks * (self.canvas_block_size ** 2 if self.is_canvas else 1)
        total_air = max(0, (schem_w * schem_h) - used_tiles)
        active_counts = {k: v for k, v in item_counts.items() if v > 0}

        return ConversionResult(
            schematic=schematic,
            pixel_grid=pixel_grid,
            color_grid=color_grid,
            item_counts=active_counts,
            total_blocks=total_blocks,
            total_air=total_air,
            width=w,
            height=h
        )
