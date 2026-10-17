"""Mindustry Schematic (.msch) Binary & Schemacode Encoder / Decoder.

Fully compliant with Mindustry v7/v8 schematic format and Mindcode Schemacode definition language.
Supports both Item Sorters (@sorter, @inverted-sorter) and Light Sources (@illuminator with RGBA color).
"""

import base64
import io
import struct
import zlib
from dataclasses import dataclass, field
from typing import List, Dict, Tuple, Optional, Any

from core.palette import ITEMS_BY_NAME, ITEMS_BY_ID, MindustryItem


def write_utf(s: str) -> bytes:
    """Write length-prefixed modified UTF-8 string matching Java DataOutputStream.writeUTF."""
    data = s.encode("utf-8")
    if len(data) > 65535:
        raise ValueError("String too long for writeUTF (exceeds 65535 bytes)")
    return struct.pack(">H", len(data)) + data


def read_utf(stream: io.BytesIO) -> str:
    """Read length-prefixed UTF-8 string matching Java DataInputStream.readUTF."""
    length = struct.unpack(">H", stream.read(2))[0]
    return stream.read(length).decode("utf-8", errors="replace")


def pack_position(x: int, y: int) -> int:
    """Pack (x, y) coordinates into signed 32-bit integer matching Position.pack()."""
    val = (((x & 0xFFFF) << 16) | (y & 0xFFFF)) & 0xFFFFFFFF
    if val >= 0x80000000:
        val -= 0x100000000
    return val


def unpack_position(pos: int) -> Tuple[int, int]:
    """Unpack signed 32-bit integer into (x, y) coordinates."""
    u = pos & 0xFFFFFFFF
    x = (u >> 16) & 0xFFFF
    y = u & 0xFFFF
    if x >= 0x8000:
        x -= 0x10000
    if y >= 0x8000:
        y -= 0x10000
    return x, y


def pack_rgba(r: int, g: int, b: int, a: int = 255) -> int:
    """Pack RGBA into signed 32-bit integer matching Mindustry Color.encode()."""
    val = (((r & 0xFF) << 24) | ((g & 0xFF) << 16) | ((b & 0xFF) << 8) | (a & 0xFF)) & 0xFFFFFFFF
    if val >= 0x80000000:
        val -= 0x100000000
    return val


def unpack_rgba(val: int) -> Tuple[int, int, int, int]:
    """Unpack signed 32-bit integer into RGBA color tuple matching Mindustry Color.decode()."""
    u = val & 0xFFFFFFFF
    r = (u >> 24) & 0xFF
    g = (u >> 16) & 0xFF
    b = (u >> 8) & 0xFF
    a = u & 0xFF
    return r, g, b, a


@dataclass
class SchematicBlock:
    x: int
    y: int
    block_type: str = "sorter"  # "sorter", "inverted-sorter", "illuminator", "canvas", "large-canvas", "logic-display", "large-logic-display", "micro-processor", etc.
    item_name: Optional[str] = None  # for sorters (e.g. "copper")
    color_rgba: Optional[Tuple[int, int, int, int]] = None  # for illuminator (r, g, b, a)
    canvas_data: Optional[bytes] = None  # for canvas/large-canvas/processor (packed byte[] data)
    processor_code: Optional[str] = None  # for processors (mlog instructions)
    processor_links: Optional[List[Tuple[str, int, int]]] = None  # for processors [(name, dx, dy), ...]
    direction: int = 0  # 0 = EAST



def pack_canvas_data(pixel_indices: List[int], canvas_size: int, bits_per_pixel: int) -> bytes:
    """Pack canvas pixel palette indices into Mindustry CanvasBlock byte[] format."""
    import math
    total_bytes = math.ceil(canvas_size * canvas_size * bits_per_pixel / 8.0)
    data = bytearray(total_bytes)
    for i, pal_idx in enumerate(pixel_indices):
        bit_offset = i * bits_per_pixel
        for k in range(bits_per_pixel):
            if (pal_idx >> k) & 1:
                word = (bit_offset + k) >> 3
                bit = (bit_offset + k) & 7
                data[word] |= (1 << bit)
    return bytes(data)


def unpack_canvas_data(data: bytes, canvas_size: int, bits_per_pixel: int) -> List[int]:
    """Unpack Mindustry CanvasBlock byte[] format into palette indices."""
    pixels: List[int] = []
    total_pixels = canvas_size * canvas_size
    for i in range(total_pixels):
        bit_offset = i * bits_per_pixel
        val = 0
        for k in range(bits_per_pixel):
            word = (bit_offset + k) >> 3
            bit = (bit_offset + k) & 7
            if data[word] & (1 << bit):
                val |= (1 << k)
        pixels.append(val)
    return pixels


