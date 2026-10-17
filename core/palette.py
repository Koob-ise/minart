"""Mindustry Items and Color Palette Definitions.

Contains metadata for all 22 official items from Mindustry v7/v8:
names, IDs, logic IDs, exact game hex colors, RGB tuples, and precomputed CIELAB values.
"""

from dataclasses import dataclass
from typing import List, Dict, Optional, Tuple
import numpy as np


@dataclass(frozen=True)
class MindustryItem:
    name: str
    id: int
    logic_id: int
    hex_color: str
    rgb: Tuple[int, int, int]
    lab: Tuple[float, float, float]
    category: str  # 'serpulo' or 'erekir'
    display_name_en: str
    display_name_ru: str


def rgb_to_lab(rgb: Tuple[int, int, int]) -> Tuple[float, float, float]:
    """Convert sRGB (0-255) to CIELAB (D65)."""
    r, g, b = [x / 255.0 for x in rgb]
    
    # Inverse sRGB companding (gamma to linear)
    r = ((r + 0.055) / 1.055) ** 2.4 if r > 0.04045 else r / 12.92
    g = ((g + 0.055) / 1.055) ** 2.4 if g > 0.04045 else g / 12.92
    b = ((b + 0.055) / 1.055) ** 2.4 if b > 0.04045 else b / 12.92

    # Linear RGB to XYZ (D65 illuminant)
    x = r * 0.4124564 + g * 0.3575761 + b * 0.1804375
    y = r * 0.2126729 + g * 0.7151522 + b * 0.0721750
    z = r * 0.0193339 + g * 0.1191920 + b * 0.9503041

    # D65 reference white point
    x /= 0.95047
    y /= 1.00000
    z /= 1.08883

    # XYZ to CIELAB
    fx = x ** (1 / 3) if x > 0.008856 else (7.787 * x) + (16 / 116)
    fy = y ** (1 / 3) if y > 0.008856 else (7.787 * y) + (16 / 116)
    fz = z ** (1 / 3) if z > 0.008856 else (7.787 * z) + (16 / 116)

    l = round(116 * fy - 16, 3)
    a = round(500 * (fx - fy), 3)
    b_val = round(200 * (fy - fz), 3)
    return (l, a, b_val)


# Raw item definitions matching mimex-items.txt
RAW_ITEMS = [
    ("copper", 0, 0, "d99d73", "serpulo", "Copper", "Медь"),
    ("lead", 1, 1, "8c7fa9", "serpulo", "Lead", "Свинец"),
    ("metaglass", 2, 2, "ebeef5", "serpulo", "Metaglass", "Метастекло"),
    ("graphite", 3, 3, "b2c6d2", "serpulo", "Graphite", "Графит"),
    ("sand", 4, 4, "f7cba4", "serpulo", "Sand", "Песок"),
    ("coal", 5, 5, "272727", "serpulo", "Coal", "Уголь"),
    ("titanium", 6, 6, "8da1e3", "serpulo", "Titanium", "Титан"),
    ("thorium", 7, 7, "f9a3c7", "serpulo", "Thorium", "Торий"),
    ("scrap", 8, 8, "777777", "serpulo", "Scrap", "Металлолом"),
    ("silicon", 9, 9, "53565c", "serpulo", "Silicon", "Кремний"),
    ("plastanium", 10, 10, "cbd97f", "serpulo", "Plastanium", "Пластаний"),
    ("phase-fabric", 11, 11, "f4ba6e", "serpulo", "Phase Fabric", "Фазовая ткань"),
    ("surge-alloy", 12, 12, "f3e979", "serpulo", "Surge Alloy", "Кинетический сплав"),
    ("spore-pod", 13, 13, "7457ce", "serpulo", "Spore Pod", "Споровая капсула"),
    ("blast-compound", 14, 14, "ff795e", "serpulo", "Blast Compound", "Взрывчатая смесь"),
    ("pyratite", 15, 15, "ffaa5f", "serpulo", "Pyratite", "Пиротит"),
    ("beryllium", 16, 16, "3a8f64", "erekir", "Beryllium", "Бериллий"),
    ("tungsten", 17, 19, "768a9a", "erekir", "Tungsten", "Вольфрам"),
    ("oxide", 18, 21, "e4ffd6", "erekir", "Oxide", "Оксид"),
    ("carbide", 19, 20, "89769a", "erekir", "Carbide", "Карбид"),
    ("fissile-matter", 20, 17, "5e988d", "erekir", "Fissile Matter", "Делящийся материал"),
    ("dormant-cyst", 21, 18, "df824d", "erekir", "Dormant Cyst", "Спящая циста"),
]

