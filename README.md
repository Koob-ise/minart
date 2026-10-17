# 🌌 Mindustry Pixel Art & Schematic Generator (`minart`)

<p align="center">
  <a href="https://minart.koob.me"><strong>🌐 Live Web App: https://minart.koob.me</strong></a>
</p>

<p align="center">
  Convert any image or draw pixel art directly in your browser to generate official <strong>Mindustry</strong> schematics (<code>.msch</code>, Clipboard Base64, and Schemacode <code>.sdf</code>).
  <br />
  Supports <strong>Item Sorters</strong>, <strong>TrueColor RGB Illuminators</strong>, <strong>Canvases</strong>, and <strong>Logic Video Walls</strong>!
</p>

---

## 🌍 Language / Язык
- [English](#-english)
- [Русский](#-русский)

---

# 🇬🇧 English

### 🌐 Live Demo
You can try the application online without installation:
👉 **[https://minart.koob.me](https://minart.koob.me)**

---

### ✨ Features

1. **Wide Variety of Block Types**:
   - **Item Sorters (`@sorter`) & Inverted Sorters (`@inverted-sorter`)**: Quantized to 22 official Mindustry items (Serpulo & Erekir).
   - **RGB Illuminators (`@illuminator`)**: 24-bit TrueColor light sources with exact custom colors per lamp (`rgba(r, g, b, 255)`).
   - **Erekir Canvases (`@canvas`)**: 2×2 blocks with 12×12 pixel texture and 8-color palette (3 bpp).
   - **Large Canvases (`@large-canvas`)**: 3×3 blocks with 24×24 pixel texture and 16-color Woodspark palette (4 bpp), seamlessly tiled for giant murals.
   - **Logic Displays (`@logic-display` & `@large-logic-display`)**: Multi-display video walls (up to 4×4 grid / 704×704 pixels) driven by micro-processors with compiled draw logic.

2. **Built-in Drawing Studio**:
   - Draw pixel art directly in the browser!
   - Tools: Pencil, Bucket Fill, Eraser, Eyedropper / Color Picker.
   - Mindustry palette swatches + custom RGB color picker.
   - Brush sizes (1px, 2px, 3px), Undo / Redo history (`Ctrl+Z`, `Ctrl+Y`).
   - Real-time side-by-side preview showing in-game blocks, map view, and required resources.
   - Export directly to the main editor, copy schematic, or download `.msch`.

3. **Advanced Dithering & Color Science**:
   - **Algorithms**: Floyd-Steinberg, Atkinson, Bayer 4×4, Bayer 8×8, and None (pure solid colors).
   - Adjustable dither strength slider.
   - **Color Metrics**: Human eye perceptual **CIELAB $\Delta E$** and weighted RGB.
   - Palette filters: All items, Serpulo only, Erekir only, or customized selection.

4. **Realistic In-Game Previews**:
   - **In-Game Blocks View**: Authentic rendering of metallic sorter frames, item icons, and glowing illuminator lamps.
   - **On Map View**: 1-to-1 minimap preview where each block renders as a crisp 1-pixel color tile, matching in-game radar/map behavior.
   - Smooth pan & zoom with interactive pixel hover inspector (coordinates, item names, block info).

5. **Export Formats**:
   - **Mindustry Clipboard Base64**: Instant `Ctrl+V` paste into the game ("Import from clipboard").
   - **Binary `.msch` File**: Official Deflate-compressed binary schematic format.
   - **Schemacode (`.sdf`)**: Source code format for the [Mindcode](https://github.com/cardillan/mindcode) compiler.
   - **PNG Preview Download**.

6. **Bilingual UI**:
   - English (default) and Russian, switchable in the header with persistent preferences (`localStorage`).

---

### 🚀 Quick Start (Local / Self-Hosted)

#### Option 1: Docker (Recommended)
```bash
git clone https://github.com/Koob-ise/minart.git
cd minart
docker compose up -d --build
```
Open **http://localhost:8008** in your browser.

#### Option 2: Python Virtual Environment
**Requirements**: Python 3.10+

```bash
git clone https://github.com/Koob-ise/minart.git
cd minart

# On Windows:
start.bat

# On Linux / macOS:
chmod +x start.sh
./start.sh
```
Open **http://localhost:8000** in your browser.

---

### 🎮 How to Import into Mindustry
1. In the web app, click **"Copy Schematic for Game"** (or download the `.msch` file).
2. Open Mindustry (v7 or v8).
3. Press **`T`** (or navigate to the **Schematics** menu).
4. Click **"Import from clipboard"** (or "Import from file").
5. Paste and enjoy your art anywhere on the map!

---

### 💖 Acknowledgments & Credits

- **[Mindcode](https://github.com/cardillan/mindcode)** by **[@cardillan](https://github.com/cardillan)**:
  Huge appreciation for the revolutionary Mindcode language and Schemacode (`.sdf`) compiler for Mindustry processors and schematics!
- **[Mindustry](https://github.com/Anuken/Mindustry)** by **Anuke**:
  The wonderful open-source sandbox tower-defense and logistics game.

---
---

# 🇷🇺 Русский

### 🌐 Онлайн-версия
Вы можете использовать генератор прямо в браузере без установки:
👉 **[https://minart.koob.me](https://minart.koob.me)**

---

### ✨ Возможности

1. **Множество типов блоков Mindustry**:
   - **Сортировщики (`@sorter`) и инвертированные сортировщики (`@inverted-sorter`)**: Квантизация в 22 официальных предмета Mindustry (Серпуло и Эрекир).
   - **Источники освещения (`@illuminator`)**: Полноцветная 24-битная подсветка TrueColor с индивидуальным RGB-цветом каждого фонаря (`rgba(r, g, b, 255)`).
   - **Холст Эрекира (`@canvas`)**: Блок 2×2 тайла с разрешением 12×12 пикселей и 8-цветной палитрой (3 бита на пиксель).
   - **Большой холст (`@large-canvas`)**: Блок 3×3 тайла с разрешением 24×24 пикселя и 16-цветной палитрой Woodspark (4 бита на пиксель). Бесшовно объединяются в грандиозные настенные картины!
   - **Логические дисплеи (`@logic-display` и `@large-logic-display`)**: Видеостены из нескольких экранов (до сетки 4×4 / 704×704 пикселей) с микропроцессорами и сжатым кодом отрисовки.

2. **Встроенная онлайн-рисовалка (Drawing Studio)**:
   - Рисуйте пиксель-арт прямо в браузере!
   - Инструменты: Карандаш, Заливка, Ластик, Пипетка.
   - Палитра предметов Mindustry + кастомный RGB пикер.
   - Размеры кисти (1px, 2px, 3px), история действий Отмена / Повтор (`Ctrl+Z`, `Ctrl+Y`).
   - Живое превью в реальном времени: отображение блоками в игре, вид на карте и расчет необходимых ресурсов.
   - Быстрый перенос в основной редактор, копирование для игры или скачивание `.msch`.

3. **Продвинутый дизеринг и работа с цветом**:
   - **Алгоритмы**: Floyd-Steinberg, Atkinson, Bayer 4×4, Bayer 8×8 и без дизеринга (чистые плоские цвета).
   - Плавная настройка силы дизеринга.
   - **Цветовые пространства**: **CIELAB $\Delta E$** (с учетом человеческого зрения) и взвешенный RGB.
   - Фильтрация палитры: Все предметы, только Серпуло, только Эрекир или ручной выбор.

4. **Реалистичный предпросмотр**:
   - **Блоки в игре**: Металлические рамки сортировщиков с иконками предметов и светящиеся цветные фонари.
   - **На карте**: Точный миникарт-вид, где каждый блок отрисован в 1 пиксель реальным цветом, как в радаре/миникарте игры.
   - Плавное панорамирование и зум, всплывающий инспектор при наведении (координаты, название предмета/блока).

5. **Форматы экспорта**:
   - **Буфер обмена Mindustry (Base64)**: Мгновенный импорт в игру по `Ctrl+V`.
   - **Файл схемы `.msch`**: Официальный сжатый Deflate бинарный формат схемы.
   - **Schemacode (`.sdf`)**: Исходный код для компилятора [Mindcode](https://github.com/cardillan/mindcode).
   - **Скачивание PNG-превью**.

6. **Двуязычный интерфейс**:
   - Английский (по умолчанию) и русский, переключатель в шапке с сохранением в `localStorage`.

---

### 🚀 Быстрый запуск

#### Вариант 1: Docker (Рекомендуемый)
```bash
git clone https://github.com/Koob-ise/minart.git
cd minart
docker compose up -d --build
```
Откройте в браузере: **http://localhost:8008**

#### Вариант 2: Python venv
**Требования**: Python 3.10+

```bash
git clone https://github.com/Koob-ise/minart.git
cd minart

# В Windows:
start.bat

# В Linux / macOS:
chmod +x start.sh
./start.sh
```
Откройте в браузере: **http://localhost:8000**

---

### 🎮 Как перенести схему в игру
1. В веб-приложении нажмите **«Копировать для игры»** (или скачайте файл `.msch`).
2. Запустите Mindustry (v7 или v8).
3. Нажмите клавишу **`T`** (или меню **Схемы**).
4. Нажмите **«Импортировать из буфера обмена»** (или «Импортировать файл»).
5. Вставьте схему и стройте в любом месте карты!

---

### 💖 Благодарности

- **[Mindcode](https://github.com/cardillan/mindcode)** (автор **[@cardillan](https://github.com/cardillan)**):
  Огромная благодарность за создание языка Mindcode, компилятора схем и формата Schemacode (`.sdf`), открывающего невероятные возможности для логики и генерации схем Mindustry!
- **[Mindustry](https://github.com/Anuken/Mindustry)** (автор **Anuke**):
  Замечательная open-source игра-песочница с развитой автоматизацией и логикой.

---

## 📜 Лицензия / License
MIT License. Free for open-source and community use.