def build_processor_config(code: str, links: List[Tuple[str, int, int]]) -> bytes:
    """Pack mlog code and relative links into Mindustry compressed processor byte[]."""
    buf = io.BytesIO()
    buf.write(b'\x01')  # version 1
    code_bytes = code.encode("utf-8")
    buf.write(struct.pack(">i", len(code_bytes)))
    buf.write(code_bytes)
    buf.write(struct.pack(">i", len(links)))
    for name, dx, dy in links:
        n_bytes = name.encode("utf-8")
        buf.write(struct.pack(">H", len(n_bytes)) + n_bytes)
        buf.write(struct.pack(">hh", dx, dy))
    return zlib.compress(buf.getvalue(), level=9)


def parse_processor_config(compressed_bytes: bytes) -> Tuple[int, str, List[Tuple[str, int, int]]]:
    """Decompress and parse Mindustry processor configuration byte[]."""
    raw = zlib.decompress(compressed_bytes)
    stream = io.BytesIO(raw)
    ver = stream.read(1)[0]
    code_len = struct.unpack(">i", stream.read(4))[0]
    code = stream.read(code_len).decode("utf-8", errors="replace")
    links_count = struct.unpack(">i", stream.read(4))[0]
    links = []
    for _ in range(links_count):
        nl = struct.unpack(">H", stream.read(2))[0]
        name = stream.read(nl).decode("utf-8", errors="replace")
        dx, dy = struct.unpack(">hh", stream.read(4))
        links.append((name, dx, dy))
    return ver, code, links