ITEMS: List[MindustryItem] = []
ITEMS_BY_NAME: Dict[str, MindustryItem] = {}
ITEMS_BY_ID: Dict[int, MindustryItem] = {}

for name, item_id, logic_id, hex_c, cat, en, ru in RAW_ITEMS:
    r = int(hex_c[0:2], 16)
    g = int(hex_c[2:4], 16)
    b = int(hex_c[4:6], 16)
    rgb = (r, g, b)
    lab = rgb_to_lab(rgb)
    item = MindustryItem(
        name=name,
        id=item_id,
        logic_id=logic_id,
        hex_color="#" + hex_c,
        rgb=rgb,
        lab=lab,
        category=cat,
        display_name_en=en,
        display_name_ru=ru
    )
    ITEMS.append(item)
    ITEMS_BY_NAME[name] = item
    ITEMS_BY_ID[item_id] = item


def get_palette(category: str = "all", custom_names: Optional[List[str]] = None) -> List[MindustryItem]:
    """Return filtered list of items based on category or custom list."""
    if custom_names is not None and len(custom_names) > 0:
        return [ITEMS_BY_NAME[n] for n in custom_names if n in ITEMS_BY_NAME]
    if category == "serpulo":
        return [i for i in ITEMS if i.category == "serpulo"]
    if category == "erekir":
        return [i for i in ITEMS if i.category == "erekir"]
    return list(ITEMS)


@dataclass(frozen=True)
class CanvasColor:
    index: int
    hex_color: str
    rgb: Tuple[int, int, int]
    lab: Tuple[float, float, float]
    name: str


RAW_CANVAS_8 = [
    (0, "362944", "Dark Purple"),
    (1, "c45d9f", "Magenta"),
    (2, "e39aac", "Light Pink"),
    (3, "f0dab1", "Cream"),
    (4, "6461c2", "Indigo"),
    (5, "2ba9b4", "Teal"),
    (6, "93d4b5", "Mint"),
    (7, "f0f6e8", "Pale White"),
]

RAW_LARGE_CANVAS_16 = [
    (0, "452b3f", "Dark Maroon"),
    (1, "8a5865", "Dusty Mauve"),
    (2, "e08d51", "Ochre Orange"),
    (3, "fabf61", "Warm Yellow"),
    (4, "f5eeb0", "Pale Cream"),
    (5, "2c5e3b", "Dark Forest"),
    (6, "609c4f", "Grass Green"),
    (7, "c6cc54", "Olive Lime"),
    (8, "78c2d6", "Sky Cyan"),
    (9, "5479b0", "Slate Blue"),
    (10, "56546e", "Deep Charcoal"),
    (11, "839fa6", "Muted Teal"),
    (12, "e0d3c8", "Light Gray"),
    (13, "f05b5b", "Red"),
    (14, "8f325f", "Wine Crimson"),
    (15, "eb6c98", "Bright Rose"),
]


def _build_canvas_palette(raw_list: List[Tuple[int, str, str]]) -> List[CanvasColor]:
    res = []
    for idx, hex_c, name in raw_list:
        r = int(hex_c[0:2], 16)
        g = int(hex_c[2:4], 16)
        b = int(hex_c[4:6], 16)
        rgb = (r, g, b)
        lab = rgb_to_lab(rgb)
        res.append(CanvasColor(index=idx, hex_color="#" + hex_c, rgb=rgb, lab=lab, name=name))
    return res


CANVAS_PALETTE_8: List[CanvasColor] = _build_canvas_palette(RAW_CANVAS_8)
LARGE_CANVAS_PALETTE_16: List[CanvasColor] = _build_canvas_palette(RAW_LARGE_CANVAS_16)

