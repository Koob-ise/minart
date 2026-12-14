/**
 * MinArt Internationalization (i18n) Module.
 * Default language: English ('en').
 * Supported languages: English ('en'), Russian ('ru').
 */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MinArtI18n = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const TRANSLATIONS = {
    en: {
      // Header
      "app.title": "Mindustry Art & Light",
      "app.badge": "Mindcode v8 Ready",
      "nav.drawing": "🎨 Drawing Studio",
      "nav.drawing.title": "Draw pixel art directly in your browser with real-time in-game preview",
      "nav.schematic": "Schematic (.msch)",
      "nav.schematic.title": "Open existing Mindustry schematic (.msch or Base64 code)",
      "nav.github.title": "MinArt GitHub Repository",
      "nav.credits": "Credits",
      "nav.credits.title": "Credits & Acknowledgements",

      // Upload Panel
      "panel.image.title": "Image or Schematic",
      "dropzone.text": "Drag & drop an image or ready .msch schematic here",
      "dropzone.subtext": "Supports image files (PNG, JPG, WebP...) and schematic files (.msch)",
      "dropzone.paste": "or press <span class=\"kbd-badge\">Ctrl + V</span> to paste from clipboard",
      "btn.draw": "🎨 Draw",
      "btn.draw.title": "Draw pixel art online in browser",
      "btn.paste": "📋 Paste",
      "btn.paste.title": "Paste image or schematic string from clipboard (Ctrl+V)",
      "btn.schematic": "📂 Schematic",
      "btn.schematic.title": "Open existing schematic (.msch or Base64 code)",
      "sample.label": "Samples:",
      "sample.router": "🔄 Router",
      "sample.processor": "⚡ Processor",
      "sample.cat": "🐱 Cat",

      // Dimensions Panel
      "panel.dimensions.title": "Schematic Dimensions",
      "panel.dimensions.max": "Max 128×128",
      "dim.width": "Width (X)",
      "dim.height": "Height (Y)",
      "dim.aspect": "Maintain aspect ratio (1:1)",
      "grid.title": "Display / Canvas Grid",
      "grid.cols": "Columns (X)",
      "grid.rows": "Rows (Y)",
      "grid.bezels": "Display bezels (preview)",

      // Dithering & Colors
      "panel.dither.title": "Dithering & Colors",
      "dither.algorithm": "Dithering Algorithm",
      "dither.none": "None (Exact Clean Colors)",
      "dither.floyd": "Floyd-Steinberg (Smooth gradients)",
      "dither.jarvis": "Jarvis-Judice-Ninke (High quality)",
      "dither.stucki": "Stucki (Crisp details)",
      "dither.atkinson": "Atkinson (Apple style / pixel art)",
      "dither.bayer4": "Ordered Bayer 4×4 (Retro pattern)",
      "dither.bayer8": "Ordered Bayer 8×8 (Fine pattern)",
      "dither.blue": "Blue Noise (Natural organic grain)",
      "dither.strength": "Dither Strength",
      "color.metric": "Color Distance Metric",
      "color.cielab": "CIELAB ΔE (Human perception)",
      "color.rgb": "Euclidean RGB (Fast, geometric)",
      "resample.method": "Image Resampling",
      "resample.nearest": "Nearest Neighbor (Pixelated)",
      "resample.bilinear": "Bilinear (Smooth scaling)",
      "resample.bicubic": "Bicubic (Sharp & detailed)",
      "adjustments.title": "Color Adjustments",
      "adjust.brightness": "Brightness",
      "adjust.contrast": "Contrast",
      "adjust.saturation": "Saturation",
      "transparency.title": "Transparency & Air Mode",
      "alpha.transparent": "Transparent (Empty air in schematic)",
      "alpha.black": "Replace alpha with Black background",
      "alpha.white": "Replace alpha with White background",
      "alpha.coal": "Replace alpha with Coal block",
      "alpha.threshold": "Alpha Threshold",
      "blocktype.title": "Target Block Type in Mindustry",
      "block.sorter": "📦 Item Sorter (@sorter — 22 items)",
      "block.inverted": "🔄 Inverted Sorter (@inverted-sorter)",
      "block.illuminator": "💡 Illuminator Light (@illuminator — TrueColor RGB)",
      "block.canvas": "🎨 Canvas 12×12 (@canvas — Erekir, 8 colors)",
      "block.largecanvas": "🖼️ Large Canvas 24×24 (@large-canvas — Erekir, 16 colors)",
      "block.display": "🖥️ Processor + Logic Display 80×80 (@logic-display)",
      "block.largedisplay": "📺 Processor + Large Display 176×176 (@large-logic-display)",

      // Palette Section
      "palette.title": "Allowed Items Palette",
      "palette.all": "All (22)",
      "palette.serpulo": "Serpulo",
      "palette.erekir": "Erekir",
      "palette.custom": "Custom",
      "palette.reset": "Reset",
      "palette.selectAll": "Select All",

      // View Modes
      "view.simulation": "In-Game Blocks",
      "view.map": "On Map",
      "tool.mapNight": "Night mode on map (Toggle)",
      "tool.bezels": "Display bezels (Toggle)",
      "tool.grid": "Toggle grid",
      "tool.zoomOut": "Zoom out",
      "tool.zoomIn": "Zoom in",
      "tool.resetView": "Reset zoom",
      "tool.downloadPng": "PNG",
      "tool.downloadPng.title": "Save preview as PNG",

      // Stats
      "stat.grid": "Grid:",
      "stat.blocks.sorter": "Sorters:",
      "stat.blocks.illuminator": "Illuminators:",
      "stat.blocks.canvas": "Canvases 12×12:",
      "stat.blocks.largecanvas": "Large Canvases 24×24:",
      "stat.blocks.display": "Displays wall:",
      "stat.air": "Air:",
      "stat.hint": "Mouse wheel: Zoom | Drag: Pan",
      "stat.usedItems": "Used Mindustry Items:",

      // Schematic Metadata
      "meta.title": "Mindustry Schematic Metadata",
      "meta.name": "Schematic Name",
      "meta.name.hint": "(default filename)",
      "meta.name.placeholder": "Schematic name...",
      "meta.tag": "Category / In-Game Tag",
      "meta.tag.hint": "(shown in schematic list)",
      "meta.tag.placeholder": "art, display, pixelart...",

      // Export Output
      "output.b64.title": "Mindustry Clipboard String",
      "output.b64.copy": "Copy for Game",
      "output.b64.hint": "Copy this code and in game press: <b>Schematics (T) → Import from Clipboard</b>",
      "output.sdf.title": "Mindcode Schemacode Source",
      "output.sdf.copy": "Copy Schemacode",
      "output.sdf.hint": "Compatible with <b>Mindcode CLI</b> compiler and <b>mindcode.herokuapp.com</b>",
      "output.mlog.title": "Logic Display Microcode (MLOG)",
      "output.mlog.copy": "Copy MLOG",
      "output.mlog.hint": "Paste into processor in game. Multi-display walls automatically link processors to their screens.",

      // Instructions Panel
      "instr.title": "How to Use the Generated Schematic",
      "instr.step1.num": "STEP 1",
      "instr.step1.title": "Copying",
      "instr.step1.desc": "Click 'Copy for Game' button (copies official Mindustry Base64 schematic code).",
      "instr.step2.num": "STEP 2",
      "instr.step2.title": "Paste into Game",
      "instr.step2.desc": "Open Mindustry, open Schematics (key <b>T</b>) and select 'Import from clipboard'.",
      "instr.step3.num": "STEP 3",
      "instr.step3.title": "Place in World",
      "instr.step3.desc": "Your schematic is ready! Place it on the map — colored blocks form your artwork.",
      "instr.step4.num": "STEP 4",
      "instr.step4.title": "Mindcode Integration",
      "instr.step4.desc": "Schemacode source can be compiled or embedded into larger schematics with logic processors.",

      // Credits Section
      "credits.section.title": "Project Repository & Acknowledgements",
      "credits.section.desc": "MinArt is an open source pixel art and schematic compiler built for the Mindustry gaming community. We are deeply grateful to the authors of open-source projects whose algorithms and inspirations make this tool possible:",
      "credits.mindcode.title": "Mindcode Project",
      "credits.mindcode.badge": "Acknowledgements",
      "credits.mindcode.desc": "Special thanks to <b>cardillan</b> for the open specification of Mindustry binary schematics (.msch) and the <b>Schemacode</b> syntax.",
      "credits.mindcode.repoLink": "Mindcode Repository →",
      "credits.mindcode.appLink": "Mindcode Web App →",
      "credits.mindustry.title": "Anuke/Mindustry",
      "credits.mindustry.badge": "Official Game",
      "credits.mindustry.desc": "The sandbox tower defense game by <b>Anuken</b>. Built with love for the Mindustry automation and logic community.",
      "credits.mindustry.link": "Mindustry on GitHub (Anuke/Mindustry) ↗",
      "credits.minart.title": "MinArt Repository",
      "credits.minart.badge": "This Project",
      "credits.minart.desc": "Official open source repository. Standalone pixel art compiler and viewer for Mindustry.",
      "credits.minart.link": "GitHub: Koob-ise/minart →",

      // Footer
      "footer.copyright": "© 2026 <b>MinArt</b> — Pixel Art and Schematic Generator for Mindustry",
      "footer.mindcode": "Inspired by Mindcode",

      // Item Breakdown & Pixel Inspector
      "breakdown.title": "Build Cost (Resources):",
      "breakdown.illuminator": "💡 Full-color RGB lighting (TrueColor 24-bit)",
      "breakdown.display": "🖥️ Digital video screen TrueColor RGB (MLOG draw rect / draw color)",
      "pixel.air": "Empty (Air)",
      "pixel.light": "Light:",
      "pixel.color": "Color:",
      "pixel.canvas": "Canvas:",
      "pixel.coords": "Coords:",
      "stat.instructionsCount": "Instructions:",

      // Schematic Viewer Modal
      "modal.schem.title": "View Mindustry Schematic",
      "modal.schem.tabPaste": "📋 Paste Code / Base64",
      "modal.schem.tabFile": "📁 Upload .msch File",
      "modal.schem.hint": "Paste schematic string from clipboard (starts with <code>bXNja...</code>) or Schemacode:",
      "modal.schem.pasteBtn": "📋 Paste from Clipboard",
      "modal.schem.loadBtn": "View Schematic",
      "modal.schem.fileHint": "Select a Mindustry schematic file (.msch)",
      "modal.schem.fileSub": "Drag and drop the file here or click the button below",
      "modal.schem.fileBrowse": "Browse .msch file",

      // Drawing Studio Modal
      "studio.title": "Pixel Art Drawing Studio",
      "studio.badge": "Mindustry Online Editor",
      "studio.grid": "Grid:",
      "studio.pencil": "Pencil",
      "studio.pencil.title": "Pencil (B)",
      "studio.bucket": "Fill",
      "studio.bucket.title": "Bucket Fill (G)",
      "studio.eraser": "Eraser",
      "studio.eraser.title": "Eraser / Air (E)",
      "studio.eyedropper": "Picker",
      "studio.eyedropper.title": "Eyedropper (I)",
      "studio.size": "Size:",
      "studio.undo.title": "Undo (Ctrl+Z)",
      "studio.redo.title": "Redo (Ctrl+Y)",
      "studio.clear.title": "Clear Canvas",
      "studio.grid.title": "Toggle pixel grid",
      "studio.zoomOut.title": "Zoom out",
      "studio.zoomIn.title": "Zoom in",
      "studio.customRgb": "🎨 Custom RGB",
      "studio.customRgb.title": "Pick custom RGB color (for illuminators and displays)",
      "studio.air": "🚫 Air",
      "studio.air.title": "Transparency / Air (no block placed)",
      "studio.preview.title": "🎮 In-Game View",
      "studio.live": "Live Preview",
      "studio.live.title": "Updates synchronously with every brush stroke",
      "studio.mode.blocks": "👾 Blocks",
      "studio.mode.map": "🗺️ Map",
      "studio.blocktype": "Block type:",
      "studio.stat.dim": "Dimensions",
      "studio.stat.blocks": "Blocks",
      "studio.stat.air": "Air / empty",
      "studio.btn.copy": "Copy Schematic for Game",
      "studio.btn.copy.title": "Copy schematic to clipboard (paste in Mindustry with Ctrl+V)",
      "studio.btn.apply": "Apply to Editor",
      "studio.btn.apply.title": "Transfer artwork into main app editor",
      "studio.btn.download.title": "Download .msch file",

      // Items names
      "item.copper": "Copper",
      "item.lead": "Lead",
      "item.metaglass": "Metaglass",
      "item.graphite": "Graphite",
      "item.sand": "Sand",
      "item.coal": "Coal",
      "item.titanium": "Titanium",
      "item.thorium": "Thorium",
      "item.scrap": "Scrap",
      "item.silicon": "Silicon",
      "item.plastanium": "Plastanium",
      "item.phase-fabric": "Phase Fabric",
      "item.surge-alloy": "Surge Alloy",
      "item.spore-pod": "Spore Pod",
      "item.blast-compound": "Blast Compound",
      "item.pyratite": "Pyratite",
      "item.beryllium": "Beryllium",
      "item.tungsten": "Tungsten",
      "item.oxide": "Oxide",
      "item.carbide": "Carbide",
      "item.fissile-matter": "Fissile Matter",
      "item.dormant-cyst": "Dormant Cyst",

      // Tooltips & Toasts
      "toast.copied": "Copied to clipboard!",
      "toast.copiedGame": "Schematic copied! In game press 'Import from Clipboard' (T)",
      "toast.applied": "Artwork applied to main editor!",
      "toast.reading": "Reading schematic...",
      "toast.loaded": "Schematic loaded successfully!",
      "toast.error": "Could not process schematic",
      "loading.code": "⏳ Generating new schematic...",

      // Video to Display Tab
      "tab.image": "🖼️ Image",
      "tab.video": "🎬 Video to Display",
      "video.panel.upload": "🎬 Video File",
      "video.dropzone.text": "Drag & drop a video file here or click to browse",
      "video.dropzone.subtext": "Supports MP4, WebM, MOV (browser-decoded)",
      "video.panel.trim": "✂️ Trim & Framing",
      "video.trim.start": "Start (sec)",
      "video.trim.end": "End (sec)",
      "video.fit.label": "Display Framing (176×176)",
      "video.fit.contain": "Contain (Fit with background bars)",
      "video.fit.cover": "Cover (Crop edges to fill 1:1)",
      "video.fit.stretch": "Stretch (Fill 1:1)",
      "video.panel.perf": "⚡ Speed & Processor Limit",
      "video.overdrive.label": "Overdrive Dome (300 ips vs 120)",
      "video.overdrive.hint": "2.5× processor speed. Place an Overdrive Dome next to the schematic in-game.",
      "video.fps.label": "Frame Rate (FPS)",
      "video.res.label": "Grid Resolution",
      "video.autoclamp": "Auto-limit sliders to fit 500 processors",
      "video.procs.est": "Estimated Processors:",
      "video.panel.color": "🎨 Color Correction & Palette",
      "video.color.reset": "Reset",
      "video.color.gamma": "Gamma",
      "video.palette.count": "Palette Colors",
      "video.palette.recalc": "Re-extract",
      "video.palette.bghint": "Click a swatch to set it as the background / initial clear color.",
      "video.player.play": "Play",
      "video.player.pause": "Pause",
      "video.player.original": "👁 Original",
      "video.empty.hint": "Upload a video to preview color correction & Mindustry display output",
      "video.stat.procs": "Processors:",
      "video.stat.display": "Display:",
      "video.stat.frames": "Frames:",
      "video.stat.speed": "Speed:",
      "video.btn.generate": "⚡ Generate Schematic (.msch)",
      "video.btn.cancel": "Cancel",
      "video.btn.autofit": "🔧 Auto-fit to 499 procs",
      "video.output.title": "🎬 Generated Video Schematic"
    },

    ru: {
      // Header
      "app.title": "Mindustry Art & Light",
      "app.badge": "Mindcode v8 Ready",
      "nav.drawing": "🎨 Рисовалка",
      "nav.drawing.title": "Нарисовать арт прямо в браузере с живым просмотром в игре",
      "nav.schematic": "Просмотр схемы (.msch)",
      "nav.schematic.title": "Открыть готовую схему Mindustry (.msch или код Base64)",
      "nav.github.title": "Репозиторий MinArt на GitHub",
      "nav.credits": "Благодарности",
      "nav.credits.title": "Благодарности и источники",

      // Upload Panel
      "panel.image.title": "Изображение или схема",
      "dropzone.text": "Перетащите сюда картинку или готовую схему .msch",
      "dropzone.subtext": "Поддерживает картинки (PNG, JPG, WebP...) и файлы схем (.msch)",
      "dropzone.paste": "или нажмите <span class=\"kbd-badge\">Ctrl + V</span> для быстрой вставки",
      "btn.draw": "🎨 Рисовать",
      "btn.draw.title": "Нарисовать арт онлайн в браузере",
      "btn.paste": "📋 Вставить",
      "btn.paste.title": "Вставить изображение или код схемы из буфера обмена (Ctrl+V)",
      "btn.schematic": "📂 Схема",
      "btn.schematic.title": "Открыть готовую схему (.msch или код Base64)",
      "sample.label": "Примеры:",
      "sample.router": "🔄 Роутер",
      "sample.processor": "⚡ Процессор",
      "sample.cat": "🐱 Кот",

      // Dimensions Panel
      "panel.dimensions.title": "Размеры схемы",
      "panel.dimensions.max": "Макс 128×128",
      "dim.width": "Ширина (X)",
      "dim.height": "Высота (Y)",
      "dim.aspect": "Сохранять пропорции (1:1)",
      "grid.title": "Сетка экранов / холстов",
      "grid.cols": "Колонки (X)",
      "grid.rows": "Строки (Y)",
      "grid.bezels": "Рамки дисплеев (предпросмотр)",

      // Dithering & Colors
      "panel.dither.title": "Дизеринг и цвета",
      "dither.algorithm": "Алгоритм сглаживания",
      "dither.none": "Без дизеринга (Чёткие чистые цвета)",
      "dither.floyd": "Floyd-Steinberg (Плавные переходы)",
      "dither.jarvis": "Jarvis-Judice-Ninke (Высокое качество)",
      "dither.stucki": "Stucki (Чёткие контуры)",
      "dither.atkinson": "Atkinson (в стиле Apple / пиксель-арт)",
      "dither.bayer4": "Ordered Bayer 4×4 (Узорная сетка)",
      "dither.bayer8": "Ordered Bayer 8×8 (Мелкая сетка)",
      "dither.blue": "Blue Noise (Естественный органический шум)",
      "dither.strength": "Сила дизеринга",
      "color.metric": "Цветовое пространство",
      "color.cielab": "CIELAB ΔE (Восприятие человеком)",
      "color.rgb": "Евклидово RGB (Быстрое)",
      "resample.method": "Масштабирование",
      "resample.nearest": "Nearest Neighbor (Пиксельное)",
      "resample.bilinear": "Bilinear (Сглаженное)",
      "resample.bicubic": "Bicubic (Чёткое)",
      "adjustments.title": "Коррекция изображения",
      "adjust.brightness": "Яркость",
      "adjust.contrast": "Контраст",
      "adjust.saturation": "Насыщенность",
      "transparency.title": "Прозрачность и режим воздуха",
      "alpha.transparent": "Прозрачность (Пустые клетки в схеме)",
      "alpha.black": "Заменить альфа-канал на Чёрный фон",
      "alpha.white": "Заменить альфа-канал на Белый фон",
      "alpha.coal": "Заменить прозрачность на уголь (Coal)",
      "alpha.threshold": "Порог отсечения прозрачности",
      "blocktype.title": "Тип используемого блока в Mindustry",
      "block.sorter": "📦 Сортировщик (@sorter — 22 предмета)",
      "block.inverted": "🔄 Инвертированный сортировщик (@inverted-sorter)",
      "block.illuminator": "💡 Источник света (@illuminator — TrueColor RGB)",
      "block.canvas": "🎨 Холст 12×12 (@canvas — Эрекир, 8 цветов)",
      "block.largecanvas": "🖼️ Большой холст 24×24 (@large-canvas — Эрекир, 16 цветов)",
      "block.display": "🖥️ Процессор + Дисплей 80×80 (@logic-display)",
      "block.largedisplay": "📺 Процессор + Большой дисплей 176×176 (@large-logic-display)",

      // Palette Section
      "palette.title": "Палитра разрешённых предметов",
      "palette.all": "Все (22)",
      "palette.serpulo": "Серпуло",
      "palette.erekir": "Эрекир",
      "palette.custom": "Своя",
      "palette.reset": "Сброс",
      "palette.selectAll": "Выбрать все",

      // View Modes
      "view.simulation": "Блоки в игре",
      "view.map": "На карте",
      "tool.mapNight": "Ночной свет на карте (Вкл/Выкл)",
      "tool.bezels": "Рамки экранов (Вкл/Выкл)",
      "tool.grid": "Вкл/Выкл сетку",
      "tool.zoomOut": "Отдалить",
      "tool.zoomIn": "Приблизить",
      "tool.resetView": "Сбросить масштаб",
      "tool.downloadPng": "PNG",
      "tool.downloadPng.title": "Сохранить превью",

      // Stats
      "stat.grid": "Сетка:",
      "stat.blocks.sorter": "Сортировщиков:",
      "stat.blocks.illuminator": "Источников света:",
      "stat.blocks.canvas": "Холстов 12×12:",
      "stat.blocks.largecanvas": "Больших холстов 24×24:",
      "stat.blocks.display": "Схема экранов:",
      "stat.air": "Воздух:",
      "stat.hint": "Колесико мыши: зум | Перетаскивание: панорама",
      "stat.usedItems": "Использованные предметы:",

      // Schematic Metadata
      "meta.title": "Метаданные схемы в Mindustry",
      "meta.name": "Название схемы",
      "meta.name.hint": "(по умолчанию имя файла)",
      "meta.name.placeholder": "Название схемы...",
      "meta.tag": "Категория / Тег в игре",
      "meta.tag.hint": "(отображается в списке схем)",
      "meta.tag.placeholder": "art, display, pixelart...",

      // Export Output
      "output.b64.title": "Схема для Mindustry (Буфер обмена)",
      "output.b64.copy": "Копировать для игры",
      "output.b64.hint": "Скопируйте и в игре нажмите: <b>Схемы (T) → Импорт из буфера обмена</b>",
      "output.sdf.title": "Исходный код Schemacode (Mindcode)",
      "output.sdf.copy": "Копировать Schemacode",
      "output.sdf.hint": "Совместимо с компилятором <b>Mindcode CLI</b> и <b>mindcode.herokuapp.com</b>",
      "output.mlog.title": "Код процессора Logic Display (MLOG)",
      "output.mlog.copy": "Копировать MLOG",
      "output.mlog.hint": "Вставьте в процессор в игре. Для видеостен процессоры связываются автоматически.",

      // Instructions Panel
      "instr.title": "Как использовать созданную схему",
      "instr.step1.num": "ШАГ 1",
      "instr.step1.title": "Копирование",
      "instr.step1.desc": "Нажмите кнопку «Копировать для игры» (сохранится Base64-код официального формата схемы Mindustry).",
      "instr.step2.num": "ШАГ 2",
      "instr.step2.title": "Вставка в игру",
      "instr.step2.desc": "Зайдите в Mindustry, откройте Схемы (клавиша <b>T</b>) и выберите «Импортировать из буфера обмена».",
      "instr.step3.num": "ШАГ 3",
      "instr.step3.title": "Установка в мире",
      "instr.step3.desc": "Схема готова! Разместите её на карте — цветные сортировщики образуют ваше изображение.",
      "instr.step4.num": "ШАГ 4",
      "instr.step4.title": "Mindcode интеграция",
      "instr.step4.desc": "Schemacode-код можно скомпилировать или встроить в более крупные схемы с процессорами логики.",

      // Credits Section
      "credits.section.title": "Репозиторий проекта & Благодарности",
      "credits.section.desc": "MinArt — это открытый проект генерации пиксель-арта и схем для сообщества игроков Mindustry. Мы искренне благодарим авторов проектов с открытым исходным кодом, чьи наработки и вдохновение легли в основу этого сервиса:",
      "credits.mindcode.title": "Mindcode Project",
      "credits.mindcode.badge": "Благодарность",
      "credits.mindcode.desc": "Особая благодарность автору <b>cardillan</b> за открытую спецификацию бинарных схем Mindustry (.msch) и синтаксис языка <b>Schemacode</b>.",
      "credits.mindcode.repoLink": "Репозиторий Mindcode →",
      "credits.mindcode.appLink": "Mindcode Web App →",
      "credits.mindustry.title": "Anuke/Mindustry",
      "credits.mindustry.badge": "Официальная игра",
      "credits.mindustry.desc": "Замечательная игра в жанре «песочница + tower defense» от <b>Anuken</b>. Создано с любовью к сообществу логики и автоматизации Mindustry.",
      "credits.mindustry.link": "Mindustry на GitHub (Anuke/Mindustry) ↗",
      "credits.minart.title": "MinArt Repository",
      "credits.minart.badge": "Этот проект",
      "credits.minart.desc": "Официальный открытый репозиторий проекта. Автономный генератор и вьюер пиксель-арта для Mindustry.",
      "credits.minart.link": "github.com/Koob-ise/minart →",

      // Footer
      "footer.copyright": "© 2026 <b>MinArt</b> — Генератор схем и пиксель-арта для Mindustry",
      "footer.mindcode": "Вдохновлено Mindcode",

      // Item Breakdown & Pixel Inspector
      "breakdown.title": "Ресурсы для постройки:",
      "breakdown.illuminator": "💡 Полноцветная RGB-подсветка (TrueColor 24-bit)",
      "breakdown.display": "🖥️ Цифровой видеоэкран TrueColor RGB (MLOG draw rect / draw color)",
      "pixel.air": "Пусто (Воздух)",
      "pixel.light": "Свет:",
      "pixel.color": "Цвет:",
      "pixel.canvas": "Холст:",
      "pixel.coords": "Коорд:",
      "stat.instructionsCount": "Инструкций:",

      // Schematic Viewer Modal
      "modal.schem.title": "Просмотр готовой схемы Mindustry",
      "modal.schem.tabPaste": "📋 Вставить код / Base64",
      "modal.schem.tabFile": "📁 Загрузить файл .msch",
      "modal.schem.hint": "Вставьте строку схемы из буфера обмена (начинается с <code>bXNja...</code>) или код Schemacode:",
      "modal.schem.pasteBtn": "📋 Вставить из буфера",
      "modal.schem.loadBtn": "Просмотреть схему",
      "modal.schem.fileHint": "Выберите файл схемы (.msch)",
      "modal.schem.fileSub": "Перетащите файл сюда или нажмите кнопку ниже",
      "modal.schem.fileBrowse": "Выбрать файл .msch",

      // Drawing Studio Modal
      "studio.title": "Рисовалка пиксель-арта",
      "studio.badge": "Онлайн-редактор Mindustry",
      "studio.grid": "Сетка:",
      "studio.pencil": "Карандаш",
      "studio.pencil.title": "Карандаш (B)",
      "studio.bucket": "Заливка",
      "studio.bucket.title": "Заливка (G)",
      "studio.eraser": "Ластик",
      "studio.eraser.title": "Ластик / Воздух (E)",
      "studio.eyedropper": "Пипетка",
      "studio.eyedropper.title": "Пипетка (I)",
      "studio.size": "Размер:",
      "studio.undo.title": "Отменить (Ctrl+Z)",
      "studio.redo.title": "Повторить (Ctrl+Y)",
      "studio.clear.title": "Очистить холст",
      "studio.grid.title": "Сетка пикселей",
      "studio.zoomOut.title": "Отдалить",
      "studio.zoomIn.title": "Приблизить",
      "studio.customRgb": "🎨 Свой RGB",
      "studio.customRgb.title": "Выбрать произвольный RGB цвет (для светильников и дисплеев)",
      "studio.air": "🚫 Воздух",
      "studio.air.title": "Прозрачность / Воздух (нет блока)",
      "studio.preview.title": "🎮 Вид в игре",
      "studio.live": "Живое превью",
      "studio.live.title": "Синхронизация при каждом движении кисти",
      "studio.mode.blocks": "👾 Блоки",
      "studio.mode.map": "🗺️ Карта",
      "studio.blocktype": "Тип блока:",
      "studio.stat.dim": "Размер схемы",
      "studio.stat.blocks": "Блоков",
      "studio.stat.air": "Воздух / пусто",
      "studio.btn.copy": "Скопировать схему для игры",
      "studio.btn.copy.title": "Скопировать схему для игры (Ctrl+V в Mindustry)",
      "studio.btn.apply": "Применить в редактор",
      "studio.btn.apply.title": "Перенести арт в основной конвертер",
      "studio.btn.download.title": "Скачать файл .msch",

      // Items names
      "item.copper": "Медь",
      "item.lead": "Свинец",
      "item.metaglass": "Метастекло",
      "item.graphite": "Графит",
      "item.sand": "Песок",
      "item.coal": "Уголь",
      "item.titanium": "Титан",
      "item.thorium": "Торий",
      "item.scrap": "Металлолом",
      "item.silicon": "Кремний",
      "item.plastanium": "Пластаний",
      "item.phase-fabric": "Фазовая ткань",
      "item.surge-alloy": "Кинетический сплав",
      "item.spore-pod": "Споры",
      "item.blast-compound": "Взрывчатка",
      "item.pyratite": "Пиротит",
      "item.beryllium": "Бериллий",
      "item.tungsten": "Вольфрам",
      "item.oxide": "Оксид",
      "item.carbide": "Карбид",
      "item.fissile-matter": "Делящийся мат.",
      "item.dormant-cyst": "Спящая циста",

      // Tooltips & Toasts
      "toast.copied": "Скопировано в буфер обмена!",
      "toast.copiedGame": "Схема скопирована! В игре нажмите 'Импорт из буфера' (T)",
      "toast.applied": "Арт перенесен в основной редактор!",
      "toast.reading": "Чтение схемы...",
      "toast.loaded": "Схема успешно загружена!",
      "toast.error": "Не удалось обработать схему",
      "loading.code": "⏳ Генерация новой схемы...",

      // Video to Display Tab
      "tab.image": "🖼️ Изображение",
      "tab.video": "🎬 Видео на дисплей",
      "video.panel.upload": "🎬 Видеофайл",
      "video.dropzone.text": "Перетащите видео сюда или нажмите для выбора",
      "video.dropzone.subtext": "Поддерживаются MP4, WebM, MOV (декодирование в браузере)",
      "video.panel.trim": "✂️ Обрезка и вписывание",
      "video.trim.start": "Начало (сек)",
      "video.trim.end": "Конец (сек)",
      "video.fit.label": "Вписывание в дисплей (176×176)",
      "video.fit.contain": "Вписать (с фоновыми полями)",
      "video.fit.cover": "Заполнить (обрезка краёв 1:1)",
      "video.fit.stretch": "Растянуть (1:1)",
      "video.panel.perf": "⚡ Скорость и лимит процов",
      "video.overdrive.label": "Купол ускорения (300 инстр./с вместо 120)",
      "video.overdrive.hint": "Скорость процессоров 2.5×. Поставьте купол рядом со схемой в игре.",
      "video.fps.label": "Частота кадров (FPS)",
      "video.res.label": "Разрешение сетки",
      "video.autoclamp": "Авто-ограничение ползунков под 500 процов",
      "video.procs.est": "Оценка процессоров:",
      "video.panel.color": "🎨 Цветокор и палитра",
      "video.color.reset": "Сбросить",
      "video.color.gamma": "Гамма",
      "video.palette.count": "Цветов в палитре",
      "video.palette.recalc": "Пересчитать",
      "video.palette.bghint": "Нажмите на цвет, чтобы задать его как фон / начальную заливку.",
      "video.player.play": "Воспр.",
      "video.player.pause": "Пауза",
      "video.player.original": "👁 Оригинал",
      "video.empty.hint": "Загрузите видео для предпросмотра цветокора и вывода на дисплей",
      "video.stat.procs": "Процессоры:",
      "video.stat.display": "Дисплей:",
      "video.stat.frames": "Кадры:",
      "video.stat.speed": "Скорость:",
      "video.btn.generate": "⚡ Сгенерировать схему (.msch)",
      "video.btn.cancel": "Отмена",
      "video.btn.autofit": "🔧 Подогнать под 499 процов",
      "video.output.title": "🎬 Готовая видео-схема"
    }
  };

  // Default language is English
  let currentLanguage = "en";

  try {
    const saved = localStorage.getItem("minart_lang");
    if (saved === "ru" || saved === "en") {
      currentLanguage = saved;
    }
  } catch (e) {
    currentLanguage = "en";
  }

  function t(key, fallback = "") {
    const langDict = TRANSLATIONS[currentLanguage] || TRANSLATIONS.en;
    if (langDict && langDict[key] !== undefined) {
      return langDict[key];
    }
    const fallbackDict = TRANSLATIONS.en;
    if (fallbackDict && fallbackDict[key] !== undefined) {
      return fallbackDict[key];
    }
    return fallback || key;
  }

  function setLanguage(lang) {
    if (lang !== "en" && lang !== "ru") lang = "en";
    currentLanguage = lang;
    try {
      localStorage.setItem("minart_lang", lang);
    } catch (e) {}

    document.documentElement.lang = lang;

    // 1. Text elements with data-i18n
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.dataset.i18n;
      const text = t(key);
      if (text) {
        if (text.includes("<") && text.includes(">")) {
          el.innerHTML = text;
        } else if (el.querySelector("svg")) {
          const textNodes = Array.from(el.childNodes).filter(n => n.nodeType === Node.TEXT_NODE && n.nodeValue.trim().length > 0);
          if (textNodes.length > 0) {
            textNodes[textNodes.length - 1].nodeValue = " " + text;
          } else {
            el.appendChild(document.createTextNode(" " + text));
          }
        } else {
          el.textContent = text;
        }
      }
    });

    // 2. Titles with data-i18n-title
    document.querySelectorAll("[data-i18n-title]").forEach((el) => {
      const key = el.dataset.i18nTitle;
      const title = t(key);
      if (title) el.title = title;
    });

    // 3. Placeholders with data-i18n-placeholder
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.dataset.i18nPlaceholder;
      const ph = t(key);
      if (ph) el.placeholder = ph;
    });

    // 4. Update language switcher button states
    const btnEn = document.getElementById("langBtnEn");
    const btnRu = document.getElementById("langBtnRu");
    if (btnEn) btnEn.classList.toggle("active", lang === "en");
    if (btnRu) btnRu.classList.toggle("active", lang === "ru");

    // 5. Notify components
    window.dispatchEvent(new CustomEvent("minartLanguageChanged", { detail: { lang } }));
  }

  function getLanguage() {
    return currentLanguage;
  }

  function initSwitcherButtons() {
    const btnEn = document.getElementById("langBtnEn");
    const btnRu = document.getElementById("langBtnRu");
    if (btnEn) {
      btnEn.addEventListener("click", () => setLanguage("en"));
    }
    if (btnRu) {
      btnRu.addEventListener("click", () => setLanguage("ru"));
    }
  }

  // Auto initialize on DOM ready
  if (typeof document !== "undefined") {
    const runInit = () => {
      initSwitcherButtons();
      setLanguage(currentLanguage);
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", runInit);
    } else {
      runInit();
    }
  }

  return {
    t,
    setLanguage,
    getLanguage,
    TRANSLATIONS
  };
});
