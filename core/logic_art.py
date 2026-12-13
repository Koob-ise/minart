"""Mindustry Logic Display & Processor Art Generator.

Converts quantized images into highly optimized Mindustry Logic (mlog) instructions
using 2D greedy rectangular meshing and color-grouped draw calls.
Generates schematics linking @micro-processor, @logic-processor, or @hyper-processor
directly to @logic-display (80x80) or @large-logic-display (176x176).
"""

import io
import struct
import zlib
from typing import List, Tuple, Dict, Optional, Any
import numpy as np

from core.schematic import (
    MindustrySchematic,
    SchematicBlock,
    build_processor_config,
    parse_processor_config,
)


def greedy_rect_mesh(grid: np.ndarray) -> List[Tuple[int, int, int, int, int]]:
    """Perform 2D greedy rectangle meshing on a 2D grid of color IDs.
    
    Negative values in grid (< 0) are treated as transparent / background and skipped.
    Returns list of (x, y, width, height, color_id).
    """
    h, w = grid.shape
    visited = np.zeros((h, w), dtype=bool)
    rects: List[Tuple[int, int, int, int, int]] = []

    for y in range(h):
        for x in range(w):
            if visited[y, x] or grid[y, x] < 0:
                continue
            color_idx = grid[y, x]
            # 1. Expand horizontally
            w_span = 1
            while x + w_span < w and not visited[y, x + w_span] and grid[y, x + w_span] == color_idx:
                w_span += 1

            # 2. Expand vertically with the same width
            h_span = 1
            can_expand = True
            while y + h_span < h and can_expand:
                for xi in range(x, x + w_span):
                    if visited[y + h_span, xi] or grid[y + h_span, xi] != color_idx:
                        can_expand = False
                        break
                if can_expand:
                    h_span += 1

            visited[y : y + h_span, x : x + w_span] = True
            rects.append((x, y, w_span, h_span, int(color_idx)))

    return rects