@dataclass
class MindustrySchematic:
    width: int
    height: int
    name: str = "Art Schematic"
    description: str = "Generated by Mindustry Art Creator (Mindcode compatible)"
    blocks: List[SchematicBlock] = field(default_factory=list)
    labels: List[str] = field(default_factory=list)

    def to_msch_bytes(self) -> bytes:
        """Serialize schematic into official Mindustry .msch binary format."""
        if self.width > 128 or self.height > 128:
            raise ValueError(f"Schematic too large ({self.width}x{self.height}). Mindustry max is 128x128.")

        # Collect distinct block types in order
        type_list: List[str] = []
        for b in self.blocks:
            if b.block_type not in type_list:
                type_list.append(b.block_type)
        if not type_list:
            type_list.append("sorter")

        # Build contentMap for items (only if items are used)
        used_items: Dict[str, int] = {}
        for b in self.blocks:
            if b.item_name and b.item_name in ITEMS_BY_NAME:
                item = ITEMS_BY_NAME[b.item_name]
                used_items[item.name] = item.id

        if used_items:
            inner_str = ",".join(f"{k}:{v}" for k, v in sorted(used_items.items(), key=lambda t: t[1]))
            content_map_str = f"{{0:{{{inner_str}}}}}"
        else:
            content_map_str = "{}"

        tags = {
            "name": self.name,
            "description": self.description,
            "contentMap": content_map_str
        }
        if self.labels:
            labels_json = "[" + ",".join(f'"{lbl}"' for lbl in self.labels) + "]"
            tags["labels"] = labels_json

        buf = io.BytesIO()
        buf.write(struct.pack(">hh", self.width, self.height))
        
        # Tags count & entries
        buf.write(struct.pack(">B", len(tags)))
        for k, v in tags.items():
            buf.write(write_utf(k))
            buf.write(write_utf(v))

        # Block types
        buf.write(struct.pack(">B", len(type_list)))
        for t in type_list:
            buf.write(write_utf(t))

        # Total blocks
        buf.write(struct.pack(">i", len(self.blocks)))

        # Block definitions
        for b in self.blocks:
            type_idx = type_list.index(b.block_type)
            buf.write(struct.pack(">B", type_idx))
            buf.write(struct.pack(">i", pack_position(b.x, b.y)))

            if b.processor_code is not None:
                # Configuration: 14 = ByteArray (Compressed processor bytecode and links)
                cfg_bytes = build_processor_config(b.processor_code, b.processor_links or [])
                buf.write(struct.pack(">Bi", 14, len(cfg_bytes)))
                buf.write(cfg_bytes)
            elif b.canvas_data is not None:
                # Configuration: 14 = ByteArray (Mindustry CanvasBlock byte[] data)
                buf.write(struct.pack(">Bi", 14, len(b.canvas_data)))
                buf.write(b.canvas_data)
            elif b.block_type == "illuminator" and b.color_rgba is not None:
                # Configuration: 1 = IntConfiguration (RGBA color)
                r, g, b_val, a = b.color_rgba
                buf.write(struct.pack(">Bi", 1, pack_rgba(r, g, b_val, a)))
            elif b.item_name and b.item_name in ITEMS_BY_NAME:
                # Configuration: 5 = Content, 0 = ITEM, short item_id
                item_id = ITEMS_BY_NAME[b.item_name].id
                buf.write(struct.pack(">BBh", 5, 0, item_id))
            else:
                # 0 = EmptyConfiguration
                buf.write(struct.pack(">B", 0))

            buf.write(struct.pack(">B", b.direction & 0x03))

        raw_payload = buf.getvalue()
        compressed = zlib.compress(raw_payload, level=9)
        return b"msch\x01" + compressed

    def to_base64(self) -> str:
        """Convert schematic to base64 string for direct clipboard pasting in Mindustry."""
        return base64.b64encode(self.to_msch_bytes()).decode("ascii")

    def to_schemacode(self) -> str:
        """Generate human-readable, Mindcode-compiler-compatible Schemacode text."""
        lines = [
            "schematic",
            f'    name = "{self.name}"',
            f'    description = """{self.description}"""',
            f"    dimensions = ({self.width}, {self.height})",
        ]
        if self.labels:
            labels_quoted = ", ".join(f'"{lbl}"' for lbl in self.labels)
            lines.append(f'    labels = [{labels_quoted}]')
        lines.extend([
            "    target = 8",
            ""
        ])

        sorted_blocks = sorted(self.blocks, key=lambda b: (-b.y, b.x))
        for b in sorted_blocks:
            if b.processor_code is not None:
                links_str = ""
                if b.processor_links:
                    links_str = " links (" + ", ".join(name for name, _, _ in b.processor_links) + ")"
                cfg = f"{links_str}"
            elif b.canvas_data is not None:
                cfg = f" # canvas data ({len(b.canvas_data)} bytes)"
            elif b.block_type == "illuminator" and b.color_rgba is not None:
                r, g, b_val, a = b.color_rgba
                cfg = f" color rgba({r}, {g}, {b_val}, {a})"
            elif b.item_name:
                cfg = f" item @{b.item_name}"
            else:
                cfg = ""
            lines.append(f"    @{b.block_type} at ({b.x:>3}, {b.y:>3}){cfg}")

        lines.append("end")
        return "\n".join(lines)

    @classmethod
    def from_msch_bytes(cls, data: bytes) -> "MindustrySchematic":
        """Parse binary Mindustry .msch data."""
        if not data.startswith(b"msch"):
            raise ValueError("Not a valid Mindustry schematic file (missing 'msch' header).")
        version = data[4]
        if version != 1:
            raise ValueError(f"Unsupported schematic version: {version}")

        decompressed = zlib.decompress(data[5:])
        stream = io.BytesIO(decompressed)

        width, height = struct.unpack(">hh", stream.read(4))
        tags_count = struct.unpack(">B", stream.read(1))[0]
        tags: Dict[str, str] = {}
        for _ in range(tags_count):
            k = read_utf(stream)
            v = read_utf(stream)
            tags[k] = v

        types_count = struct.unpack(">B", stream.read(1))[0]
        type_list = [read_utf(stream) for _ in range(types_count)]

        blocks_count = struct.unpack(">i", stream.read(4))[0]
        blocks: List[SchematicBlock] = []

        for _ in range(blocks_count):
            type_idx = struct.unpack(">B", stream.read(1))[0]
            block_type = type_list[type_idx] if type_idx < len(type_list) else "sorter"
            packed_pos = struct.unpack(">i", stream.read(4))[0]
            x, y = unpack_position(packed_pos)

            cfg_type = struct.unpack(">B", stream.read(1))[0]
            item_name = None
            color_rgba = None
            canvas_data = None
            processor_code = None
            processor_links = None

            if cfg_type == 1:
                # IntConfiguration: for illuminator, this is RGBA color
                color_int = struct.unpack(">i", stream.read(4))[0]
                color_rgba = unpack_rgba(color_int)
            elif cfg_type == 5:
                # ContentConfiguration
                content_type = struct.unpack(">B", stream.read(1))[0]
                content_id = struct.unpack(">h", stream.read(2))[0]
                if content_type == 0 and content_id in ITEMS_BY_ID:
                    item_name = ITEMS_BY_ID[content_id].name
            elif cfg_type == 0:
                pass
            elif cfg_type == 2:
                stream.read(8)
            elif cfg_type == 3:
                stream.read(4)
            elif cfg_type == 4:
                has_str = stream.read(1)[0]
                if has_str:
                    read_utf(stream)
            elif cfg_type == 10:
                stream.read(1)
            elif cfg_type == 14:
                length = struct.unpack(">i", stream.read(4))[0]
                payload = stream.read(length)
                if block_type in ("micro-processor", "logic-processor", "hyper-processor"):
                    try:
                        _, code, links = parse_processor_config(payload)
                        processor_code = code
                        processor_links = links
                    except Exception:
                        canvas_data = payload
                else:
                    canvas_data = payload
            elif cfg_type == 7:
                stream.read(8)

            direction = struct.unpack(">B", stream.read(1))[0]
            blocks.append(
                SchematicBlock(
                    x=x,
                    y=y,
                    block_type=block_type,
                    item_name=item_name,
                    color_rgba=color_rgba,
                    canvas_data=canvas_data,
                    processor_code=processor_code,
                    processor_links=processor_links,
                    direction=direction
                )
            )

        labels: List[str] = []
        if "labels" in tags:
            try:
                import json
                labels_raw = json.loads(tags["labels"])
                if isinstance(labels_raw, list):
                    labels = [str(l) for l in labels_raw]
            except Exception:
                pass

        return cls(
            width=width,
            height=height,
            name=tags.get("name", "Schematic"),
            description=tags.get("description", ""),
            blocks=blocks,
            labels=labels
        )

    @classmethod
    def from_base64(cls, b64_str: str) -> "MindustrySchematic":
        """Decode base64 string into MindustrySchematic."""
        clean_str = b64_str.strip()
        data = base64.b64decode(clean_str)
        return cls.from_msch_bytes(data)

    @classmethod
    def from_schemacode(cls, text: str) -> "MindustrySchematic":
        """Parse Mindcode Schemacode definition into MindustrySchematic."""
        import re
        name = "Schematic"
        description = ""
        width = 32
        height = 32
        labels: List[str] = []
        blocks: List[SchematicBlock] = []

        m_name = re.search(r'name\s*=\s*["\']([^"\']+)["\']', text)
        if m_name:
            name = m_name.group(1)

        m_desc = re.search(r'description\s*=\s*(?:"""([\s\S]*?)"""|"([^"]*)")', text)
        if m_desc:
            description = (m_desc.group(1) or m_desc.group(2) or "").strip()

        m_dim = re.search(r'dimensions\s*=\s*\(\s*(\d+)\s*,\s*(\d+)\s*\)', text)
        if m_dim:
            width = int(m_dim.group(1))
            height = int(m_dim.group(2))

        m_labels = re.search(r'labels\s*=\s*\[(.*?)\]', text)
        if m_labels:
            raw_labels = m_labels.group(1)
            labels = [lbl.strip().strip('"\'') for lbl in raw_labels.split(",") if lbl.strip()]

        block_pattern = re.compile(
            r'@(?P<block>[\w-]+)\s+at\s*\(\s*(?P<x>-?\d+)\s*,\s*(?P<y>-?\d+)\s*\)'
            r'(?:.*?item\s+@(?P<item>[\w-]+))?'
            r'(?:.*?color\s+rgba\(\s*(?P<r>\d+)\s*,\s*(?P<g>\d+)\s*,\s*(?P<b>\d+)\s*,\s*(?P<a>\d+)\s*\))?',
            re.IGNORECASE
        )

        for line in text.splitlines():
            line_s = line.strip()
            if not line_s or line_s.startswith("//") or line_s.startswith("#"):
                continue
            m = block_pattern.search(line_s)
            if m:
                b_type = m.group("block")
                bx = int(m.group("x"))
                by = int(m.group("y"))
                item_name = m.group("item")
                color_rgba = None
                if m.group("r") is not None:
                    color_rgba = (
                        int(m.group("r")),
                        int(m.group("g")),
                        int(m.group("b")),
                        int(m.group("a") or 255)
                    )
                blocks.append(
                    SchematicBlock(
                        x=bx,
                        y=by,
                        block_type=b_type,
                        item_name=item_name,
                        color_rgba=color_rgba
                    )
                )

        if not m_dim and blocks:
            max_x = max(b.x for b in blocks)
            max_y = max(b.y for b in blocks)
            width = max_x + 1
            height = max_y + 1

        return cls(
            width=width,
            height=height,
            name=name,
            description=description,
            blocks=blocks,
            labels=labels
        )

    @classmethod
    def from_any(cls, raw: Any) -> "MindustrySchematic":
        """Parse schematic from raw bytes (.msch) or text (base64 or schemacode)."""
        if isinstance(raw, bytes):
            if raw.startswith(b"msch"):
                return cls.from_msch_bytes(raw)
            try:
                text_str = raw.decode("utf-8").strip()
                return cls.from_any(text_str)
            except Exception:
                return cls.from_msch_bytes(raw)

        text = str(raw).strip()
        if text.startswith("schematic") or "dimensions =" in text:
            return cls.from_schemacode(text)

        if "," in text and ("base64" in text[:30] or "data:" in text[:10]):
            text = text.split(",", 1)[1].strip()

        return cls.from_base64(text)
