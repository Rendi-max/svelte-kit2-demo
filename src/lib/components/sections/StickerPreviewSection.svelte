<script lang="ts">
  import { onMount } from "svelte";
  import {
    ClickSpark,
    GradientText,
    Magnet,
    SpotlightCard,
    StarBorder,
  } from "$lib/components/svelte-bits";
  import {
    decodeGifFrames,
    encodeGifAsync,
    type GifFrameInput,
  } from "$lib/utils/gifEncoder";
  import {
    BRUSH_BLEND_MODES,
    COLOR_PALETTES,
    DEFAULT_IMAGE_ADJUSTMENTS,
    TINT_BLEND_MODES,
    buildCombinedCssFilter,
    normalizeHexColor,
    rgbToHex,
    type BrushBlendMode,
    type BrushPoint,
    type BrushStroke,
    type BrushTool,
    type DrawableBrushTool,
    type ImageAdjustments,
    type PaletteId,
  } from "$lib/utils/colorPalettes";
  import {
    compositeBrushLayers,
    generateSprayDots,
    getActiveBrushBuckets,
    renderBrushBucket,
  } from "$lib/utils/brushCanvas";

  interface StickerFilter {
    id: string;
    label: string;
    cssFilter: string;
    accent: string;
  }

  interface TextLayer {
    id: number;
    content: string;
    x: number;
    y: number;
    fontSize: number;
    boxWidth: number;
    boxHeight: number;
    color: string;
    bgColor: string;
    fontFamily: "sans" | "serif" | "mono";
    bold: boolean;
    italic: boolean;
    uppercase: boolean;
    stroke: boolean;
    rotation: number;
  }

  interface EmojiLayer {
    id: number;
    symbol: string;
    x: number;
    y: number;
    size: number;
    rotation: number;
  }

  type DragTarget = { kind: "text" | "emoji"; id: number } | null;

  type ResizeHandle = "e" | "w" | "n" | "s" | "ne" | "nw" | "se" | "sw";

  interface TextResizeState {
    id: number;
    handle: ResizeHandle;
    startClientX: number;
    startClientY: number;
    startWidth: number;
    startHeight: number;
    startFontSize: number;
    measuredHeightPct: number;
    rotationRad: number;
  }

  interface DecodedVideoFrameLike {
    displayWidth: number;
    displayHeight: number;
    duration?: number | null;
    close: () => void;
  }

  interface BrowserImageDecoderInstance {
    tracks: {
      ready: Promise<void>;
      selectedTrack?: { frameCount?: number } | null;
    };
    decode: (options?: {
      frameIndex?: number;
    }) => Promise<{ image: DecodedVideoFrameLike }>;
    close: () => void;
  }

  interface BrowserImageDecoderConstructor {
    new (init: {
      data: BufferSource;
      type: string;
    }): BrowserImageDecoderInstance;
    isTypeSupported: (type: string) => Promise<boolean>;
  }

  interface VideoFrameCallbackMetadata {
    mediaTime: number;
    presentedFrames: number;
  }

  interface VideoWithRVFC extends HTMLVideoElement {
    requestVideoFrameCallback: (
      cb: (
        now: DOMHighResTimeStamp,
        metadata: VideoFrameCallbackMetadata,
      ) => void,
    ) => number;
    cancelVideoFrameCallback?: (handle: number) => void;
  }

  type DrawableSource =
    | HTMLImageElement
    | HTMLVideoElement
    | HTMLCanvasElement
    | (CanvasImageSource & { displayWidth?: number; displayHeight?: number });

  const FILTERS: StickerFilter[] = [
    { id: "original", label: "Original", cssFilter: "none", accent: "#38bdf8" },
    {
      id: "retro",
      label: "Retro Pop",
      cssFilter: "contrast(1.18) saturate(1.5) sepia(0.22)",
      accent: "#fbbf24",
    },
    {
      id: "cyber",
      label: "Neon Cyber",
      cssFilter: "contrast(1.28) saturate(1.65) hue-rotate(18deg)",
      accent: "#00d8ff",
    },
    {
      id: "sunset",
      label: "Sunset Warm",
      cssFilter: "brightness(1.06) saturate(1.4) sepia(0.14)",
      accent: "#fb7185",
    },
    {
      id: "mono",
      label: "Mono Noir",
      cssFilter: "grayscale(1) contrast(1.32)",
      accent: "#e2e8f0",
    },
  ];

  const EMOJI_PALETTE = [
    "😎",
    "🔥",
    "⚡",
    "✨",
    "🎨",
    "🚀",
    "❤️",
    "😂",
    "🎉",
    "👑",
  ];
  const TEXT_COLORS = [
    "#ffffff",
    "#0f172a",
    "#ff3e00",
    "#00d8ff",
    "#fbbf24",
    "#34d399",
  ];
  const BRUSH_TOOLS: { id: BrushTool; label: string; short: string }[] = [
    { id: "pen", label: "Kuas", short: "Halus" },
    { id: "tint", label: "Pewarna", short: "Tint" },
    { id: "highlighter", label: "Stabilo", short: "Mark" },
    { id: "spray", label: "Semprot", short: "Spray" },
    { id: "line", label: "Garis", short: "Line" },
    { id: "rect", label: "Kotak", short: "Rect" },
    { id: "circle", label: "Lingkaran", short: "Oval" },
    { id: "eraser", label: "Penghapus", short: "Hapus" },
    { id: "eyedropper", label: "Pipet", short: "Ambil" },
  ];
  const BRUSH_TOOL_LABELS: Record<BrushTool, string> = {
    pen: "Kuas Halus",
    tint: "Pewarna Gambar",
    highlighter: "Stabilo",
    spray: "Semprot",
    line: "Garis",
    rect: "Kotak",
    circle: "Lingkaran",
    eraser: "Penghapus",
    eyedropper: "Pipet Warna",
  };
  const TEXT_SIZE_PRESETS = [
    { label: "S", size: 20 },
    { label: "M", size: 30 },
    { label: "L", size: 44 },
    { label: "XL", size: 60 },
  ];
  const TEXT_HANDLES: { id: ResizeHandle; label: string; className: string }[] =
    [
      {
        id: "w",
        label: "Atur lebar kiri kotak teks",
        className:
          "-left-1.5 top-1/2 h-5 w-2 -translate-y-1/2 cursor-ew-resize border",
      },
      {
        id: "e",
        label: "Atur lebar kanan kotak teks",
        className:
          "-right-1.5 top-1/2 h-5 w-2 -translate-y-1/2 cursor-ew-resize border",
      },
      {
        id: "n",
        label: "Atur tinggi atas kotak teks",
        className:
          "left-1/2 -top-1.5 h-2 w-5 -translate-x-1/2 cursor-ns-resize border",
      },
      {
        id: "s",
        label: "Atur tinggi bawah kotak teks",
        className:
          "left-1/2 -bottom-1.5 h-2 w-5 -translate-x-1/2 cursor-ns-resize border",
      },
      {
        id: "nw",
        label: "Skala sudut kiri atas kotak teks",
        className: "-left-1.5 -top-1.5 h-3 w-3 cursor-nwse-resize border-2",
      },
      {
        id: "ne",
        label: "Skala sudut kanan atas kotak teks",
        className: "-right-1.5 -top-1.5 h-3 w-3 cursor-nesw-resize border-2",
      },
      {
        id: "sw",
        label: "Skala sudut kiri bawah kotak teks",
        className: "-left-1.5 -bottom-1.5 h-3 w-3 cursor-nesw-resize border-2",
      },
      {
        id: "se",
        label: "Skala sudut kanan bawah kotak teks",
        className: "-right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize border-2",
      },
    ];
  const TEXT_BGS = [
    { label: "Transparan", value: "transparent" },
    { label: "Gelap", value: "rgba(10, 10, 18, 0.72)" },
    { label: "Putih", value: "rgba(255, 255, 255, 0.92)" },
    { label: "Oranye", value: "rgba(255, 62, 0, 0.88)" },
    { label: "Cyan", value: "rgba(0, 216, 255, 0.85)" },
  ];

  // State upload media lokal
  let fileInputEl = $state<HTMLInputElement | null>(null);
  let viewportEl = $state<HTMLDivElement | null>(null);
  let canvasEl = $state<HTMLDivElement | null>(null);
  let imageEl = $state<HTMLImageElement | null>(null);
  let videoEl = $state<HTMLVideoElement | null>(null);

  // State Zoom & Pan kanvas saat edit (tidak memengaruhi hasil export)
  let canvasZoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let panMode = $state(false);
  let spaceHeld = $state(false);
  let panDrag = $state<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  let mediaFile = $state<File | null>(null);
  let mediaUrl = $state<string | null>(null);
  let mediaType = $state<"image" | "video" | null>(null);
  let mediaName = $state("");
  let uploadError = $state("");
  let isDraggingFile = $state(false);
  let videoPaused = $state(false);

  // State editor layer & tab
  let activeTab = $state<"text" | "emoji" | "brush" | "filter">("text");
  let selectedFilterId = $state("original");
  let showStickerBorder = $state(true);

  // State Brush / Kuas & Color Palette
  let activePaletteId = $state<PaletteId>("vibrant");
  let recentColors = $state<string[]>([
    "#ff3e00",
    "#00d8ff",
    "#fbbf24",
    "#34d399",
  ]);
  let hexColorInput = $state("#ff3e00");
  let brushStrokes = $state<BrushStroke[]>([]);
  let redoBrushStrokes = $state<BrushStroke[]>([]);
  let brushRenderVersion = $state(0);
  let brushTool = $state<BrushTool>("pen");
  let lastDrawTool = $state<DrawableBrushTool>("pen");
  let brushBlendMode = $state<BrushBlendMode>("source-over");
  let brushShapeFill = $state(false);
  let brushColor = $state("#ff3e00");
  let brushSize = $state(10);
  let brushOpacity = $state(100);
  let brushGlow = $state(false);
  let brushDrawEnabled = $state(true);
  let activeStrokeId = $state<number | null>(null);
  let brushCursor = $state<{ x: number; y: number; visible: boolean }>({
    x: 0,
    y: 0,
    visible: false,
  });

  // State Color Grading & Color Tint gambar
  let imageAdj = $state<ImageAdjustments>({ ...DEFAULT_IMAGE_ADJUSTMENTS });

  let nextLayerId = 3;
  let textLayers = $state<TextLayer[]>([
    {
      id: 1,
      content: "Astaga Suki!",
      x: 50,
      y: 80,
      fontSize: 30,
      boxWidth: 78,
      boxHeight: 0,
      color: "#ffffff",
      bgColor: "rgba(10, 10, 18, 0.72)",
      fontFamily: "sans",
      bold: true,
      italic: false,
      uppercase: true,
      stroke: true,
      rotation: 0,
    },
  ]);
  let selectedTextId = $state<number | null>(1);

  let emojiLayers = $state<EmojiLayer[]>([]);
  let selectedEmojiId = $state<number | null>(2);
  let customEmojiInput = $state("");

  let dragTarget = $state<DragTarget>(null);
  let resizeState = $state<TextResizeState | null>(null);
  let gifFps = $state<12 | 15 | 20>(15);
  let gifMaxDuration = $state<2 | 3.5 | 5>(3.5);
  let exportStatus = $state("");
  let isExportingGif = $state(false);

  const activeFilter = $derived(
    FILTERS.find((f) => f.id === selectedFilterId) ?? FILTERS[0],
  );
  const combinedCssFilter = $derived(
    buildCombinedCssFilter(activeFilter.cssFilter, imageAdj),
  );
  const activePalette = $derived(
    COLOR_PALETTES.find((p) => p.id === activePaletteId) ?? COLOR_PALETTES[0],
  );
  const activeBrushBuckets = $derived(getActiveBrushBuckets(brushStrokes));
  const selectedText = $derived(
    textLayers.find((t) => t.id === selectedTextId) ?? null,
  );
  const selectedEmoji = $derived(
    emojiLayers.find((e) => e.id === selectedEmojiId) ?? null,
  );
  const isPanActive = $derived(
    Boolean(mediaUrl) && canvasZoom > 1 && (panMode || spaceHeld),
  );
  const isBrushDrawingMode = $derived(
    activeTab === "brush" &&
      brushDrawEnabled &&
      Boolean(mediaUrl) &&
      !isPanActive,
  );
  const isShapeTool = $derived(
    brushTool === "line" || brushTool === "rect" || brushTool === "circle",
  );
  const hasImageAdjustments = $derived(
    selectedFilterId !== "original" ||
      imageAdj.brightness !== 100 ||
      imageAdj.contrast !== 100 ||
      imageAdj.saturation !== 100 ||
      imageAdj.hueRotate !== 0 ||
      imageAdj.sepia > 0 ||
      imageAdj.tintOpacity > 0,
  );

  onMount(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "Space" && !isTypingTarget(event.target)) {
        if (mediaUrl && canvasZoom > 1) {
          event.preventDefault();
          spaceHeld = true;
        }
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        spaceHeld = false;
      }
    };
    const onWindowBlur = () => {
      spaceHeld = false;
      panDrag = null;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onWindowBlur);
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    };
  });

  function clamp(val: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, val));
  }

  function setMediaFile(file: File) {
    uploadError = "";
    const isImg = file.type.startsWith("image/");
    const isVid = file.type.startsWith("video/");

    if (!isImg && !isVid) {
      uploadError =
        "Format tidak didukung. Pilih file foto (PNG/JPG/WebP/GIF) atau video (MP4/WebM).";
      return;
    }

    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    mediaFile = file;
    mediaUrl = URL.createObjectURL(file);
    mediaType = isImg ? "image" : "video";
    mediaName = file.name;
    videoPaused = false;
    exportStatus = "";
    resetCanvasView();
  }

  function clearMedia() {
    if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    mediaFile = null;
    mediaUrl = null;
    mediaType = null;
    mediaName = "";
    uploadError = "";
    exportStatus = "";
    resetCanvasView();
    if (fileInputEl) fileInputEl.value = "";
  }

  // Kontrol Zoom In / Zoom Out & Pan kanvas saat mengedit
  function clampPan(
    x: number,
    y: number,
    zoom: number,
  ): { x: number; y: number } {
    if (zoom <= 1) return { x: 0, y: 0 };
    const size = viewportEl?.clientWidth || 340;
    const maxOffset = (size * (zoom - 1)) / 2;
    return {
      x: clamp(x, -maxOffset, maxOffset),
      y: clamp(y, -maxOffset, maxOffset),
    };
  }

  function setCanvasZoom(nextZoom: number) {
    const rounded = Math.round(clamp(nextZoom, 1, 3.5) * 100) / 100;
    canvasZoom = rounded;
    const clamped = clampPan(panX, panY, rounded);
    panX = clamped.x;
    panY = clamped.y;
    if (rounded <= 1) panMode = false;
  }

  function resetCanvasView() {
    canvasZoom = 1;
    panX = 0;
    panY = 0;
    panMode = false;
    panDrag = null;
  }

  function handleViewportWheel(event: WheelEvent) {
    if (!mediaUrl || (!event.ctrlKey && !event.metaKey)) return;
    event.preventDefault();
    const step = event.deltaY < 0 ? 0.25 : -0.25;
    setCanvasZoom(canvasZoom + step);
  }

  function startPan(event: PointerEvent) {
    const shouldPan =
      canvasZoom > 1 && (panMode || spaceHeld || event.button === 1);
    if (!shouldPan) return;
    event.preventDefault();
    event.stopPropagation();
    panDrag = {
      startX: event.clientX,
      startY: event.clientY,
      origX: panX,
      origY: panY,
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function movePan(event: PointerEvent) {
    if (!panDrag) return;
    const next = clampPan(
      panDrag.origX + (event.clientX - panDrag.startX),
      panDrag.origY + (event.clientY - panDrag.startY),
      canvasZoom,
    );
    panX = next.x;
    panY = next.y;
  }

  function stopPan() {
    panDrag = null;
  }

  function handleFileInput(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) setMediaFile(file);
  }

  function handleCanvasDrop(event: DragEvent) {
    event.preventDefault();
    isDraggingFile = false;
    const file = event.dataTransfer?.files?.[0];
    if (file) setMediaFile(file);
  }

  function toggleVideoPlayback() {
    if (!videoEl) return;
    if (videoEl.paused) {
      void videoEl.play();
      videoPaused = false;
    } else {
      videoEl.pause();
      videoPaused = true;
    }
  }

  // CRUD Layer Teks
  function addTextLayer() {
    const id = nextLayerId++;
    const offset = (textLayers.length % 4) * 8;
    textLayers.push({
      id,
      content: `Teks ${textLayers.length + 1}`,
      x: 50,
      y: clamp(24 + offset, 15, 85),
      fontSize: 28,
      boxWidth: 72,
      boxHeight: 0,
      color: "#ffffff",
      bgColor: "transparent",
      fontFamily: "sans",
      bold: true,
      italic: false,
      uppercase: true,
      stroke: true,
      rotation: 0,
    });
    selectedTextId = id;
    activeTab = "text";
  }

  function removeTextLayer(id: number) {
    textLayers = textLayers.filter((t) => t.id !== id);
    if (selectedTextId === id) {
      selectedTextId = textLayers[0]?.id ?? null;
    }
  }

  // CRUD Layer Emoji
  function addEmojiLayer(symbol: string) {
    const clean = symbol.trim();
    if (!clean) return;
    const id = nextLayerId++;
    const offset = (emojiLayers.length % 5) * 9;
    emojiLayers.push({
      id,
      symbol: clean,
      x: clamp(28 + offset, 15, 85),
      y: clamp(26 + offset, 15, 85),
      size: 52,
      rotation: 0,
    });
    selectedEmojiId = id;
    activeTab = "emoji";
  }

  function addCustomEmoji() {
    if (!customEmojiInput.trim()) return;
    addEmojiLayer(customEmojiInput.trim());
    customEmojiInput = "";
  }

  function removeEmojiLayer(id: number) {
    emojiLayers = emojiLayers.filter((e) => e.id !== id);
    if (selectedEmojiId === id) {
      selectedEmojiId = emojiLayers[0]?.id ?? null;
    }
  }

  function clearAllEmojis() {
    emojiLayers = [];
    selectedEmojiId = null;
  }

  // Drag-and-drop posisi teks & emoji langsung di kanvas
  function startLayerDrag(
    kind: "text" | "emoji",
    id: number,
    event: PointerEvent,
  ) {
    if (resizeState) return;
    event.stopPropagation();
    dragTarget = { kind, id };
    if (kind === "text") {
      selectedTextId = id;
      activeTab = "text";
    } else {
      selectedEmojiId = id;
      activeTab = "emoji";
    }
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function moveLayerDrag(event: PointerEvent) {
    if (!dragTarget || !canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const xPct = Math.round(
      clamp(((event.clientX - rect.left) / rect.width) * 100, 5, 95),
    );
    const yPct = Math.round(
      clamp(((event.clientY - rect.top) / rect.height) * 100, 5, 95),
    );

    if (dragTarget.kind === "text") {
      const item = textLayers.find((t) => t.id === dragTarget?.id);
      if (item) {
        item.x = xPct;
        item.y = yPct;
      }
    } else {
      const item = emojiLayers.find((e) => e.id === dragTarget?.id);
      if (item) {
        item.x = xPct;
        item.y = yPct;
      }
    }
  }

  function stopLayerDrag() {
    dragTarget = null;
  }

  function adjustTextSize(delta: number) {
    if (!selectedText) return;
    selectedText.fontSize = clamp(selectedText.fontSize + delta, 12, 84);
  }

  function setTextSize(value: number) {
    if (!selectedText || !Number.isFinite(value)) return;
    selectedText.fontSize = clamp(Math.round(value), 12, 84);
  }

  function resetTextBox() {
    if (!selectedText) return;
    selectedText.boxWidth = 78;
    selectedText.boxHeight = 0;
  }

  // Scale & resize container kotak teks langsung di kanvas (ala Canva)
  function startTextResize(
    id: number,
    handle: ResizeHandle,
    event: PointerEvent,
  ) {
    event.preventDefault();
    event.stopPropagation();
    const item = textLayers.find((t) => t.id === id);
    if (!item || !canvasEl) return;

    selectedTextId = id;
    activeTab = "text";

    const canvasRect = canvasEl.getBoundingClientRect();
    const parentRect = (
      event.currentTarget as HTMLElement
    ).parentElement?.getBoundingClientRect();
    const measuredHeightPct =
      parentRect && canvasRect.height > 0
        ? clamp((parentRect.height / canvasRect.height) * 100, 8, 85)
        : 16;

    resizeState = {
      id,
      handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startWidth: item.boxWidth,
      startHeight: item.boxHeight,
      startFontSize: item.fontSize,
      measuredHeightPct,
      rotationRad: (item.rotation * Math.PI) / 180,
    };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }

  function moveTextResize(event: PointerEvent) {
    if (!resizeState || !canvasEl) return;
    const item = textLayers.find((t) => t.id === resizeState?.id);
    if (!item) return;

    const rect = canvasEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dxPct =
      ((event.clientX - resizeState.startClientX) / rect.width) * 100;
    const dyPct =
      ((event.clientY - resizeState.startClientY) / rect.height) * 100;
    const cos = Math.cos(resizeState.rotationRad);
    const sin = Math.sin(resizeState.rotationRad);
    const localDx = dxPct * cos + dyPct * sin;
    const localDy = -dxPct * sin + dyPct * cos;

    const { handle } = resizeState;
    if (handle === "e") {
      item.boxWidth = Math.round(
        clamp(resizeState.startWidth + localDx * 2, 20, 96),
      );
    } else if (handle === "w") {
      item.boxWidth = Math.round(
        clamp(resizeState.startWidth - localDx * 2, 20, 96),
      );
    } else if (handle === "s") {
      const baseH =
        resizeState.startHeight > 0
          ? resizeState.startHeight
          : resizeState.measuredHeightPct;
      item.boxHeight = Math.round(clamp(baseH + localDy * 2, 8, 85));
    } else if (handle === "n") {
      const baseH =
        resizeState.startHeight > 0
          ? resizeState.startHeight
          : resizeState.measuredHeightPct;
      item.boxHeight = Math.round(clamp(baseH - localDy * 2, 8, 85));
    } else {
      const sx = handle.includes("e") ? 1 : -1;
      const sy = handle.includes("s") ? 1 : -1;
      const delta = (localDx * sx + localDy * sy) / 2;
      const scaleFactor = clamp(
        1 + (delta * 2) / Math.max(resizeState.startWidth, 24),
        0.35,
        3.0,
      );
      item.boxWidth = Math.round(
        clamp(resizeState.startWidth * scaleFactor, 20, 96),
      );
      item.fontSize = Math.round(
        clamp(resizeState.startFontSize * scaleFactor, 12, 84),
      );
      if (resizeState.startHeight > 0) {
        item.boxHeight = Math.round(
          clamp(resizeState.startHeight * scaleFactor, 8, 85),
        );
      }
    }
  }

  function stopTextResize() {
    resizeState = null;
  }

  // Handler Color Palette, Brush / Kuas & Color Grading langsung di kanvas
  function recordRecentColor(hex: string) {
    const normalized = normalizeHexColor(hex);
    if (!normalized) return;
    recentColors = [
      normalized,
      ...recentColors.filter((c) => c !== normalized),
    ].slice(0, 8);
  }

  function selectPaletteColor(hex: string, target: "brush" | "tint") {
    const normalized = normalizeHexColor(hex);
    if (!normalized) return;
    if (target === "brush") {
      brushColor = normalized;
      hexColorInput = normalized;
      if (brushTool === "eraser" || brushTool === "eyedropper") {
        brushTool = lastDrawTool;
      }
    } else {
      imageAdj.tintColor = normalized;
      if (imageAdj.tintOpacity === 0) {
        imageAdj.tintOpacity = 35;
      }
    }
    recordRecentColor(normalized);
  }

  function applyHexInput() {
    const normalized = normalizeHexColor(hexColorInput);
    if (!normalized) {
      hexColorInput = brushColor;
      return;
    }
    selectPaletteColor(normalized, "brush");
  }

  function selectBrushTool(tool: BrushTool) {
    const prev = brushTool;
    brushTool = tool;
    if (tool !== "eyedropper") {
      lastDrawTool = tool;
    }
    if (tool === "tint") {
      brushBlendMode = "color";
      brushOpacity = 75;
      brushSize = Math.max(brushSize, 18);
    } else if (tool === "highlighter") {
      brushBlendMode = "multiply";
      brushOpacity = 45;
      brushSize = Math.max(brushSize, 20);
    } else if (
      tool === "pen" ||
      tool === "spray" ||
      tool === "line" ||
      tool === "rect" ||
      tool === "circle"
    ) {
      if (prev === "tint" || prev === "highlighter") {
        brushBlendMode = "source-over";
        brushOpacity = 100;
      }
    }
  }

  function resetImageAdjustments() {
    selectedFilterId = "original";
    imageAdj = { ...DEFAULT_IMAGE_ADJUSTMENTS };
  }

  function drawBucketCanvas(
    node: HTMLCanvasElement,
    params: { bucket: BrushBlendMode; strokes: BrushStroke[]; version: number },
  ) {
    const draw = (p: typeof params) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelSize = Math.round(340 * dpr);
      if (node.width !== pixelSize || node.height !== pixelSize) {
        node.width = pixelSize;
        node.height = pixelSize;
      }
      const ctx = node.getContext("2d");
      if (!ctx) return;
      renderBrushBucket(ctx, pixelSize, p.strokes, p.bucket);
    };
    draw(params);
    return {
      update(nextParams: typeof params) {
        draw(nextParams);
      },
    };
  }

  function sampleColorAtPoint(pt: BrushPoint) {
    const source = mediaType === "video" ? videoEl : imageEl;
    if (!source) return;
    const sampleSize = 340;
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = sampleSize;
    tempCanvas.height = sampleSize;
    const tempCtx = tempCanvas.getContext("2d", { willReadFrequently: true });
    if (!tempCtx) return;

    drawCompositeFrame(tempCtx, sampleSize, source, null);
    const sx = Math.round(clamp((pt.x / 100) * sampleSize, 0, sampleSize - 1));
    const sy = Math.round(clamp((pt.y / 100) * sampleSize, 0, sampleSize - 1));
    try {
      const px = tempCtx.getImageData(sx, sy, 1, 1).data;
      const hex = rgbToHex(px[0], px[1], px[2]);
      selectPaletteColor(hex, "brush");
      exportStatus = `Warna diambil dari gambar: ${hex.toUpperCase()}`;
    } catch {
      exportStatus = "Gagal mengambil warna dari area tersebut.";
    }
    brushTool = lastDrawTool;
  }

  function getCanvasPercentPoint(event: PointerEvent): BrushPoint | null {
    if (!canvasEl) return null;
    const rect = canvasEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x =
      Math.round(
        clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100) * 100,
      ) / 100;
    const y =
      Math.round(
        clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100) * 100,
      ) / 100;
    return { x, y };
  }

  function updateBrushCursor(event: PointerEvent) {
    const pt = getCanvasPercentPoint(event);
    if (!pt) return;
    brushCursor = { x: pt.x, y: pt.y, visible: true };
  }

  function startBrushStroke(event: PointerEvent) {
    if (event.button === 1) {
      startPan(event);
      return;
    }
    if (!isBrushDrawingMode) return;
    const pt = getCanvasPercentPoint(event);
    if (!pt) return;
    event.preventDefault();
    event.stopPropagation();

    if (brushTool === "eyedropper") {
      sampleColorAtPoint(pt);
      return;
    }

    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    brushCursor = { x: pt.x, y: pt.y, visible: true };

    const id = nextLayerId++;
    const effectiveBlend: BrushBlendMode =
      brushTool === "eraser" ? "source-over" : brushBlendMode;

    const stroke: BrushStroke = {
      id,
      tool: brushTool,
      points: [pt],
      sprayDots:
        brushTool === "spray" ? generateSprayDots(pt, brushSize) : undefined,
      color: brushColor,
      size: brushSize,
      opacity: brushTool === "eraser" ? 1 : brushOpacity / 100,
      glow: brushTool === "eraser" ? false : brushGlow,
      blendMode: effectiveBlend,
      shapeFill:
        brushTool === "rect" || brushTool === "circle"
          ? brushShapeFill
          : undefined,
    };

    brushStrokes.push(stroke);
    redoBrushStrokes = [];
    activeStrokeId = id;
    brushRenderVersion += 1;
  }

  function moveBrushStroke(event: PointerEvent) {
    if (panDrag) {
      movePan(event);
      return;
    }
    updateBrushCursor(event);
    if (activeStrokeId === null) return;
    const pt = getCanvasPercentPoint(event);
    if (!pt) return;
    const stroke = brushStrokes.find((s) => s.id === activeStrokeId);
    if (!stroke) return;

    if (
      stroke.tool === "line" ||
      stroke.tool === "rect" ||
      stroke.tool === "circle"
    ) {
      if (stroke.points.length === 1) {
        stroke.points.push(pt);
      } else {
        stroke.points[1] = pt;
      }
      brushRenderVersion += 1;
      return;
    }

    if (stroke.tool === "spray") {
      const last = stroke.points[stroke.points.length - 1];
      if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.45) {
        stroke.points.push(pt);
        const nextDots = generateSprayDots(pt, stroke.size);
        if (!stroke.sprayDots) {
          stroke.sprayDots = nextDots;
        } else if (stroke.sprayDots.length < 3600) {
          stroke.sprayDots.push(...nextDots);
        }
        brushRenderVersion += 1;
      }
      return;
    }

    const last = stroke.points[stroke.points.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.3) {
      stroke.points.push(pt);
      brushRenderVersion += 1;
    }
  }

  function stopBrushStroke() {
    panDrag = null;
    activeStrokeId = null;
  }

  function undoBrushStroke() {
    if (brushStrokes.length === 0) return;
    const popped = brushStrokes[brushStrokes.length - 1];
    brushStrokes = brushStrokes.slice(0, -1);
    redoBrushStrokes = [...redoBrushStrokes, popped];
    brushRenderVersion += 1;
  }

  function redoBrushStroke() {
    if (redoBrushStrokes.length === 0) return;
    const restored = redoBrushStrokes[redoBrushStrokes.length - 1];
    redoBrushStrokes = redoBrushStrokes.slice(0, -1);
    brushStrokes = [...brushStrokes, restored];
    brushRenderVersion += 1;
  }

  function clearBrushStrokes() {
    brushStrokes = [];
    redoBrushStrokes = [];
    brushRenderVersion += 1;
  }

  // Helper wrap teks multi-baris sesuai lebar kotak container
  function wrapCanvasText(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
  ): string[] {
    const lines: string[] = [];
    const paragraphs = text.split(/\r?\n/);

    for (const para of paragraphs) {
      const words = para.split(/\s+/).filter(Boolean);
      if (words.length === 0) {
        lines.push("");
        continue;
      }
      let current = "";
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
          continue;
        }
        if (current) lines.push(current);
        if (ctx.measureText(word).width <= maxWidth) {
          current = word;
        } else {
          let chunk = "";
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        }
      }
      if (current) lines.push(current);
    }

    return lines.length > 0 ? lines : [text];
  }

  // Helper render frame gabungan ke Canvas (untuk PNG & GIF)
  function drawRoundedRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function getSourceDimensions(source: DrawableSource): {
    w: number;
    h: number;
  } {
    if (source instanceof HTMLVideoElement) {
      return { w: source.videoWidth, h: source.videoHeight };
    }
    if (source instanceof HTMLImageElement) {
      return { w: source.naturalWidth, h: source.naturalHeight };
    }
    if ("displayWidth" in source && typeof source.displayWidth === "number") {
      return { w: source.displayWidth, h: source.displayHeight ?? 0 };
    }
    if (source instanceof HTMLCanvasElement) {
      return { w: source.width, h: source.height };
    }
    return { w: 0, h: 0 };
  }

  function drawCompositeFrame(
    ctx: CanvasRenderingContext2D,
    size: number,
    source: DrawableSource,
    animPhase: number | null = null,
    scratchCanvas?: HTMLCanvasElement,
  ) {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#070510";
    ctx.fillRect(0, 0, size, size);

    const borderW = showStickerBorder ? Math.round(size * 0.025) : 0;
    const cornerR = showStickerBorder ? Math.round(size * 0.1) : 0;
    const innerSize = size - borderW * 2;

    ctx.save();
    drawRoundedRectPath(ctx, borderW, borderW, innerSize, innerSize, cornerR);
    ctx.clip();

    // Hitung center-crop (cover) agar foto/video/GIF animasi tidak gepeng
    const { w: srcW, h: srcH } = getSourceDimensions(source);
    if (srcW > 0 && srcH > 0) {
      const srcRatio = srcW / srcH;
      let sx = 0;
      let sy = 0;
      let sSize = srcW;
      if (srcRatio > 1) {
        sSize = srcH;
        sx = (srcW - srcH) / 2;
      } else {
        sSize = srcW;
        sy = (srcH - srcW) / 2;
      }
      // Tambah efek pulse ringan khusus foto statis agar ikut terasa hidup di GIF
      if (animPhase !== null) {
        const zoom = 1 + 0.035 * Math.sin(animPhase * Math.PI * 2);
        const cropSize = sSize / zoom;
        sx += (sSize - cropSize) / 2;
        sy += (sSize - cropSize) / 2;
        sSize = cropSize;
      }
      ctx.filter = combinedCssFilter;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        source as CanvasImageSource,
        sx,
        sy,
        sSize,
        sSize,
        borderW,
        borderW,
        innerSize,
        innerSize,
      );
      ctx.filter = "none";
    }

    // Lapisan Color Tint keseluruhan gambar (dari Color Palette)
    if (imageAdj.tintOpacity > 0) {
      ctx.save();
      ctx.globalCompositeOperation = imageAdj.tintBlend;
      ctx.globalAlpha = imageAdj.tintOpacity / 100;
      ctx.fillStyle = imageAdj.tintColor;
      ctx.fillRect(0, 0, size, size);
      ctx.restore();
    }

    const scaleRatio = size / 340;

    // Gambar seluruh coretan & pewarnaan BrushStroke sesuai blendMode
    compositeBrushLayers(ctx, size, brushStrokes, scratchCanvas);

    // Gambar seluruh EmojiLayer
    for (let i = 0; i < emojiLayers.length; i++) {
      const layer = emojiLayers[i];
      const px = (layer.x / 100) * size;
      const py = (layer.y / 100) * size;
      const bounce =
        animPhase !== null
          ? 1 + 0.09 * Math.sin(animPhase * Math.PI * 2 + i * 1.1)
          : 1;
      const drawSize = layer.size * scaleRatio * bounce;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((layer.rotation * Math.PI) / 180);
      ctx.font = `${drawSize}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 8 * scaleRatio;
      ctx.fillText(layer.symbol, 0, 0);
      ctx.restore();
    }

    // Gambar seluruh TextLayer
    for (let i = 0; i < textLayers.length; i++) {
      const layer = textLayers[i];
      const label = layer.uppercase
        ? layer.content.toUpperCase()
        : layer.content;
      if (!label.trim()) continue;

      const px = (layer.x / 100) * size;
      const bobY =
        animPhase !== null
          ? Math.sin(animPhase * Math.PI * 2 + i) * (3 * scaleRatio)
          : 0;
      const py = (layer.y / 100) * size + bobY;
      const fontPx = layer.fontSize * scaleRatio;

      const fontFamilyCss =
        layer.fontFamily === "serif"
          ? "Georgia, serif"
          : layer.fontFamily === "mono"
            ? "Consolas, monospace"
            : '"Segoe UI", system-ui, sans-serif';

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate((layer.rotation * Math.PI) / 180);
      ctx.font = `${layer.italic ? "italic " : ""}${layer.bold ? "800 " : "500 "}${fontPx}px ${fontFamilyCss}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      const padX = 10 * scaleRatio;
      const padY = 4 * scaleRatio;
      const containerW = (layer.boxWidth / 100) * size;
      const maxTextW = Math.max(20 * scaleRatio, containerW - padX * 2);
      const lines = wrapCanvasText(ctx, label, maxTextW);
      const lineHeight = fontPx * 1.25;
      const textBlockH = lines.length * lineHeight;
      const boxW = containerW;
      const boxH =
        layer.boxHeight > 0
          ? Math.max((layer.boxHeight / 100) * size, textBlockH + padY * 2)
          : textBlockH + padY * 2;

      if (layer.bgColor !== "transparent") {
        ctx.fillStyle = layer.bgColor;
        drawRoundedRectPath(
          ctx,
          -boxW / 2,
          -boxH / 2,
          boxW,
          boxH,
          8 * scaleRatio,
        );
        ctx.fill();
      }

      const startY = -((lines.length - 1) * lineHeight) / 2;
      for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
        const ly = startY + lineIdx * lineHeight;
        if (layer.stroke) {
          ctx.lineWidth = Math.max(2, fontPx * 0.14);
          ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
          ctx.lineJoin = "round";
          ctx.strokeText(lines[lineIdx], 0, ly);
        }
        ctx.fillStyle = layer.color;
        ctx.fillText(lines[lineIdx], 0, ly);
      }
      ctx.restore();
    }

    ctx.restore();

    // Bingkai die-cut putih
    if (showStickerBorder && borderW > 0) {
      ctx.save();
      drawRoundedRectPath(
        ctx,
        borderW / 2,
        borderW / 2,
        size - borderW,
        size - borderW,
        cornerR,
      );
      ctx.lineWidth = borderW;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
      ctx.restore();
    }
  }

  function triggerDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function downloadPng() {
    const source = mediaType === "video" ? videoEl : imageEl;
    if (!source) return;

    const size = 720;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    drawCompositeFrame(ctx, size, source, null);
    canvas.toBlob((blob) => {
      if (!blob) return;
      triggerDownload(blob, "stickcraft-sticker.png");
      exportStatus = "Foto stiker (PNG 720×720) berhasil diunduh!";
    }, "image/png");
  }

  function seekVideo(vid: HTMLVideoElement, timeSec: number): Promise<void> {
    return new Promise((resolve) => {
      const waitPaint = () => requestAnimationFrame(() => resolve());
      if (Math.abs(vid.currentTime - timeSec) < 0.005) {
        waitPaint();
        return;
      }
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        vid.removeEventListener("seeked", finish);
        waitPaint();
      };
      vid.addEventListener("seeked", finish, { once: true });
      vid.currentTime = timeSec;
      setTimeout(finish, 450);
    });
  }

  async function extractAnimatedImageFrames(
    ctx: CanvasRenderingContext2D,
    size: number,
    file: File,
  ): Promise<GifFrameInput[]> {
    const maxFrames = 64;
    const DecoderCtor = (
      globalThis as unknown as { ImageDecoder?: BrowserImageDecoderConstructor }
    ).ImageDecoder;

    if (
      DecoderCtor &&
      file.type &&
      (await DecoderCtor.isTypeSupported(file.type))
    ) {
      const buffer = await file.arrayBuffer();
      const decoder = new DecoderCtor({ data: buffer, type: file.type });
      try {
        await decoder.tracks.ready;
        const totalFrames = decoder.tracks.selectedTrack?.frameCount ?? 1;
        if (totalFrames > 1) {
          const targetCount = Math.min(totalFrames, maxFrames);
          const step = totalFrames / targetCount;
          const out: GifFrameInput[] = [];

          for (let i = 0; i < targetCount; i++) {
            exportStatus = `Mengekstrak frame animasi ${i + 1}/${targetCount}...`;
            const frameIndex = Math.min(totalFrames - 1, Math.floor(i * step));
            const { image } = await decoder.decode({ frameIndex });
            try {
              const rawDurCs = image.duration
                ? Math.round(image.duration / 10000)
                : 8;
              const frameDelayCs = Math.max(2, Math.round(rawDurCs * step));
              drawCompositeFrame(
                ctx,
                size,
                image as unknown as DrawableSource,
                null,
                scratchCanvas,
              );
              out.push({
                data: ctx.getImageData(0, 0, size, size).data,
                delayCs: frameDelayCs,
              });
            } finally {
              image.close();
            }
            await new Promise((r) => setTimeout(r, 0));
          }
          return out;
        }
      } catch {
        // Fallback ke decoder GIF JS di bawah bila ImageDecoder gagal
      } finally {
        decoder.close();
      }
    }

    const isGifFile =
      file.type === "image/gif" || file.name.toLowerCase().endsWith(".gif");
    if (!isGifFile) return [];

    const decoded = decodeGifFrames(await file.arrayBuffer());
    if (
      decoded.frames.length <= 1 ||
      decoded.width <= 0 ||
      decoded.height <= 0
    ) {
      return [];
    }

    const frameCanvas = document.createElement("canvas");
    frameCanvas.width = decoded.width;
    frameCanvas.height = decoded.height;
    const frameCtx = frameCanvas.getContext("2d");
    if (!frameCtx) return [];

    const imgData = frameCtx.createImageData(decoded.width, decoded.height);
    const total = decoded.frames.length;
    const stride = Math.max(1, Math.ceil(total / maxFrames));
    const sampledIndices: number[] = [];
    const summedDelays: number[] = [];

    let delayAcc = 0;
    for (let idx = 0; idx < total; idx++) {
      delayAcc += decoded.frames[idx].delayCs;
      const isLast = idx === total - 1;
      if (idx % stride === 0 || (isLast && sampledIndices.length === 0)) {
        sampledIndices.push(idx);
        summedDelays.push(delayAcc);
        delayAcc = 0;
      }
    }
    if (delayAcc > 0 && summedDelays.length > 0) {
      summedDelays[summedDelays.length - 1] += delayAcc;
    }

    const out: GifFrameInput[] = [];
    for (let i = 0; i < sampledIndices.length; i++) {
      exportStatus = `Mengekstrak frame GIF ${i + 1}/${sampledIndices.length}...`;
      const srcFrame = decoded.frames[sampledIndices[i]];
      imgData.data.set(srcFrame.data);
      frameCtx.putImageData(imgData, 0, 0);
      drawCompositeFrame(ctx, size, frameCanvas, null, scratchCanvas);
      out.push({
        data: ctx.getImageData(0, 0, size, size).data,
        delayCs: Math.max(2, summedDelays[i]),
      });
      await new Promise((r) => setTimeout(r, 0));
    }

    return out;
  }

  async function captureVideoFramesRealtime(
    ctx: CanvasRenderingContext2D,
    size: number,
    vid: VideoWithRVFC,
    clipDur: number,
    targetFps: number,
  ): Promise<GifFrameInput[]> {
    const minInterval = 1 / targetFps;
    const maxFrames = 75;
    const captured: { data: Uint8ClampedArray; time: number }[] = [];

    await seekVideo(vid, 0);

    let lastCapturedTime = -1;
    let rvfcHandle = 0;
    let timerId = 0;
    let done = false;

    await new Promise<void>((resolve) => {
      const finish = () => {
        if (done) return;
        done = true;
        window.clearTimeout(timerId);
        vid.removeEventListener("ended", onEnded);
        if (rvfcHandle) vid.cancelVideoFrameCallback?.(rvfcHandle);
        resolve();
      };

      const onEnded = () => finish();

      const onFrame = (
        _now: DOMHighResTimeStamp,
        metadata: VideoFrameCallbackMetadata,
      ) => {
        if (done) return;
        if (metadata.mediaTime > clipDur + 0.02 || captured.length >= maxFrames) {
          finish();
          return;
        }

        if (
          lastCapturedTime < 0 ||
          metadata.mediaTime - lastCapturedTime >= minInterval - 0.006
        ) {
          drawCompositeFrame(ctx, size, vid, null, scratchCanvas);
          captured.push({
            data: ctx.getImageData(0, 0, size, size).data,
            time: metadata.mediaTime,
          });
          lastCapturedTime = metadata.mediaTime;
          exportStatus = `Merekam video ${captured.length} frame (${targetFps} FPS)...`;
        }

        if (captured.length >= maxFrames) {
          finish();
          return;
        }
        rvfcHandle = vid.requestVideoFrameCallback(onFrame);
      };

      vid.addEventListener("ended", onEnded, { once: true });
      timerId = window.setTimeout(finish, (clipDur + 2.5) * 1000);
      rvfcHandle = vid.requestVideoFrameCallback(onFrame);
      void vid.play().catch(() => finish());
    });

    if (captured.length < 2) return [];

    const fallbackDelayCs = Math.max(3, Math.round(100 / targetFps));
    return captured.map((entry, idx) => {
      const deltaCs =
        idx < captured.length - 1
          ? Math.round((captured[idx + 1].time - entry.time) * 100)
          : fallbackDelayCs;
      return {
        data: entry.data,
        delayCs: clamp(deltaCs, 3, 25),
      };
    });
  }

  async function downloadGif() {
    const source = mediaType === "video" ? videoEl : imageEl;
    if (!source || isExportingGif) return;

    isExportingGif = true;
    exportStatus = "Menyiapkan frame GIF...";

    const size = 480;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const scratchCanvas = document.createElement("canvas");
    scratchCanvas.width = size;
    scratchCanvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      isExportingGif = false;
      return;
    }

    try {
      let frames: GifFrameInput[] = [];
      let delayCs = Math.max(3, Math.round(100 / gifFps));

      if (mediaType === "video" && videoEl) {
        const vid = videoEl;
        const wasPaused = vid.paused;
        const prevTime = vid.currentTime;
        const prevLoop = vid.loop;
        const prevMuted = vid.muted;
        const prevRate = vid.playbackRate;
        vid.pause();

        const totalDur =
          Number.isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : 2.0;
        const clipDur = Math.min(totalDur, gifMaxDuration);

        const rvfcVid = vid as unknown as Partial<VideoWithRVFC>;
        if (typeof rvfcVid.requestVideoFrameCallback === "function") {
          vid.loop = false;
          vid.muted = true;
          vid.playbackRate = 1;
          try {
            frames = await captureVideoFramesRealtime(
              ctx,
              size,
              rvfcVid as VideoWithRVFC,
              clipDur,
              gifFps,
            );
          } finally {
            vid.pause();
            vid.loop = prevLoop;
            vid.muted = prevMuted;
            vid.playbackRate = prevRate;
          }
        }

        if (frames.length < 2) {
          frames = [];
          const frameCount = Math.min(
            75,
            Math.max(12, Math.round(clipDur * gifFps)),
          );
          delayCs = Math.max(3, Math.round((clipDur / frameCount) * 100));

          for (let i = 0; i < frameCount; i++) {
            exportStatus = `Merekam frame video ${i + 1}/${frameCount}...`;
            const targetTime = (i / frameCount) * clipDur;
            await seekVideo(vid, targetTime);
            drawCompositeFrame(ctx, size, vid, null, scratchCanvas);
            frames.push({
              data: ctx.getImageData(0, 0, size, size).data,
              delayCs,
            });
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        await seekVideo(vid, prevTime);
        if (!wasPaused) void vid.play();
      } else if (imageEl) {
        if (mediaFile) {
          frames = await extractAnimatedImageFrames(ctx, size, mediaFile);
        }
        if (frames.length === 0) {
          const frameCount = 24;
          delayCs = 6;
          for (let i = 0; i < frameCount; i++) {
            exportStatus = `Merender animasi GIF ${i + 1}/${frameCount}...`;
            drawCompositeFrame(ctx, size, imageEl, i / frameCount, scratchCanvas);
            frames.push({
              data: ctx.getImageData(0, 0, size, size).data,
              delayCs,
            });
            await new Promise((r) => setTimeout(r, 0));
          }
        }
      }

      exportStatus = "Menyusun palet warna GIF...";
      await new Promise((r) => setTimeout(r, 0));

      const gifBlob = await encodeGifAsync(
        frames,
        size,
        size,
        delayCs,
        (doneCount, totalCount) => {
          exportStatus = `Mengompresi GIF ${doneCount}/${totalCount} frame...`;
        },
      );
      triggerDownload(gifBlob, "stickcraft-sticker.gif");
      exportStatus = `GIF (${frames.length} frame, ${size}×${size}) berhasil diunduh!`;
    } finally {
      isExportingGif = false;
    }
  }
</script>

<section id="studio" class="mx-auto max-w-6xl px-6 py-20">
  <ClickSpark
    sparkColor={["#ff3e00", "#00d8ff", "#fbbf24", "#34d399"]}
    sparkSize={12}
    sparkRadius={24}
    sparkCount={8}
    duration={420}
  >
    <div class="mb-10 text-center">
      <p
        class="font-mono text-xs font-semibold uppercase tracking-widest text-accent-cyan"
      >
        Local Sticker Studio
      </p>
      <h2 class="mt-2 text-3xl font-extrabold text-white sm:text-4xl">
        <GradientText
          colors={["#ffffff", "#00d8ff", "#ff3e00"]}
          animationSpeed={6}
        >
          Upload Foto / Video & Rancang Stiker
        </GradientText>
      </h2>
      <p class="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
        Pilih foto atau video dari perangkat Anda terlebih dahulu, lalu
        tambahkan beberapa teks dan emoji, geser posisinya langsung di kanvas,
        dan unduh hasilnya sebagai
        <span class="font-semibold text-white">Foto (PNG)</span> atau
        <span class="font-semibold text-accent-cyan">Animasi GIF</span>.
      </p>
    </div>

    <SpotlightCard
      theme="dark"
      spotlightColor={activeFilter.accent}
      intensity={0.25}
      borderGlow={0.65}
      class="border border-white/10 p-6 sm:p-8"
    >
      <input
        bind:this={fileInputEl}
        type="file"
        accept="image/*,video/*"
        onchange={handleFileInput}
        class="hidden"
      />

      <div class="grid items-start gap-8 lg:grid-cols-12">
        <!-- Kolom Kiri: Kanvas Preview & Upload -->
        <div class="flex flex-col items-center lg:col-span-5">
          {#if mediaUrl}
            <!-- Toolbar Zoom In / Zoom Out & Pan Kanvas -->
            <div
              class="mb-3 flex w-full max-w-[340px] items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-2.5 py-1.5"
            >
              <div class="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Zoom out kanvas"
                  disabled={canvasZoom <= 1}
                  onclick={() => setCanvasZoom(canvasZoom - 0.25)}
                  class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/40 text-sm font-bold text-white transition hover:border-accent-cyan disabled:cursor-not-allowed disabled:opacity-40"
                >
                  −
                </button>
                <span
                  class="min-w-[44px] text-center font-mono text-[11px] font-bold text-slate-100"
                >
                  {Math.round(canvasZoom * 100)}%
                </span>
                <button
                  type="button"
                  aria-label="Zoom in kanvas"
                  disabled={canvasZoom >= 3.5}
                  onclick={() => setCanvasZoom(canvasZoom + 0.25)}
                  class="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/40 text-sm font-bold text-white transition hover:border-accent-cyan disabled:cursor-not-allowed disabled:opacity-40"
                >
                  +
                </button>
              </div>

              <input
                type="range"
                aria-label="Skala zoom kanvas"
                min="1"
                max="3.5"
                step="0.05"
                value={canvasZoom}
                oninput={(e) =>
                  setCanvasZoom(
                    Number((e.currentTarget as HTMLInputElement).value),
                  )}
                class="w-20 accent-[#00d8ff] sm:w-24"
              />

              <div class="flex items-center gap-1">
                <button
                  type="button"
                  disabled={canvasZoom <= 1}
                  onclick={() => (panMode = !panMode)}
                  title="Geser tampilan saat zoom aktif (atau tahan Space / klik tengah)"
                  class={[
                    "cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-bold transition disabled:cursor-not-allowed disabled:opacity-40",
                    panMode && canvasZoom > 1
                      ? "border-accent-cyan bg-accent-cyan/25 text-white"
                      : "border-white/15 bg-black/40 text-slate-300 hover:text-white",
                  ]}
                >
                  Geser
                </button>
                {#if canvasZoom > 1}
                  <button
                    type="button"
                    onclick={resetCanvasView}
                    class="cursor-pointer rounded-lg border border-white/15 bg-black/40 px-2 py-1 font-mono text-[10px] font-bold text-slate-300 transition hover:border-svelte hover:text-white"
                  >
                    Reset
                  </button>
                {/if}
              </div>
            </div>
          {/if}

          <div
            bind:this={viewportEl}
            role="region"
            aria-label="Kanvas Editor Stiker"
            onwheel={handleViewportWheel}
            ondragover={(e) => {
              e.preventDefault();
              isDraggingFile = true;
            }}
            ondragleave={() => (isDraggingFile = false)}
            ondrop={handleCanvasDrop}
            class={[
              "relative flex aspect-square w-full max-w-[340px] items-center justify-center overflow-hidden rounded-[2rem] bg-[#0c0818] shadow-2xl transition-all",
              showStickerBorder && mediaUrl
                ? "border-8 border-white"
                : "border-2 border-dashed border-white/20",
              isDraggingFile ? "ring-4 ring-accent-cyan/60" : "",
            ]}
          >
            {#if !mediaUrl}
              <!-- State Kosong: Wajib Upload Foto/Video Lokal Terlebih Dahulu -->
              <button
                type="button"
                onclick={() => fileInputEl?.click()}
                class="flex h-full w-full cursor-pointer flex-col items-center justify-center p-6 text-center transition hover:bg-white/5"
              >
                <div
                  class="flex h-16 w-16 items-center justify-center rounded-2xl border border-svelte/40 bg-svelte/15 text-svelte-light"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.8"
                    class="h-8 w-8"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 16V4m0 0l-4 4m4-4l4 4"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                    />
                    <path
                      d="M4 17v1a2 2 0 002 2h12a2 2 0 002-2v-1"
                      stroke-linecap="round"
                    />
                  </svg>
                </div>
                <span class="mt-4 text-base font-bold text-white">
                  Upload Foto atau Video Lokal
                </span>
                <span class="mt-1.5 text-xs leading-relaxed text-slate-400">
                  Klik di sini atau seret file PNG, JPG, WebP, GIF, MP4, atau
                  WebM dari komputer Anda.
                </span>
                <span
                  class="mt-4 inline-flex rounded-full bg-svelte px-4 py-1.5 text-xs font-bold text-white"
                >
                  Pilih File Media
                </span>
              </button>
            {:else}
              <div
                bind:this={canvasEl}
                class="relative isolate h-full w-full origin-center"
                style:transform={`translate(${panX}px, ${panY}px) scale(${canvasZoom})`}
              >
              <!-- Media Foto / Video yang Diupload -->
              <div
                class="pointer-events-none absolute inset-0 overflow-hidden"
                style:filter={combinedCssFilter}
              >
                {#if mediaType === "video"}
                  <video
                    bind:this={videoEl}
                    src={mediaUrl}
                    autoplay
                    loop
                    muted
                    playsinline
                    class="h-full w-full select-none object-cover"
                  ></video>
                {:else}
                  <img
                    bind:this={imageEl}
                    src={mediaUrl}
                    alt={mediaName}
                    draggable="false"
                    class="h-full w-full select-none object-cover"
                  />
                {/if}
              </div>

              <!-- Overlay Pewarnaan Gambar (Color Tint dari Color Palette) -->
              {#if imageAdj.tintOpacity > 0}
                <div
                  aria-hidden="true"
                  class="pointer-events-none absolute inset-0"
                  style:background-color={imageAdj.tintColor}
                  style:opacity={imageAdj.tintOpacity / 100}
                  style:mix-blend-mode={imageAdj.tintBlend}
                ></div>
              {/if}

              <!-- Render Coretan Brush per Blend Mode (identik dengan PNG/GIF) -->
              {#each activeBrushBuckets as bucket (bucket)}
                <canvas
                  aria-hidden="true"
                  use:drawBucketCanvas={{
                    bucket,
                    strokes: brushStrokes,
                    version: brushRenderVersion,
                  }}
                  class="pointer-events-none absolute inset-0 h-full w-full"
                  style:mix-blend-mode={bucket === "source-over"
                    ? "normal"
                    : bucket}
                ></canvas>
              {/each}

              <!-- Render Semua Layer Emoji (Bisa Drag Langsung) -->
              {#each emojiLayers as emoji (emoji.id)}
                <button
                  type="button"
                  aria-label={`Pindahkan emoji ${emoji.symbol}`}
                  onpointerdown={(e) => startLayerDrag("emoji", emoji.id, e)}
                  onpointermove={moveLayerDrag}
                  onpointerup={stopLayerDrag}
                  onpointercancel={stopLayerDrag}
                  class={[
                    "absolute cursor-grab touch-none select-none rounded-xl p-1 leading-none active:cursor-grabbing",
                    selectedEmojiId === emoji.id && activeTab === "emoji"
                      ? "ring-2 ring-accent-cyan ring-offset-2 ring-offset-black/40"
                      : "",
                  ]}
                  style:left={`${emoji.x}%`}
                  style:top={`${emoji.y}%`}
                  style:transform={`translate(-50%, -50%) rotate(${emoji.rotation}deg)`}
                  style:font-size={`${emoji.size}px`}
                >
                  <span class="drop-shadow-[0_6px_12px_rgba(0,0,0,0.55)]">
                    {emoji.symbol}
                  </span>
                </button>
              {/each}

              <!-- Render Semua Layer Teks (Bisa Drag & Scale Kotak ala Canva) -->
              {#each textLayers as text (text.id)}
                <div
                  role="button"
                  tabindex="0"
                  aria-label={`Edit dan geser teks ${text.content || "TEKS"}`}
                  onpointerdown={(e) => startLayerDrag("text", text.id, e)}
                  onpointermove={moveLayerDrag}
                  onpointerup={stopLayerDrag}
                  onpointercancel={stopLayerDrag}
                  onkeydown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      selectedTextId = text.id;
                      activeTab = "text";
                    }
                  }}
                  class={[
                    "absolute flex cursor-grab touch-none select-none items-center justify-center rounded-lg px-2.5 py-1 text-center leading-tight active:cursor-grabbing",
                    selectedTextId === text.id &&
                    activeTab === "text" &&
                    !isBrushDrawingMode
                      ? "ring-2 ring-svelte"
                      : "",
                  ]}
                  style:left={`${text.x}%`}
                  style:top={`${text.y}%`}
                  style:width={`${text.boxWidth}%`}
                  style:min-height={text.boxHeight > 0
                    ? `${text.boxHeight}%`
                    : undefined}
                  style:transform={`translate(-50%, -50%) rotate(${text.rotation}deg)`}
                  style:font-size={`${text.fontSize}px`}
                  style:color={text.color}
                  style:background-color={text.bgColor}
                  style:font-family={text.fontFamily === "serif"
                    ? "Georgia, serif"
                    : text.fontFamily === "mono"
                      ? "Consolas, monospace"
                      : '"Segoe UI", system-ui, sans-serif'}
                  style:font-weight={text.bold ? "800" : "500"}
                  style:font-style={text.italic ? "italic" : "normal"}
                  style:text-transform={text.uppercase ? "uppercase" : "none"}
                  style:text-shadow={text.stroke
                    ? "-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000, 0 3px 8px rgba(0,0,0,0.7)"
                    : "none"}
                >
                  <span class="w-full break-words whitespace-pre-wrap">
                    {text.content || "TEKS"}
                  </span>

                  {#if selectedTextId === text.id && activeTab === "text" && !isBrushDrawingMode}
                    {#each TEXT_HANDLES as h (h.id)}
                      <button
                        type="button"
                        aria-label={h.label}
                        onpointerdown={(e) => startTextResize(text.id, h.id, e)}
                        onpointermove={moveTextResize}
                        onpointerup={stopTextResize}
                        onpointercancel={stopTextResize}
                        class={`absolute z-10 touch-none rounded-full border-svelte bg-white shadow transition-transform hover:scale-125 ${h.className}`}
                      ></button>
                    {/each}

                    {#if resizeState?.id === text.id}
                      <span
                        class="pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/15 bg-black/85 px-2 py-0.5 font-mono text-[10px] font-bold text-white shadow"
                      >
                        {text.boxWidth}% × {text.boxHeight > 0
                          ? `${text.boxHeight}%`
                          : "Auto"} • {text.fontSize}px
                      </span>
                    {/if}
                  {/if}
                </div>
              {/each}

              {#if isBrushDrawingMode}
                <div
                  role="presentation"
                  class={[
                    "absolute inset-0 z-20 touch-none",
                    brushTool === "eyedropper" || isShapeTool
                      ? "cursor-crosshair"
                      : "cursor-none",
                  ]}
                  onpointerdown={startBrushStroke}
                  onpointermove={moveBrushStroke}
                  onpointerup={stopBrushStroke}
                  onpointercancel={stopBrushStroke}
                  onpointerleave={() => {
                    brushCursor.visible = false;
                  }}
                >
                  {#if brushCursor.visible && brushTool !== "eyedropper" && !isShapeTool}
                    <span
                      aria-hidden="true"
                      class="pointer-events-none absolute rounded-full border-2"
                      style:left={`${brushCursor.x}%`}
                      style:top={`${brushCursor.y}%`}
                      style:width={`${brushSize}px`}
                      style:height={`${brushSize}px`}
                      style:transform="translate(-50%, -50%)"
                      style:border-color={brushTool === "eraser"
                        ? "#ffffff"
                        : brushColor}
                      style:background-color={brushTool === "eraser"
                        ? "rgba(255,255,255,0.18)"
                        : `${brushColor}33`}
                    ></span>
                  {/if}
                </div>
              {/if}
              </div>

              {#if isPanActive}
                <div
                  role="presentation"
                  onpointerdown={startPan}
                  onpointermove={movePan}
                  onpointerup={stopPan}
                  onpointercancel={stopPan}
                  class={[
                    "absolute inset-0 z-30 touch-none",
                    panDrag ? "cursor-grabbing" : "cursor-grab",
                  ]}
                ></div>
              {/if}

              {#if isPanActive}
                <span
                  class="pointer-events-none absolute left-3 top-3 z-40 rounded-full border border-accent-cyan/40 bg-black/80 px-2.5 py-0.5 font-mono text-[10px] font-bold text-accent-cyan shadow"
                >
                  Mode Geser • {Math.round(canvasZoom * 100)}%
                </span>
              {:else if isBrushDrawingMode}
                <span
                  class="pointer-events-none absolute left-3 top-3 z-40 rounded-full border border-violet-400/40 bg-violet-600/85 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white shadow"
                >
                  {BRUSH_TOOL_LABELS[brushTool]}
                </span>
              {/if}

              {#if canvasZoom > 1}
                <span
                  class="pointer-events-none absolute right-3 top-3 z-40 rounded-full border border-white/15 bg-black/75 px-2 py-0.5 font-mono text-[10px] font-bold text-white"
                >
                  {Math.round(canvasZoom * 100)}%
                </span>
              {/if}
            {/if}
          </div>

          {#if uploadError}
            <p class="mt-3 text-center text-xs font-medium text-rose-400">
              {uploadError}
            </p>
          {/if}

          <!-- Tombol Aksi Media & Download -->
          <div
            class="mt-4 flex w-full max-w-[340px] flex-wrap items-center justify-center gap-2.5"
          >
            <button
              type="button"
              onclick={() => fileInputEl?.click()}
              class="cursor-pointer rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:border-accent-cyan/60 hover:bg-white/10"
            >
              {mediaUrl ? "Ganti Media" : "Pilih Foto / Video"}
            </button>

            {#if mediaType === "video"}
              <button
                type="button"
                onclick={toggleVideoPlayback}
                class="cursor-pointer rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
              >
                {videoPaused ? "▶ Putar" : "❚❚ Jeda"}
              </button>
            {/if}

            {#if mediaUrl}
              <button
                type="button"
                onclick={clearMedia}
                class="cursor-pointer rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20"
              >
                Hapus Media
              </button>
            {/if}
          </div>

          {#if mediaUrl}
            <!-- Pengaturan Kelancaran (FPS & Durasi GIF) -->
            <div
              class="mt-4 flex w-full max-w-[340px] flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2"
            >
              <div class="flex items-center gap-1">
                <span class="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                  FPS
                </span>
                {#each [12, 15, 20] as fps (fps)}
                  <button
                    type="button"
                    disabled={isExportingGif}
                    onclick={() => (gifFps = fps as 12 | 15 | 20)}
                    class={[
                      "cursor-pointer rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold transition disabled:opacity-50",
                      gifFps === fps
                        ? "border-accent-cyan bg-accent-cyan/20 text-white"
                        : "border-white/10 bg-white/5 text-slate-300 hover:text-white",
                    ]}
                  >
                    {fps}
                  </button>
                {/each}
              </div>

              {#if mediaType === "video"}
                <div class="flex items-center gap-1">
                  <span class="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                    Durasi
                  </span>
                  {#each [2, 3.5, 5] as dur (dur)}
                    <button
                      type="button"
                      disabled={isExportingGif}
                      onclick={() => (gifMaxDuration = dur as 2 | 3.5 | 5)}
                      class={[
                        "cursor-pointer rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold transition disabled:opacity-50",
                        gifMaxDuration === dur
                          ? "border-svelte bg-svelte/25 text-white"
                          : "border-white/10 bg-white/5 text-slate-300 hover:text-white",
                      ]}
                    >
                      {dur}s
                    </button>
                  {/each}
                </div>
              {/if}
            </div>

            <div class="mt-3 grid w-full max-w-[340px] grid-cols-2 gap-3">
              <Magnet padding={24} magnetStrength={1.6} scale={1.03}>
                <button
                  type="button"
                  disabled={isExportingGif}
                  onclick={downloadPng}
                  class="w-full cursor-pointer rounded-full border border-accent-cyan/40 bg-accent-cyan/15 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-accent-cyan/25 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Download Foto (.PNG)
                </button>
              </Magnet>

              <StarBorder
                as="button"
                type="button"
                disabled={isExportingGif}
                onclick={downloadGif}
                color="#ff3e00"
                trailColor="#00d8ff"
                duration={3.2}
                radius={999}
                theme="dark"
                class="w-full justify-center px-4 py-2.5 text-xs font-bold text-white"
              >
                {isExportingGif ? "Membuat GIF..." : "Download GIF (.GIF)"}
              </StarBorder>
            </div>

            <p class="mt-3 text-center font-mono text-[11px] text-slate-400">
              {exportStatus ||
                (isBrushDrawingMode
                  ? `${BRUSH_TOOL_LABELS[brushTool]} aktif • Ctrl+Scroll untuk zoom`
                  : `File: ${mediaName} • Ctrl+Scroll untuk zoom saat edit`)}
            </p>
          {/if}
        </div>

        <!-- Kolom Kanan: Kontrol Multi-Text, Multi-Emoji & Filter -->
        <div
          class="relative rounded-2xl border border-white/10 bg-black/30 p-5 sm:p-6 lg:col-span-7"
        >
          {#if !mediaUrl}
            <div
              class="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/25 p-8 text-center"
            >
              <span
                class="font-mono text-xs font-semibold uppercase tracking-widest text-svelte-light"
              >
                Langkah 1 Wajib Upload
              </span>
              <h3 class="mt-2 text-xl font-bold text-white">
                Upload Foto atau Video Dulu untuk Mulai Mengedit
              </h3>
              <p class="mt-2 max-w-md text-sm text-slate-400">
                Setelah foto atau video diunggah, panel kontrol untuk menambah
                teks, mengatur gaya font, menambah/menghapus emoji, memasang
                filter, dan export PNG/GIF akan langsung aktif.
              </p>
              <button
                type="button"
                onclick={() => fileInputEl?.click()}
                class="mt-6 cursor-pointer rounded-full bg-svelte px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-svelte/25 transition hover:bg-svelte-light"
              >
                Pilih Foto / Video Lokal
              </button>
            </div>
          {:else}
            <!-- Tab Switcher: Teks | Emoji | Brush | Filter -->
            <div
              class="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4"
            >
              <div
                class="inline-flex flex-wrap rounded-full border border-white/10 bg-white/5 p-1"
              >
                <button
                  type="button"
                  onclick={() => (activeTab = "text")}
                  class={[
                    "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition",
                    activeTab === "text"
                      ? "bg-svelte text-white"
                      : "text-slate-300 hover:text-white",
                  ]}
                >
                  Teks ({textLayers.length})
                </button>
                <button
                  type="button"
                  onclick={() => (activeTab = "emoji")}
                  class={[
                    "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition",
                    activeTab === "emoji"
                      ? "bg-accent-cyan text-slate-950"
                      : "text-slate-300 hover:text-white",
                  ]}
                >
                  Emoji ({emojiLayers.length})
                </button>
                <button
                  type="button"
                  onclick={() => (activeTab = "brush")}
                  class={[
                    "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition",
                    activeTab === "brush"
                      ? "bg-violet-500 text-white"
                      : "text-slate-300 hover:text-white",
                  ]}
                >
                  Brush ({brushStrokes.length})
                </button>
                <button
                  type="button"
                  onclick={() => (activeTab = "filter")}
                  class={[
                    "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition",
                    activeTab === "filter"
                      ? "bg-accent-emerald text-slate-950"
                      : "text-slate-300 hover:text-white",
                  ]}
                >
                  Filter &amp; Warna
                </button>
              </div>

              <div class="flex gap-2">
                <button
                  type="button"
                  onclick={addTextLayer}
                  class="cursor-pointer rounded-lg border border-svelte/40 bg-svelte/15 px-3 py-1.5 text-xs font-semibold text-svelte-light hover:bg-svelte/25"
                >
                  + Tambah Teks
                </button>
              </div>
            </div>

            {#if activeTab === "text"}
              <!-- Daftar Layer Teks -->
              <div class="space-y-5">
                <div class="flex flex-wrap items-center gap-2">
                  {#each textLayers as layer, index (layer.id)}
                    <div
                      class={[
                        "inline-flex items-center gap-1 rounded-full border pl-3 pr-1.5 py-1 text-xs font-semibold transition",
                        selectedTextId === layer.id
                          ? "border-svelte bg-svelte/20 text-white"
                          : "border-white/10 bg-white/5 text-slate-300",
                      ]}
                    >
                      <button
                        type="button"
                        onclick={() => (selectedTextId = layer.id)}
                        class="cursor-pointer truncate max-w-[120px]"
                      >
                        {layer.content || `Teks ${index + 1}`}
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus teks ${layer.content}`}
                        onclick={() => removeTextLayer(layer.id)}
                        class="ml-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-rose-500/30 hover:text-rose-200"
                      >
                        ×
                      </button>
                    </div>
                  {:else}
                    <p class="text-xs text-slate-400">
                      Belum ada teks. Klik <strong class="text-white">
                        + Tambah Teks
                      </strong> untuk membuat teks baru.
                    </p>
                  {/each}
                </div>

                {#if selectedText}
                  <div>
                    <label
                      for="selected-text-input"
                      class="block font-mono text-xs font-semibold uppercase tracking-wider text-slate-300"
                    >
                      Isi Teks Terpilih
                    </label>
                    <input
                      id="selected-text-input"
                      type="text"
                      maxlength={60}
                      bind:value={selectedText.content}
                      placeholder="Ketik teks stiker..."
                      class="mt-2 w-full rounded-xl border border-white/15 bg-black/50 px-4 py-2.5 text-sm font-semibold text-white outline-none focus:border-svelte"
                    />
                  </div>

                  <!-- Pengaturan Ukuran Teks Lengkap -->
                  <div
                    class="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                  >
                    <div
                      class="flex flex-wrap items-center justify-between gap-2"
                    >
                      <label
                        for="txt-size"
                        class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300"
                      >
                        Ukuran Teks ({selectedText.fontSize}px)
                      </label>

                      <div class="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onclick={() => adjustTextSize(-2)}
                          class="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-bold text-slate-200 hover:border-svelte hover:text-white"
                        >
                          A-
                        </button>
                        {#each TEXT_SIZE_PRESETS as preset (preset.label)}
                          <button
                            type="button"
                            onclick={() => setTextSize(preset.size)}
                            class={[
                              "cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition",
                              selectedText.fontSize === preset.size
                                ? "border-svelte bg-svelte/25 text-white"
                                : "border-white/10 bg-white/5 text-slate-300 hover:text-white",
                            ]}
                          >
                            {preset.label}
                          </button>
                        {/each}
                        <button
                          type="button"
                          onclick={() => adjustTextSize(2)}
                          class="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-bold text-slate-200 hover:border-svelte hover:text-white"
                        >
                          A+
                        </button>
                        <div
                          class="flex items-center gap-1 rounded-lg border border-white/15 bg-black/50 px-2 py-0.5"
                        >
                          <input
                            type="number"
                            aria-label="Ukuran font dalam piksel"
                            min={12}
                            max={84}
                            value={selectedText.fontSize}
                            oninput={(e) => {
                              const val = Number(
                                (e.currentTarget as HTMLInputElement).value,
                              );
                              if (val >= 12 && val <= 84) setTextSize(val);
                            }}
                            onchange={(e) =>
                              setTextSize(
                                Number(
                                  (e.currentTarget as HTMLInputElement).value,
                                ),
                              )}
                            class="w-11 bg-transparent text-center font-mono text-xs font-bold text-white outline-none"
                          />
                          <span class="font-mono text-[10px] text-slate-400">
                            px
                          </span>
                        </div>
                      </div>
                    </div>

                    <input
                      id="txt-size"
                      type="range"
                      min="12"
                      max="84"
                      bind:value={selectedText.fontSize}
                      class="mt-3 w-full accent-[#ff3e00]"
                    />
                  </div>

                  <!-- Scale Kotak Teks (Lebar & Tinggi ala Canva) -->
                  <div
                    class="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                  >
                    <div
                      class="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span
                        class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300"
                      >
                        Kotak Teks (Lebar & Tinggi)
                      </span>
                      <div class="flex items-center gap-1.5">
                        <button
                          type="button"
                          onclick={() => (selectedText.boxHeight = 0)}
                          class={[
                            "cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
                            selectedText.boxHeight === 0
                              ? "border-accent-cyan bg-accent-cyan/20 text-white"
                              : "border-white/10 bg-white/5 text-slate-300 hover:text-white",
                          ]}
                        >
                          Tinggi Auto
                        </button>
                        <button
                          type="button"
                          onclick={resetTextBox}
                          class="cursor-pointer rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-svelte hover:text-white"
                        >
                          Reset Kotak
                        </button>
                      </div>
                    </div>

                    <div class="mt-3 grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          for="txt-box-w"
                          class="block font-mono text-xs text-slate-300"
                        >
                          Lebar Kotak ({selectedText.boxWidth}%)
                        </label>
                        <input
                          id="txt-box-w"
                          type="range"
                          min="20"
                          max="96"
                          bind:value={selectedText.boxWidth}
                          class="mt-1.5 w-full accent-[#ff3e00]"
                        />
                      </div>
                      <div>
                        <label
                          for="txt-box-h"
                          class="block font-mono text-xs text-slate-300"
                        >
                          Tinggi Kotak ({selectedText.boxHeight > 0
                            ? `${selectedText.boxHeight}%`
                            : "Auto"})
                        </label>
                        <input
                          id="txt-box-h"
                          type="range"
                          min="0"
                          max="85"
                          bind:value={selectedText.boxHeight}
                          class="mt-1.5 w-full accent-[#00d8ff]"
                        />
                      </div>
                    </div>
                    <p class="mt-2 text-[11px] text-slate-400">
                      Tarik handle kiri/kanan (lebar), atas/bawah (tinggi), atau
                      sudut (skala proporsional) langsung di kotak teks kanvas.
                    </p>
                  </div>

                  <!-- Gaya Font & Toggle -->
                  <div class="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p class="font-mono text-xs text-slate-300">Jenis Font</p>
                      <div class="mt-2 flex gap-2">
                        {#each ["sans", "serif", "mono"] as fam (fam)}
                          <button
                            type="button"
                            onclick={() =>
                              (selectedText.fontFamily = fam as
                                | "sans"
                                | "serif"
                                | "mono")}
                            class={[
                              "flex-1 cursor-pointer rounded-lg border py-1.5 text-xs font-semibold capitalize",
                              selectedText.fontFamily === fam
                                ? "border-svelte bg-svelte/20 text-white"
                                : "border-white/10 bg-white/5 text-slate-300",
                            ]}
                          >
                            {fam}
                          </button>
                        {/each}
                      </div>
                    </div>

                    <div>
                      <p class="font-mono text-xs text-slate-300">Gaya Teks</p>
                      <div class="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onclick={() =>
                            (selectedText.bold = !selectedText.bold)}
                          class={[
                            "cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold",
                            selectedText.bold
                              ? "border-accent-cyan bg-accent-cyan/20 text-white"
                              : "border-white/10 bg-white/5 text-slate-300",
                          ]}
                        >
                          Bold
                        </button>
                        <button
                          type="button"
                          onclick={() =>
                            (selectedText.italic = !selectedText.italic)}
                          class={[
                            "cursor-pointer rounded-lg border px-3 py-1.5 text-xs italic",
                            selectedText.italic
                              ? "border-accent-cyan bg-accent-cyan/20 text-white"
                              : "border-white/10 bg-white/5 text-slate-300",
                          ]}
                        >
                          Italic
                        </button>
                        <button
                          type="button"
                          onclick={() =>
                            (selectedText.uppercase = !selectedText.uppercase)}
                          class={[
                            "cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold",
                            selectedText.uppercase
                              ? "border-accent-cyan bg-accent-cyan/20 text-white"
                              : "border-white/10 bg-white/5 text-slate-300",
                          ]}
                        >
                          UPPER
                        </button>
                        <button
                          type="button"
                          onclick={() =>
                            (selectedText.stroke = !selectedText.stroke)}
                          class={[
                            "cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold",
                            selectedText.stroke
                              ? "border-accent-cyan bg-accent-cyan/20 text-white"
                              : "border-white/10 bg-white/5 text-slate-300",
                          ]}
                        >
                          Outline
                        </button>
                      </div>
                    </div>
                  </div>

                  <!-- Warna Teks & Background -->
                  <div class="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p class="font-mono text-xs text-slate-300">Warna Teks</p>
                      <div class="mt-2 flex flex-wrap items-center gap-2">
                        {#each TEXT_COLORS as c (c)}
                          <button
                            type="button"
                            aria-label={`Pilih warna ${c}`}
                            onclick={() => (selectedText.color = c)}
                            class={[
                              "h-7 w-7 cursor-pointer rounded-full border-2 transition",
                              selectedText.color === c
                                ? "border-white scale-110"
                                : "border-white/20",
                            ]}
                            style:background-color={c}
                          ></button>
                        {/each}
                        <input
                          type="color"
                          aria-label="Warna teks kustom"
                          bind:value={selectedText.color}
                          class="h-7 w-8 cursor-pointer rounded border border-white/20 bg-transparent"
                        />
                      </div>
                    </div>

                    <div>
                      <p class="font-mono text-xs text-slate-300">
                        Latar Belakang Teks
                      </p>
                      <div class="mt-2 flex flex-wrap gap-1.5">
                        {#each TEXT_BGS as bg (bg.label)}
                          <button
                            type="button"
                            onclick={() => (selectedText.bgColor = bg.value)}
                            class={[
                              "cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium",
                              selectedText.bgColor === bg.value
                                ? "border-accent-cyan bg-accent-cyan/20 text-white"
                                : "border-white/10 bg-white/5 text-slate-300",
                            ]}
                          >
                            {bg.label}
                          </button>
                        {/each}
                      </div>
                    </div>
                  </div>

                  <!-- Rotasi & Posisi X/Y -->
                  <div class="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label
                        for="txt-rot"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Rotasi ({selectedText.rotation}°)
                      </label>
                      <input
                        id="txt-rot"
                        type="range"
                        min="-30"
                        max="30"
                        bind:value={selectedText.rotation}
                        class="mt-1.5 w-full accent-[#8b5cf6]"
                      />
                    </div>
                    <div>
                      <label
                        for="txt-x"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Posisi X ({selectedText.x}%)
                      </label>
                      <input
                        id="txt-x"
                        type="range"
                        min="8"
                        max="92"
                        bind:value={selectedText.x}
                        class="mt-1.5 w-full accent-[#00d8ff]"
                      />
                    </div>
                    <div>
                      <label
                        for="txt-y"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Posisi Y ({selectedText.y}%)
                      </label>
                      <input
                        id="txt-y"
                        type="range"
                        min="8"
                        max="92"
                        bind:value={selectedText.y}
                        class="mt-1.5 w-full accent-[#34d399]"
                      />
                    </div>
                  </div>
                {/if}
              </div>
            {:else if activeTab === "emoji"}
              <!-- Panel Tambah, Hapus & Atur Posisi Emoji -->
              <div class="space-y-5">
                <div>
                  <p
                    class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Klik untuk Menambah Emoji Baru
                  </p>
                  <div class="mt-2 flex flex-wrap gap-2">
                    {#each EMOJI_PALETTE as em (em)}
                      <button
                        type="button"
                        onclick={() => addEmojiLayer(em)}
                        class="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-white/10 bg-white/5 text-xl transition hover:border-accent-cyan hover:bg-accent-cyan/15"
                      >
                        {em}
                      </button>
                    {/each}
                  </div>

                  <div class="mt-3 flex gap-2">
                    <input
                      type="text"
                      maxlength={8}
                      bind:value={customEmojiInput}
                      placeholder="Atau ketik emoji lain..."
                      class="flex-1 rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 text-sm text-white outline-none focus:border-accent-cyan"
                    />
                    <button
                      type="button"
                      onclick={addCustomEmoji}
                      class="cursor-pointer rounded-xl bg-accent-cyan px-4 py-2 text-xs font-bold text-slate-950 hover:opacity-90"
                    >
                      + Tambah
                    </button>
                  </div>
                </div>

                <div>
                  <div class="flex items-center justify-between">
                    <p class="font-mono text-xs text-slate-300">
                      Emoji Aktif di Kanvas
                    </p>
                    {#if emojiLayers.length > 0}
                      <button
                        type="button"
                        onclick={clearAllEmojis}
                        class="cursor-pointer text-xs text-rose-400 hover:underline"
                      >
                        Hapus Semua
                      </button>
                    {/if}
                  </div>

                  <div class="mt-2 flex flex-wrap gap-2">
                    {#each emojiLayers as layer, index (layer.id)}
                      <div
                        class={[
                          "inline-flex items-center gap-1.5 rounded-full border pl-3 pr-1.5 py-1 text-sm transition",
                          selectedEmojiId === layer.id
                            ? "border-accent-cyan bg-accent-cyan/20 text-white"
                            : "border-white/10 bg-white/5 text-slate-300",
                        ]}
                      >
                        <button
                          type="button"
                          onclick={() => (selectedEmojiId = layer.id)}
                          class="cursor-pointer"
                        >
                          {layer.symbol}
                          <span class="font-mono text-[10px] text-slate-400">
                            #{index + 1}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus emoji ${layer.symbol}`}
                          onclick={() => removeEmojiLayer(layer.id)}
                          class="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-rose-500/30 hover:text-rose-200"
                        >
                          ×
                        </button>
                      </div>
                    {:else}
                      <p class="text-xs text-slate-400">
                        Tidak ada emoji. Pilih salah satu emoji di atas untuk
                        menambahkan.
                      </p>
                    {/each}
                  </div>
                </div>

                {#if selectedEmoji}
                  <div
                    class="grid gap-4 border-t border-white/10 pt-4 sm:grid-cols-2"
                  >
                    <div>
                      <label
                        for="em-x"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Posisi X ({selectedEmoji.x}%)
                      </label>
                      <input
                        id="em-x"
                        type="range"
                        min="5"
                        max="95"
                        bind:value={selectedEmoji.x}
                        class="mt-1.5 w-full accent-[#00d8ff]"
                      />
                    </div>
                    <div>
                      <label
                        for="em-y"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Posisi Y ({selectedEmoji.y}%)
                      </label>
                      <input
                        id="em-y"
                        type="range"
                        min="5"
                        max="95"
                        bind:value={selectedEmoji.y}
                        class="mt-1.5 w-full accent-[#34d399]"
                      />
                    </div>
                    <div>
                      <label
                        for="em-size"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Ukuran ({selectedEmoji.size}px)
                      </label>
                      <input
                        id="em-size"
                        type="range"
                        min="28"
                        max="96"
                        bind:value={selectedEmoji.size}
                        class="mt-1.5 w-full accent-[#ff3e00]"
                      />
                    </div>
                    <div>
                      <label
                        for="em-rot"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Rotasi ({selectedEmoji.rotation}°)
                      </label>
                      <input
                        id="em-rot"
                        type="range"
                        min="-45"
                        max="45"
                        bind:value={selectedEmoji.rotation}
                        class="mt-1.5 w-full accent-[#fbbf24]"
                      />
                    </div>
                  </div>
                {/if}
              </div>
            {:else if activeTab === "brush"}
              <!-- Panel Kuas Lengkap, Bentuk, Penghapus, Pipet & Color Palette -->
              <div class="space-y-4">
                <div
                  class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5"
                >
                  <div class="flex items-center gap-3">
                    <div
                      class="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-black/50"
                    >
                      <span
                        class="inline-block rounded-full"
                        style:width={`${clamp(brushSize, 4, 28)}px`}
                        style:height={`${clamp(brushSize, 4, 28)}px`}
                        style:background-color={brushTool === "eraser"
                          ? "rgba(255,255,255,0.25)"
                          : brushColor}
                        style:border={brushTool === "eraser"
                          ? "1.5px dashed #ffffff"
                          : "none"}
                        style:opacity={brushTool === "eraser"
                          ? 1
                          : brushOpacity / 100}
                        style:box-shadow={brushGlow && brushTool !== "eraser"
                          ? `0 0 12px ${brushColor}`
                          : "none"}
                      ></span>
                    </div>
                    <div>
                      <p class="text-xs font-bold text-white">
                        {BRUSH_TOOL_LABELS[brushTool]}
                      </p>
                      <p class="text-[11px] text-slate-400">
                        {#if !brushDrawEnabled}
                          Mode gambar dijeda — geser teks/emoji aktif kembali.
                        {:else if brushTool === "eyedropper"}
                          Klik piksel foto/video untuk mengambil warna langsung.
                        {:else if brushTool === "tint"}
                          Warnai area gambar sambil mempertahankan tekstur foto.
                        {:else if brushTool === "eraser"}
                          Hapus sebagian goresan tanpa merusak gambar asli.
                        {:else}
                          Coret langsung pada kanvas. Gunakan Zoom untuk detail.
                        {/if}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onclick={() => (brushDrawEnabled = !brushDrawEnabled)}
                    class={[
                      "cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition",
                      brushDrawEnabled
                        ? "bg-violet-500 text-white shadow shadow-violet-500/30"
                        : "border border-white/20 bg-black/40 text-slate-300",
                    ]}
                  >
                    {brushDrawEnabled ? "Aktif" : "Nonaktif"}
                  </button>
                </div>

                <!-- Pilihan Alat Kuas & Bentuk -->
                <div>
                  <p
                    class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Alat Gambar &amp; Pewarna
                  </p>
                  <div class="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                    {#each BRUSH_TOOLS as tool (tool.id)}
                      <button
                        type="button"
                        onclick={() => {
                          selectBrushTool(tool.id);
                          brushDrawEnabled = true;
                        }}
                        class={[
                          "flex cursor-pointer flex-col items-center rounded-xl border px-2 py-2 text-center transition",
                          brushTool === tool.id && brushDrawEnabled
                            ? "border-violet-400 bg-violet-500/25 text-white"
                            : "border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white",
                        ]}
                      >
                        <span class="text-[11px] font-bold leading-tight">
                          {tool.label}
                        </span>
                        <span class="font-mono text-[9px] text-slate-400">
                          {tool.short}
                        </span>
                      </button>
                    {/each}
                  </div>
                </div>

                {#if brushTool === "rect" || brushTool === "circle"}
                  <div
                    class="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2"
                  >
                    <span class="font-mono text-xs text-slate-300">
                      Gaya Bentuk
                    </span>
                    <div class="flex gap-1.5">
                      <button
                        type="button"
                        onclick={() => (brushShapeFill = false)}
                        class={[
                          "cursor-pointer rounded-lg border px-3 py-1 text-[11px] font-bold",
                          !brushShapeFill
                            ? "border-accent-cyan bg-accent-cyan/20 text-white"
                            : "border-white/10 bg-white/5 text-slate-300",
                        ]}
                      >
                        Outline
                      </button>
                      <button
                        type="button"
                        onclick={() => (brushShapeFill = true)}
                        class={[
                          "cursor-pointer rounded-lg border px-3 py-1 text-[11px] font-bold",
                          brushShapeFill
                            ? "border-accent-cyan bg-accent-cyan/20 text-white"
                            : "border-white/10 bg-white/5 text-slate-300",
                        ]}
                      >
                        Isi Penuh
                      </button>
                    </div>
                  </div>
                {/if}

                {#if brushTool !== "eraser" && brushTool !== "eyedropper"}
                  <!-- Mode Campuran (Blend Mode) -->
                  <div>
                    <p class="font-mono text-xs text-slate-300">
                      Mode Campuran Warna (Blend Mode)
                    </p>
                    <div class="mt-2 flex flex-wrap gap-1.5">
                      {#each BRUSH_BLEND_MODES as bm (bm.id)}
                        <button
                          type="button"
                          onclick={() => (brushBlendMode = bm.id)}
                          class={[
                            "cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition",
                            brushBlendMode === bm.id
                              ? "border-accent-cyan bg-accent-cyan/20 text-white"
                              : "border-white/10 bg-white/5 text-slate-300 hover:text-white",
                          ]}
                        >
                          {bm.label}
                        </button>
                      {/each}
                    </div>
                  </div>

                  <!-- Color Palette Multi-Varian -->
                  <div
                    class="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                  >
                    <div
                      class="flex flex-wrap items-center justify-between gap-2"
                    >
                      <p
                        class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300"
                      >
                        Color Palette
                      </p>
                      <div class="flex flex-wrap gap-1">
                        {#each COLOR_PALETTES as pal (pal.id)}
                          <button
                            type="button"
                            onclick={() => (activePaletteId = pal.id)}
                            class={[
                              "cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold transition",
                              activePaletteId === pal.id
                                ? "border-violet-400 bg-violet-500/25 text-white"
                                : "border-white/10 bg-white/5 text-slate-300 hover:text-white",
                            ]}
                          >
                            {pal.label}
                          </button>
                        {/each}
                      </div>
                    </div>

                    <div class="mt-3 flex flex-wrap items-center gap-2">
                      {#each activePalette.colors as swatch (swatch.hex)}
                        <button
                          type="button"
                          title={swatch.name}
                          aria-label={`Pilih warna ${swatch.name} (${swatch.hex})`}
                          onclick={() =>
                            selectPaletteColor(swatch.hex, "brush")}
                          class={[
                            "h-7 w-7 cursor-pointer rounded-full border-2 transition hover:scale-110",
                            brushColor === swatch.hex
                              ? "scale-110 border-white ring-2 ring-accent-cyan/70"
                              : "border-white/20",
                          ]}
                          style:background-color={swatch.hex}
                        ></button>
                      {/each}
                    </div>

                    <div
                      class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3"
                    >
                      <div class="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Warna kuas kustom"
                          value={brushColor}
                          oninput={(e) =>
                            selectPaletteColor(
                              (e.currentTarget as HTMLInputElement).value,
                              "brush",
                            )}
                          class="h-7 w-8 cursor-pointer rounded border border-white/20 bg-transparent"
                        />
                        <input
                          type="text"
                          aria-label="Kode hex warna kuas"
                          maxlength={7}
                          bind:value={hexColorInput}
                          onchange={applyHexInput}
                          onkeydown={(e) => {
                            if (e.key === "Enter") applyHexInput();
                          }}
                          class="w-20 rounded-lg border border-white/15 bg-black/50 px-2 py-1 font-mono text-xs uppercase text-white outline-none focus:border-accent-cyan"
                        />
                      </div>

                      <div class="flex items-center gap-1.5">
                        <span class="font-mono text-[10px] text-slate-400">
                          Terakhir:
                        </span>
                        {#each recentColors as rc (rc)}
                          <button
                            type="button"
                            aria-label={`Warna terakhir ${rc}`}
                            onclick={() => selectPaletteColor(rc, "brush")}
                            class={[
                              "h-5 w-5 cursor-pointer rounded-full border transition hover:scale-110",
                              brushColor === rc
                                ? "border-white"
                                : "border-white/20",
                            ]}
                            style:background-color={rc}
                          ></button>
                        {/each}
                      </div>
                    </div>
                  </div>
                {/if}

                <div class="grid gap-4 sm:grid-cols-2">
                  <div>
                    <div class="flex items-center justify-between">
                      <label
                        for="brush-size"
                        class="font-mono text-xs text-slate-300"
                      >
                        Ukuran ({brushSize}px)
                      </label>
                      <div class="flex items-center gap-1">
                        <button
                          type="button"
                          onclick={() =>
                            (brushSize = clamp(brushSize - 2, 2, 48))}
                          class="cursor-pointer rounded border border-white/15 bg-white/5 px-2 py-0.5 text-xs font-bold text-slate-200 hover:text-white"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onclick={() =>
                            (brushSize = clamp(brushSize + 2, 2, 48))}
                          class="cursor-pointer rounded border border-white/15 bg-white/5 px-2 py-0.5 text-xs font-bold text-slate-200 hover:text-white"
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <input
                      id="brush-size"
                      type="range"
                      min="2"
                      max="48"
                      bind:value={brushSize}
                      class="mt-1.5 w-full accent-[#8b5cf6]"
                    />
                  </div>

                  <div>
                    <label
                      for="brush-opacity"
                      class="block font-mono text-xs text-slate-300"
                    >
                      Opasitas ({brushOpacity}%)
                    </label>
                    <input
                      id="brush-opacity"
                      type="range"
                      min="10"
                      max="100"
                      bind:value={brushOpacity}
                      disabled={brushTool === "eraser"}
                      class="mt-2.5 w-full accent-[#00d8ff] disabled:opacity-40"
                    />
                  </div>
                </div>

                <div
                  class="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4"
                >
                  <button
                    type="button"
                    disabled={brushTool === "eraser" ||
                      brushTool === "eyedropper"}
                    onclick={() => (brushGlow = !brushGlow)}
                    class={[
                      "cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40",
                      brushGlow && brushTool !== "eraser"
                        ? "border-accent-cyan bg-accent-cyan/20 text-white"
                        : "border-white/15 bg-white/5 text-slate-300",
                    ]}
                  >
                    Neon Glow: {brushGlow ? "ON" : "OFF"}
                  </button>

                  <div class="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={brushStrokes.length === 0}
                      onclick={undoBrushStroke}
                      class="cursor-pointer rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Undo
                    </button>
                    <button
                      type="button"
                      disabled={redoBrushStrokes.length === 0}
                      onclick={redoBrushStroke}
                      class="cursor-pointer rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Redo
                    </button>
                    <button
                      type="button"
                      disabled={brushStrokes.length === 0}
                      onclick={clearBrushStrokes}
                      class="cursor-pointer rounded-full border border-rose-500/30 bg-rose-500/10 px-3.5 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Hapus ({brushStrokes.length})
                    </button>
                  </div>
                </div>
              </div>
            {:else}
              <!-- Panel Filter, Pewarnaan Gambar (Color Palette Tint) & Bingkai -->
              <div class="space-y-5">
                <div>
                  <div class="flex items-center justify-between">
                    <p
                      class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300"
                    >
                      Preset Filter Foto / Video
                    </p>
                    {#if hasImageAdjustments}
                      <button
                        type="button"
                        onclick={resetImageAdjustments}
                        class="cursor-pointer rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-slate-200 hover:border-rose-400/60 hover:text-rose-200"
                      >
                        Reset Warna
                      </button>
                    {/if}
                  </div>
                  <div class="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {#each FILTERS as filter (filter.id)}
                      <button
                        type="button"
                        onclick={() => (selectedFilterId = filter.id)}
                        class={[
                          "cursor-pointer rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold transition",
                          selectedFilterId === filter.id
                            ? "border-accent-emerald bg-accent-emerald/20 text-white"
                            : "border-white/10 bg-white/5 text-slate-300 hover:border-white/25",
                        ]}
                      >
                        {filter.label}
                      </button>
                    {/each}
                  </div>
                </div>

                <!-- Color Tint / Overlay dari Color Palette -->
                <div
                  class="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                >
                  <div
                    class="flex flex-wrap items-center justify-between gap-2"
                  >
                    <p
                      class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300"
                    >
                      Pewarnaan Gambar (Color Tint)
                    </p>
                    <div class="flex flex-wrap gap-1">
                      {#each COLOR_PALETTES as pal (pal.id)}
                        <button
                          type="button"
                          onclick={() => (activePaletteId = pal.id)}
                          class={[
                            "cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold transition",
                            activePaletteId === pal.id
                              ? "border-accent-emerald bg-accent-emerald/20 text-white"
                              : "border-white/10 bg-white/5 text-slate-300 hover:text-white",
                          ]}
                        >
                          {pal.label}
                        </button>
                      {/each}
                    </div>
                  </div>

                  <div class="mt-3 flex flex-wrap items-center gap-2">
                    {#each activePalette.colors as swatch (swatch.hex)}
                      <button
                        type="button"
                        title={swatch.name}
                        aria-label={`Pilih tint ${swatch.name}`}
                        onclick={() => selectPaletteColor(swatch.hex, "tint")}
                        class={[
                          "h-6 w-6 cursor-pointer rounded-full border-2 transition hover:scale-110",
                          imageAdj.tintColor === swatch.hex &&
                          imageAdj.tintOpacity > 0
                            ? "scale-110 border-white ring-2 ring-accent-emerald/70"
                            : "border-white/20",
                        ]}
                        style:background-color={swatch.hex}
                      ></button>
                    {/each}
                    <input
                      type="color"
                      aria-label="Warna tint kustom"
                      value={imageAdj.tintColor}
                      oninput={(e) =>
                        selectPaletteColor(
                          (e.currentTarget as HTMLInputElement).value,
                          "tint",
                        )}
                      class="h-6 w-7 cursor-pointer rounded border border-white/20 bg-transparent"
                    />
                  </div>

                  <div class="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        for="tint-opacity"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Intensitas Tint ({imageAdj.tintOpacity}%)
                      </label>
                      <input
                        id="tint-opacity"
                        type="range"
                        min="0"
                        max="85"
                        bind:value={imageAdj.tintOpacity}
                        class="mt-1.5 w-full accent-[#34d399]"
                      />
                    </div>
                    <div>
                      <p class="font-mono text-xs text-slate-300">
                        Blend Tint
                      </p>
                      <div class="mt-1.5 flex flex-wrap gap-1">
                        {#each TINT_BLEND_MODES as tm (tm.id)}
                          <button
                            type="button"
                            onclick={() => (imageAdj.tintBlend = tm.id)}
                            class={[
                              "cursor-pointer rounded-lg border px-2 py-0.5 text-[10px] font-bold transition",
                              imageAdj.tintBlend === tm.id
                                ? "border-accent-emerald bg-accent-emerald/25 text-white"
                                : "border-white/10 bg-white/5 text-slate-300",
                            ]}
                          >
                            {tm.label}
                          </button>
                        {/each}
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Penyesuaian Warna Manual -->
                <div
                  class="rounded-xl border border-white/10 bg-white/[0.03] p-3.5"
                >
                  <p
                    class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300"
                  >
                    Penyesuaian Warna Manual
                  </p>
                  <div class="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        for="adj-bright"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Kecerahan ({imageAdj.brightness}%)
                      </label>
                      <input
                        id="adj-bright"
                        type="range"
                        min="40"
                        max="180"
                        bind:value={imageAdj.brightness}
                        class="mt-1 w-full accent-[#fbbf24]"
                      />
                    </div>
                    <div>
                      <label
                        for="adj-contrast"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Kontras ({imageAdj.contrast}%)
                      </label>
                      <input
                        id="adj-contrast"
                        type="range"
                        min="50"
                        max="200"
                        bind:value={imageAdj.contrast}
                        class="mt-1 w-full accent-[#ff3e00]"
                      />
                    </div>
                    <div>
                      <label
                        for="adj-sat"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Saturasi ({imageAdj.saturation}%)
                      </label>
                      <input
                        id="adj-sat"
                        type="range"
                        min="0"
                        max="250"
                        bind:value={imageAdj.saturation}
                        class="mt-1 w-full accent-[#00d8ff]"
                      />
                    </div>
                    <div>
                      <label
                        for="adj-hue"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Geser Hue ({imageAdj.hueRotate}°)
                      </label>
                      <input
                        id="adj-hue"
                        type="range"
                        min="-180"
                        max="180"
                        bind:value={imageAdj.hueRotate}
                        class="mt-1 w-full accent-[#8b5cf6]"
                      />
                    </div>
                    <div class="sm:col-span-2">
                      <label
                        for="adj-sepia"
                        class="block font-mono text-xs text-slate-300"
                      >
                        Kehangatan / Sepia ({imageAdj.sepia}%)
                      </label>
                      <input
                        id="adj-sepia"
                        type="range"
                        min="0"
                        max="100"
                        bind:value={imageAdj.sepia}
                        class="mt-1 w-full accent-[#fb7185]"
                      />
                    </div>
                  </div>
                </div>

                <div
                  class="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-4"
                >
                  <div>
                    <p class="text-sm font-bold text-white">
                      Bingkai Stiker Die-Cut Putih
                    </p>
                    <p class="text-xs text-slate-400">
                      Menampilkan garis tepi putih tebal membulat khas stiker.
                    </p>
                  </div>
                  <button
                    type="button"
                    onclick={() => (showStickerBorder = !showStickerBorder)}
                    class={[
                      "cursor-pointer rounded-full px-4 py-1.5 text-xs font-bold transition",
                      showStickerBorder
                        ? "bg-accent-emerald text-slate-950"
                        : "border border-white/20 bg-black/40 text-slate-300",
                    ]}
                  >
                    {showStickerBorder ? "Aktif" : "Nonaktif"}
                  </button>
                </div>
              </div>
            {/if}
          {/if}
        </div>
      </div>
    </SpotlightCard>
  </ClickSpark>
</section>