def generate_display_mlog(
    color_grid: List[List[Optional[str]]],
    display_size: int = 80,
    background_hex: Optional[str] = None,
    flush_interval: int = 200,
    fit_mode: str = "contain"
) -> Tuple[List[str], Dict[str, Any]]:
    """Convert color grid into optimized Mindustry mlog draw instructions.
    
    fit_mode:
      "contain": Uniform scaling that preserves the image's aspect ratio and centers it
                 on the square display (filling margins with background color).
      "stretch": Stretches image non-uniformly to fill the entire square display.
    """
    h = len(color_grid)
    w = len(color_grid[0]) if h > 0 else 0
    if w == 0 or h == 0:
        return ["drawflush display1\n"], {}

    # Collect colors
    unique_colors = {}
    color_counts = {}
    for y in range(h):
        for x in range(w):
            hex_c = color_grid[y][x] or "#000000"
            color_counts[hex_c] = color_counts.get(hex_c, 0) + 1
            if hex_c not in unique_colors:
                r = int(hex_c[1:3], 16)
                g = int(hex_c[3:5], 16)
                b = int(hex_c[5:7], 16)
                unique_colors[hex_c] = (len(unique_colors), (r, g, b))

    # Determine dominant background color (used for margins when contain fit_mode)
    if background_hex and background_hex in unique_colors:
        bg_hex = background_hex
    else:
        bg_hex = max(color_counts.items(), key=lambda t: t[1])[0]

    bg_idx, (bg_r, bg_g, bg_b) = unique_colors[bg_hex]

    # Build 2D integer grid for greedy rectangle meshing (all pixels drawn explicitly as rects)
    grid = np.zeros((h, w), dtype=int)
    for y in range(h):
        for x in range(w):
            c = color_grid[y][x] or "#000000"
            idx, _ = unique_colors[c]
            grid[y, x] = idx

    rects = greedy_rect_mesh(grid)

    # Scale factors and centering offsets to preserve aspect ratio
    if fit_mode == "contain":
        scale = min(display_size / w, display_size / h)
        disp_content_w = int(round(w * scale))
        disp_content_h = int(round(h * scale))
        offset_x = (display_size - disp_content_w) // 2
        offset_y = (display_size - disp_content_h) // 2
        scale_x = scale
        scale_y = scale
    else:
        scale_x = display_size / w
        scale_y = display_size / h
        offset_x = 0
        offset_y = 0

    # Group rectangles by color to minimize "draw color" instructions
    rects_by_color: Dict[int, List[Tuple[int, int, int, int]]] = {}
    for rx, ry, rw, rh, c_idx in rects:
        if c_idx not in rects_by_color:
            rects_by_color[c_idx] = []
        # Convert image (rx, ry) to LogicDisplay bottom-left coordinates with offset
        disp_x = offset_x + int(round(rx * scale_x))
        disp_y = offset_y + int(round((h - (ry + rh)) * scale_y))
        disp_w = max(1, int(round((rx + rw) * scale_x)) - int(round(rx * scale_x)))
        disp_h = max(1, int(round((ry + rh) * scale_y)) - int(round(ry * scale_y)))
        rects_by_color[c_idx].append((disp_x, disp_y, disp_w, disp_h))

    # If fit_mode == "contain" and there are margins, fill margins with background rects
    if fit_mode == "contain":
        if bg_idx not in rects_by_color:
            rects_by_color[bg_idx] = []
        if offset_y > 0:
            rects_by_color[bg_idx].append((0, 0, display_size, offset_y))
            top_y = offset_y + disp_content_h
            top_h = display_size - top_y
            if top_h > 0:
                rects_by_color[bg_idx].append((0, top_y, display_size, top_h))
        if offset_x > 0:
            rects_by_color[bg_idx].append((0, offset_y, offset_x, disp_content_h))
            right_x = offset_x + disp_content_w
            right_w = display_size - right_x
            if right_w > 0:
                rects_by_color[bg_idx].append((right_x, offset_y, right_w, disp_content_h))

    # Generate instructions list with drawflush display1 every 200 lines
    instructions: List[str] = []
    lines_since_flush = 0

    # Invert unique_colors lookup
    idx_to_info = {idx: (rgb, hex_str) for hex_str, (idx, rgb) in unique_colors.items()}

    # Sort colors by rectangle count descending so dominant/background colors are drawn first
    sorted_colors = sorted(rects_by_color.items(), key=lambda kv: len(kv[1]), reverse=True)

    for c_idx, span_list in sorted_colors:
        (r, g, b), hex_str = idx_to_info[c_idx]
        instructions.append(f"draw color {r} {g} {b} 255 0 0")
        lines_since_flush += 1

        for dx, dy, dw, dh in span_list:
            instructions.append(f"draw rect {dx} {dy} {dw} {dh} 0 0")
            lines_since_flush += 1

            if lines_since_flush >= flush_interval:
                instructions.append("drawflush display1")
                lines_since_flush = 0
                instructions.append(f"draw color {r} {g} {b} 255 0 0")
                lines_since_flush += 1

    while instructions and instructions[-1].startswith("draw color"):
        instructions.pop()

    if not instructions or instructions[-1] != "drawflush display1":
        instructions.append("drawflush display1")

    stats = {
        "display_size": display_size,
        "total_rectangles": len(rects),
        "total_instructions": len(instructions),
        "distinct_colors": len(unique_colors),
        "background_hex": bg_hex,
        "fit_mode": fit_mode,
        "offset_x": offset_x,
        "offset_y": offset_y,
    }

    return instructions, stats


def build_processor_display_schematic(
    color_grid: List[List[Optional[str]]],
    display_type: str = "logic-display",  # "logic-display" (80x80) or "large-logic-display" (176x176)
    schematic_name: str = "Processor Art",
    schematic_description: str = "Generated with Mindustry Art Creator (Logic Display)",
    flush_interval: int = 200,
    fit_mode: str = "contain",
    grid_cols: int = 1,
    grid_rows: int = 1,
    labels: Optional[List[str]] = None
) -> MindustrySchematic:
    """Build a complete Mindustry schematic containing a logic display wall (1x1, 2x2, etc.) and programmed processor(s)."""
    is_large = (display_type == "large-logic-display")
    disp_block_type = "large-logic-display" if is_large else "logic-display"
    disp_pixels = 176 if is_large else 80
    disp_size_tiles = 6 if is_large else 3
    grid_cols = max(1, int(grid_cols))
    grid_rows = max(1, int(grid_rows))

    total_w = grid_cols * disp_pixels
    total_h = grid_rows * disp_pixels

    # Determine dominant background color
    color_counts: Dict[str, int] = {}
    for row in color_grid:
        for c in row:
            if c:
                color_counts[c] = color_counts.get(c, 0) + 1
    bg_hex = max(color_counts.items(), key=lambda t: t[1])[0] if color_counts else "#000000"

    h = len(color_grid)
    w = len(color_grid[0]) if h > 0 else 0

    # Composite grid for the whole multi-display video wall
    composite_grid: List[List[str]] = [[bg_hex for _ in range(total_w)] for _ in range(total_h)]

    if w > 0 and h > 0:
        if fit_mode == "contain":
            scale = min(total_w / w, total_h / h)
            cw = int(round(w * scale))
            ch = int(round(h * scale))
            off_x = (total_w - cw) // 2
            off_y = (total_h - ch) // 2
            for cy in range(ch):
                src_y = min(h - 1, int(cy / scale))
                for cx in range(cw):
                    src_x = min(w - 1, int(cx / scale))
                    val = color_grid[src_y][src_x]
                    if val:
                        composite_grid[off_y + cy][off_x + cx] = val
        else:
            scale_x = total_w / w
            scale_y = total_h / h
            for cy in range(total_h):
                src_y = min(h - 1, int(cy / scale_y))
                for cx in range(total_w):
                    src_x = min(w - 1, int(cx / scale_x))
                    val = color_grid[src_y][src_x]
                    if val:
                        composite_grid[cy][cx] = val

    proc_block_type = "micro-processor"
    proc_size = 1
    disp_anchor_off = 2 if is_large else 1

    # Track all occupied tile footprints (for collision-free tight processor packing)
    occupied_tiles = set()
    for cy in range(grid_rows):
        for cx in range(grid_cols):
            for tx in range(cx * disp_size_tiles, (cx + 1) * disp_size_tiles):
                for ty in range(cy * disp_size_tiles, (cy + 1) * disp_size_tiles):
                    occupied_tiles.add((tx, ty))

    blocks: List[SchematicBlock] = []

    for cy in range(grid_rows):
        # In Mindustry coordinates, cy=0 is bottom row of displays
        img_row_start = (grid_rows - 1 - cy) * disp_pixels
        img_row_end = img_row_start + disp_pixels

        for cx in range(grid_cols):
            img_col_start = cx * disp_pixels
            img_col_end = img_col_start + disp_pixels

            sub_grid = [
                row[img_col_start:img_col_end]
                for row in composite_grid[img_row_start:img_row_end]
            ]

            # 1. Place Display block (center coordinates)
            disp_center_x = cx * disp_size_tiles + disp_anchor_off
            disp_center_y = cy * disp_size_tiles + disp_anchor_off
            blocks.append(
                SchematicBlock(
                    x=disp_center_x,
                    y=disp_center_y,
                    block_type=disp_block_type,
                    direction=0
                )
            )

            # 2. Generate MLOG instructions for this display
            instructions, _ = generate_display_mlog(
                sub_grid,
                display_size=disp_pixels,
                flush_interval=flush_interval,
                fit_mode="stretch",
                background_hex=bg_hex
            )

            # Split across processors if instructions exceed limit, keeping each color intact when possible
            MAX_PER_PROC = 950
            chunks: List[List[str]] = []
            if len(instructions) <= 999:
                chunks.append(instructions)
            else:
                color_groups: List[List[str]] = []
                cur_group: List[str] = []
                for inst in instructions:
                    if inst == "stop":
                        continue
                    if inst.startswith("draw color") and cur_group and not cur_group[-1].startswith("drawflush"):
                        color_groups.append(cur_group)
                        cur_group = [inst]
                    else:
                        cur_group.append(inst)
                if cur_group:
                    color_groups.append(cur_group)

                curr_chunk: List[str] = []
                for grp in color_groups:
                    if curr_chunk and len(grp) <= MAX_PER_PROC and len(curr_chunk) + len(grp) > MAX_PER_PROC:
                        if curr_chunk[-1] != "drawflush display1":
                            curr_chunk.append("drawflush display1")
                        chunks.append(curr_chunk)
                        curr_chunk = []

                    active_color_inst = None
                    for inst in grp:
                        if inst.startswith("draw color"):
                            active_color_inst = inst
                        if not curr_chunk and inst.startswith("draw rect") and active_color_inst:
                            curr_chunk.append(active_color_inst)
                        curr_chunk.append(inst)
                        if len(curr_chunk) >= MAX_PER_PROC:
                            if curr_chunk[-1] != "drawflush display1":
                                curr_chunk.append("drawflush display1")
                            chunks.append(curr_chunk)
                            curr_chunk = []
                if curr_chunk:
                    if curr_chunk[-1] != "drawflush display1":
                        curr_chunk.append("drawflush display1")
                    chunks.append(curr_chunk)

            # 3. Place Processor block(s) connected to this display as close as physically possible
            search_r = disp_size_tiles * 2 + 6
            for chunk in chunks:
                best_pos = None
                best_score = float('inf')
                for dy in range(-search_r, search_r + 1):
                    for dx in range(-search_r, search_r + 1):
                        px = disp_center_x + dx
                        py = disp_center_y + dy
                        can_place = True
                        for bx in range(proc_size):
                            for by in range(proc_size):
                                if (px + bx, py + by) in occupied_tiles:
                                    can_place = False
                                    break
                            if not can_place:
                                break
                        if can_place:
                            proc_cx = px + (proc_size - 1) / 2.0
                            proc_cy = py + (proc_size - 1) / 2.0
                            dist = ((proc_cx - disp_center_x)**2 + (proc_cy - disp_center_y)**2)**0.5
                            score = dist
                            if cy == 0 and proc_cy > disp_center_y:
                                score += 0.5
                            if cy == grid_rows - 1 and grid_rows > 1 and proc_cy < disp_center_y:
                                score += 0.5
                            if score < best_score:
                                best_score = score
                                best_pos = (px, py)

                if best_pos is None:
                    best_pos = (grid_cols * disp_size_tiles + 1, cy * disp_size_tiles)

                px, py = best_pos
                for bx in range(proc_size):
                    for by in range(proc_size):
                        occupied_tiles.add((px + bx, py + by))

                dx = disp_center_x - px
                dy = disp_center_y - py
                links = [("display1", dx, dy)]
                proc_code = 'print "https://minart.koob.me"\n' + "\n".join(chunk) + "\n"
                proc_data = build_processor_config(proc_code, links)

                blocks.append(
                    SchematicBlock(
                        x=px,
                        y=py,
                        block_type=proc_block_type,
                        processor_code=proc_code,
                        processor_links=links,
                        canvas_data=proc_data,
                        direction=0
                    )
                )

    # Calculate overall schematic bounds and normalize coordinates
    def get_block_size(b_type: str) -> int:
        if b_type == "large-logic-display":
            return 6
        if b_type == "logic-display":
            return 3
        if b_type == "logic-processor":
            return 2
        return 1

    def get_block_bounds(b: SchematicBlock) -> Tuple[int, int, int, int]:
        size = get_block_size(b.block_type)
        off = (size - 1) // 2
        return b.x - off, b.x - off + size - 1, b.y - off, b.y - off + size - 1

    min_xs, max_xs, min_ys, max_ys = [], [], [], []
    for b in blocks:
        x0, x1, y0, y1 = get_block_bounds(b)
        min_xs.append(x0)
        max_xs.append(x1)
        min_ys.append(y0)
        max_ys.append(y1)

    shift_x = -min(min_xs)
    shift_y = -min(min_ys)
    for b in blocks:
        b.x += shift_x
        b.y += shift_y

    schem_w = max(max_xs) - min(min_xs) + 1
    schem_h = max(max_ys) - min(min_ys) + 1

    return MindustrySchematic(
        width=schem_w,
        height=schem_h,
        name=schematic_name,
        description=schematic_description,
        blocks=blocks,
        labels=labels or []
    )
