<script lang="ts">
	import { onMount } from 'svelte';
	import { ClickSpark, GradientText, Magnet, SpotlightCard, StarBorder } from '$lib/components/svelte-bits';
	import { encodeGif } from '$lib/utils/gifEncoder';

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
		color: string;
		bgColor: string;
		fontFamily: 'sans' | 'serif' | 'mono';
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

	interface BrushPoint {
		x: number;
		y: number;
	}

	interface BrushStroke {
		id: number;
		points: BrushPoint[];
		color: string;
		size: number;
		opacity: number;
		glow: boolean;
	}

	type DragTarget = { kind: 'text' | 'emoji'; id: number } | null;

	const FILTERS: StickerFilter[] = [
		{ id: 'original', label: 'Original', cssFilter: 'none', accent: '#38bdf8' },
		{
			id: 'retro',
			label: 'Retro Pop',
			cssFilter: 'contrast(1.18) saturate(1.5) sepia(0.22)',
			accent: '#fbbf24'
		},
		{
			id: 'cyber',
			label: 'Neon Cyber',
			cssFilter: 'contrast(1.28) saturate(1.65) hue-rotate(18deg)',
			accent: '#00d8ff'
		},
		{
			id: 'sunset',
			label: 'Sunset Warm',
			cssFilter: 'brightness(1.06) saturate(1.4) sepia(0.14)',
			accent: '#fb7185'
		},
		{
			id: 'mono',
			label: 'Mono Noir',
			cssFilter: 'grayscale(1) contrast(1.32)',
			accent: '#e2e8f0'
		}
	];

	const EMOJI_PALETTE = ['😎', '🔥', '⚡', '✨', '🎨', '🚀', '❤️', '😂', '🎉', '👑'];
	const TEXT_COLORS = ['#ffffff', '#0f172a', '#ff3e00', '#00d8ff', '#fbbf24', '#34d399'];
	const BRUSH_COLORS = [
		'#ff3e00',
		'#00d8ff',
		'#ffffff',
		'#0f172a',
		'#fbbf24',
		'#34d399',
		'#a855f7',
		'#fb7185'
	];
	const TEXT_SIZE_PRESETS = [
		{ label: 'S', size: 20 },
		{ label: 'M', size: 30 },
		{ label: 'L', size: 44 },
		{ label: 'XL', size: 60 }
	];
	const TEXT_BGS = [
		{ label: 'Transparan', value: 'transparent' },
		{ label: 'Gelap', value: 'rgba(10, 10, 18, 0.72)' },
		{ label: 'Putih', value: 'rgba(255, 255, 255, 0.92)' },
		{ label: 'Oranye', value: 'rgba(255, 62, 0, 0.88)' },
		{ label: 'Cyan', value: 'rgba(0, 216, 255, 0.85)' }
	];

	// State upload media lokal
	let fileInputEl = $state<HTMLInputElement | null>(null);
	let canvasEl = $state<HTMLDivElement | null>(null);
	let imageEl = $state<HTMLImageElement | null>(null);
	let videoEl = $state<HTMLVideoElement | null>(null);

	let mediaUrl = $state<string | null>(null);
	let mediaType = $state<'image' | 'video' | null>(null);
	let mediaName = $state('');
	let uploadError = $state('');
	let isDraggingFile = $state(false);
	let videoPaused = $state(false);

	// State editor layer & tab
	let activeTab = $state<'text' | 'emoji' | 'brush' | 'filter'>('text');
	let selectedFilterId = $state('original');
	let showStickerBorder = $state(true);

	// State Brush / Kuas
	let brushStrokes = $state<BrushStroke[]>([]);
	let brushColor = $state('#ff3e00');
	let brushSize = $state(10);
	let brushOpacity = $state(100);
	let brushGlow = $state(false);
	let brushDrawEnabled = $state(true);
	let activeStrokeId = $state<number | null>(null);

	let nextLayerId = 3;
	let textLayers = $state<TextLayer[]>([
		{
			id: 1,
			content: 'GAS NGODING!',
			x: 50,
			y: 80,
			fontSize: 30,
			color: '#ffffff',
			bgColor: 'rgba(10, 10, 18, 0.72)',
			fontFamily: 'sans',
			bold: true,
			italic: false,
			uppercase: true,
			stroke: true,
			rotation: 0
		}
	]);
	let selectedTextId = $state<number | null>(1);

	let emojiLayers = $state<EmojiLayer[]>([
		{ id: 2, symbol: '🔥', x: 78, y: 24, size: 54, rotation: 8 }
	]);
	let selectedEmojiId = $state<number | null>(2);
	let customEmojiInput = $state('');

	let dragTarget = $state<DragTarget>(null);
	let exportStatus = $state('');
	let isExportingGif = $state(false);

	const activeFilter = $derived(FILTERS.find((f) => f.id === selectedFilterId) ?? FILTERS[0]);
	const selectedText = $derived(textLayers.find((t) => t.id === selectedTextId) ?? null);
	const selectedEmoji = $derived(emojiLayers.find((e) => e.id === selectedEmojiId) ?? null);
	const isBrushDrawingMode = $derived(
		activeTab === 'brush' && brushDrawEnabled && Boolean(mediaUrl)
	);

	onMount(() => {
		return () => {
			if (mediaUrl) URL.revokeObjectURL(mediaUrl);
		};
	});

	function clamp(val: number, min: number, max: number): number {
		return Math.min(max, Math.max(min, val));
	}

	function setMediaFile(file: File) {
		uploadError = '';
		const isImg = file.type.startsWith('image/');
		const isVid = file.type.startsWith('video/');

		if (!isImg && !isVid) {
			uploadError = 'Format tidak didukung. Pilih file foto (PNG/JPG/WebP/GIF) atau video (MP4/WebM).';
			return;
		}

		if (mediaUrl) URL.revokeObjectURL(mediaUrl);
		mediaUrl = URL.createObjectURL(file);
		mediaType = isImg ? 'image' : 'video';
		mediaName = file.name;
		videoPaused = false;
		exportStatus = '';
	}

	function clearMedia() {
		if (mediaUrl) URL.revokeObjectURL(mediaUrl);
		mediaUrl = null;
		mediaType = null;
		mediaName = '';
		uploadError = '';
		exportStatus = '';
		if (fileInputEl) fileInputEl.value = '';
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
			color: '#ffffff',
			bgColor: 'transparent',
			fontFamily: 'sans',
			bold: true,
			italic: false,
			uppercase: true,
			stroke: true,
			rotation: 0
		});
		selectedTextId = id;
		activeTab = 'text';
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
			rotation: 0
		});
		selectedEmojiId = id;
		activeTab = 'emoji';
	}

	function addCustomEmoji() {
		if (!customEmojiInput.trim()) return;
		addEmojiLayer(customEmojiInput.trim());
		customEmojiInput = '';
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
	function startLayerDrag(kind: 'text' | 'emoji', id: number, event: PointerEvent) {
		event.stopPropagation();
		dragTarget = { kind, id };
		if (kind === 'text') {
			selectedTextId = id;
			activeTab = 'text';
		} else {
			selectedEmojiId = id;
			activeTab = 'emoji';
		}
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
	}

	function moveLayerDrag(event: PointerEvent) {
		if (!dragTarget || !canvasEl) return;
		const rect = canvasEl.getBoundingClientRect();
		const xPct = Math.round(clamp(((event.clientX - rect.left) / rect.width) * 100, 5, 95));
		const yPct = Math.round(clamp(((event.clientY - rect.top) / rect.height) * 100, 5, 95));

		if (dragTarget.kind === 'text') {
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

	// Handler Brush / Kuas langsung di kanvas
	function getCanvasPercentPoint(event: PointerEvent): BrushPoint | null {
		if (!canvasEl) return null;
		const rect = canvasEl.getBoundingClientRect();
		if (rect.width <= 0 || rect.height <= 0) return null;
		const x = Math.round(clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100) * 100) / 100;
		const y = Math.round(clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100) * 100) / 100;
		return { x, y };
	}

	function startBrushStroke(event: PointerEvent) {
		if (!isBrushDrawingMode) return;
		const pt = getCanvasPercentPoint(event);
		if (!pt) return;
		event.preventDefault();
		event.stopPropagation();
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);

		const id = nextLayerId++;
		brushStrokes.push({
			id,
			points: [pt],
			color: brushColor,
			size: brushSize,
			opacity: brushOpacity / 100,
			glow: brushGlow
		});
		activeStrokeId = id;
	}

	function moveBrushStroke(event: PointerEvent) {
		if (activeStrokeId === null) return;
		const pt = getCanvasPercentPoint(event);
		if (!pt) return;
		const stroke = brushStrokes.find((s) => s.id === activeStrokeId);
		if (!stroke) return;
		const last = stroke.points[stroke.points.length - 1];
		if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.35) {
			stroke.points.push(pt);
		}
	}

	function stopBrushStroke() {
		activeStrokeId = null;
	}

	function undoBrushStroke() {
		if (brushStrokes.length === 0) return;
		brushStrokes = brushStrokes.slice(0, -1);
	}

	function clearBrushStrokes() {
		brushStrokes = [];
	}

	function buildSmoothSvgPath(points: BrushPoint[]): string {
		if (points.length < 2) return '';
		const scale = 3.4;
		const p0 = points[0];
		let d = `M ${(p0.x * scale).toFixed(2)} ${(p0.y * scale).toFixed(2)}`;
		if (points.length === 2) {
			const p1 = points[1];
			return `${d} L ${(p1.x * scale).toFixed(2)} ${(p1.y * scale).toFixed(2)}`;
		}
		for (let i = 1; i < points.length - 1; i++) {
			const curr = points[i];
			const next = points[i + 1];
			const mx = ((curr.x + next.x) / 2) * scale;
			const my = ((curr.y + next.y) / 2) * scale;
			d += ` Q ${(curr.x * scale).toFixed(2)} ${(curr.y * scale).toFixed(2)} ${mx.toFixed(2)} ${my.toFixed(2)}`;
		}
		const last = points[points.length - 1];
		d += ` L ${(last.x * scale).toFixed(2)} ${(last.y * scale).toFixed(2)}`;
		return d;
	}

	// Helper render frame gabungan ke Canvas (untuk PNG & GIF)
	function drawRoundedRectPath(
		ctx: CanvasRenderingContext2D,
		x: number,
		y: number,
		w: number,
		h: number,
		r: number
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

	function drawCompositeFrame(
		ctx: CanvasRenderingContext2D,
		size: number,
		source: HTMLImageElement | HTMLVideoElement,
		animPhase: number | null = null
	) {
		ctx.clearRect(0, 0, size, size);
		ctx.fillStyle = '#070510';
		ctx.fillRect(0, 0, size, size);

		const borderW = showStickerBorder ? Math.round(size * 0.025) : 0;
		const cornerR = showStickerBorder ? Math.round(size * 0.1) : 0;
		const innerSize = size - borderW * 2;

		ctx.save();
		drawRoundedRectPath(ctx, borderW, borderW, innerSize, innerSize, cornerR);
		ctx.clip();

		// Hitung center-crop (cover) agar foto/video tidak gepeng
		const srcW = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
		const srcH = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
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
			ctx.filter = activeFilter.cssFilter;
			ctx.drawImage(source, sx, sy, sSize, sSize, borderW, borderW, innerSize, innerSize);
			ctx.filter = 'none';
		}

		const scaleRatio = size / 340;

		// Gambar seluruh coretan BrushStroke
		for (const stroke of brushStrokes) {
			if (stroke.points.length === 0) continue;
			ctx.save();
			ctx.globalAlpha = stroke.opacity;
			if (stroke.glow) {
				ctx.shadowColor = stroke.color;
				ctx.shadowBlur = 10 * scaleRatio;
			}
			if (stroke.points.length === 1) {
				const pt = stroke.points[0];
				ctx.beginPath();
				ctx.arc(
					(pt.x / 100) * size,
					(pt.y / 100) * size,
					(stroke.size * scaleRatio) / 2,
					0,
					Math.PI * 2
				);
				ctx.fillStyle = stroke.color;
				ctx.fill();
			} else {
				ctx.beginPath();
				ctx.lineCap = 'round';
				ctx.lineJoin = 'round';
				ctx.lineWidth = stroke.size * scaleRatio;
				ctx.strokeStyle = stroke.color;
				const p0 = stroke.points[0];
				ctx.moveTo((p0.x / 100) * size, (p0.y / 100) * size);
				if (stroke.points.length === 2) {
					const p1 = stroke.points[1];
					ctx.lineTo((p1.x / 100) * size, (p1.y / 100) * size);
				} else {
					for (let i = 1; i < stroke.points.length - 1; i++) {
						const curr = stroke.points[i];
						const next = stroke.points[i + 1];
						const cx = (curr.x / 100) * size;
						const cy = (curr.y / 100) * size;
						const mx = (((curr.x + next.x) / 2) / 100) * size;
						const my = (((curr.y + next.y) / 2) / 100) * size;
						ctx.quadraticCurveTo(cx, cy, mx, my);
					}
					const last = stroke.points[stroke.points.length - 1];
					ctx.lineTo((last.x / 100) * size, (last.y / 100) * size);
				}
				ctx.stroke();
			}
			ctx.restore();
		}

		// Gambar seluruh EmojiLayer
		for (let i = 0; i < emojiLayers.length; i++) {
			const layer = emojiLayers[i];
			const px = (layer.x / 100) * size;
			const py = (layer.y / 100) * size;
			const bounce =
				animPhase !== null ? 1 + 0.09 * Math.sin(animPhase * Math.PI * 2 + i * 1.1) : 1;
			const drawSize = layer.size * scaleRatio * bounce;

			ctx.save();
			ctx.translate(px, py);
			ctx.rotate((layer.rotation * Math.PI) / 180);
			ctx.font = `${drawSize}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.shadowColor = 'rgba(0,0,0,0.45)';
			ctx.shadowBlur = 8 * scaleRatio;
			ctx.fillText(layer.symbol, 0, 0);
			ctx.restore();
		}

		// Gambar seluruh TextLayer
		for (let i = 0; i < textLayers.length; i++) {
			const layer = textLayers[i];
			const label = layer.uppercase ? layer.content.toUpperCase() : layer.content;
			if (!label.trim()) continue;

			const px = (layer.x / 100) * size;
			const bobY = animPhase !== null ? Math.sin(animPhase * Math.PI * 2 + i) * (3 * scaleRatio) : 0;
			const py = (layer.y / 100) * size + bobY;
			const fontPx = layer.fontSize * scaleRatio;

			const fontFamilyCss =
				layer.fontFamily === 'serif'
					? 'Georgia, serif'
					: layer.fontFamily === 'mono'
						? 'Consolas, monospace'
						: '"Segoe UI", system-ui, sans-serif';

			ctx.save();
			ctx.translate(px, py);
			ctx.rotate((layer.rotation * Math.PI) / 180);
			ctx.font = `${layer.italic ? 'italic ' : ''}${layer.bold ? '800 ' : '500 '}${fontPx}px ${fontFamilyCss}`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';

			if (layer.bgColor !== 'transparent') {
				const metrics = ctx.measureText(label);
				const padX = 14 * scaleRatio;
				const padY = 8 * scaleRatio;
				const boxW = metrics.width + padX * 2;
				const boxH = fontPx * 1.25 + padY;
				ctx.fillStyle = layer.bgColor;
				drawRoundedRectPath(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 10 * scaleRatio);
				ctx.fill();
			}

			if (layer.stroke) {
				ctx.lineWidth = Math.max(2, fontPx * 0.14);
				ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
				ctx.lineJoin = 'round';
				ctx.strokeText(label, 0, 0);
			}

			ctx.fillStyle = layer.color;
			ctx.fillText(label, 0, 0);
			ctx.restore();
		}

		ctx.restore();

		// Bingkai die-cut putih
		if (showStickerBorder && borderW > 0) {
			ctx.save();
			drawRoundedRectPath(ctx, borderW / 2, borderW / 2, size - borderW, size - borderW, cornerR);
			ctx.lineWidth = borderW;
			ctx.strokeStyle = '#ffffff';
			ctx.stroke();
			ctx.restore();
		}
	}

	function triggerDownload(blob: Blob, filename: string) {
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	function downloadPng() {
		const source = mediaType === 'video' ? videoEl : imageEl;
		if (!source) return;

		const size = 720;
		const canvas = document.createElement('canvas');
		canvas.width = size;
		canvas.height = size;
		const ctx = canvas.getContext('2d');
		if (!ctx) return;

		drawCompositeFrame(ctx, size, source, null);
		canvas.toBlob((blob) => {
			if (!blob) return;
			triggerDownload(blob, 'stickcraft-sticker.png');
			exportStatus = 'Foto stiker (PNG 720×720) berhasil diunduh!';
		}, 'image/png');
	}

	function seekVideo(vid: HTMLVideoElement, timeSec: number): Promise<void> {
		return new Promise((resolve) => {
			let settled = false;
			const finish = () => {
				if (settled) return;
				settled = true;
				vid.removeEventListener('seeked', finish);
				resolve();
			};
			vid.addEventListener('seeked', finish, { once: true });
			vid.currentTime = timeSec;
			setTimeout(finish, 450);
		});
	}

	async function downloadGif() {
		const source = mediaType === 'video' ? videoEl : imageEl;
		if (!source || isExportingGif) return;

		isExportingGif = true;
		exportStatus = 'Menyiapkan frame GIF...';

		const size = 360;
		const canvas = document.createElement('canvas');
		canvas.width = size;
		canvas.height = size;
		const ctx = canvas.getContext('2d', { willReadFrequently: true });
		if (!ctx) {
			isExportingGif = false;
			return;
		}

		try {
			const frames: ImageData[] = [];
			let delayCs = 10;

			if (mediaType === 'video' && videoEl) {
				const vid = videoEl;
				const wasPaused = vid.paused;
				const prevTime = vid.currentTime;
				vid.pause();

				const totalDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 2.0;
				const clipDur = Math.min(totalDur, 3.0);
				const frameCount = 18;
				delayCs = Math.max(5, Math.round((clipDur / frameCount) * 100));

				for (let i = 0; i < frameCount; i++) {
					exportStatus = `Merekam frame video ${i + 1}/${frameCount}...`;
					const targetTime = (i / frameCount) * clipDur;
					await seekVideo(vid, targetTime);
					drawCompositeFrame(ctx, size, vid, null);
					frames.push(ctx.getImageData(0, 0, size, size));
					await new Promise((r) => setTimeout(r, 0));
				}

				await seekVideo(vid, prevTime);
				if (!wasPaused) void vid.play();
			} else if (imageEl) {
				const frameCount = 12;
				delayCs = 10;
				for (let i = 0; i < frameCount; i++) {
					exportStatus = `Merender animasi GIF ${i + 1}/${frameCount}...`;
					drawCompositeFrame(ctx, size, imageEl, i / frameCount);
					frames.push(ctx.getImageData(0, 0, size, size));
					await new Promise((r) => setTimeout(r, 0));
				}
			}

			exportStatus = 'Mengompresi file GIF89a...';
			await new Promise((r) => setTimeout(r, 0));

			const gifBlob = encodeGif(frames, size, size, delayCs);
			triggerDownload(gifBlob, 'stickcraft-sticker.gif');
			exportStatus = `GIF (${frames.length} frame) berhasil diunduh!`;
		} finally {
			isExportingGif = false;
		}
	}
</script>

<section id="studio" class="mx-auto max-w-6xl px-6 py-20">
	<ClickSpark
		sparkColor={['#ff3e00', '#00d8ff', '#fbbf24', '#34d399']}
		sparkSize={12}
		sparkRadius={24}
		sparkCount={8}
		duration={420}
	>
		<div class="mb-10 text-center">
			<p class="font-mono text-xs font-semibold uppercase tracking-widest text-accent-cyan">
				Local Sticker Studio
			</p>
			<h2 class="mt-2 text-3xl font-extrabold text-white sm:text-4xl">
				<GradientText colors={['#ffffff', '#00d8ff', '#ff3e00']} animationSpeed={6}>
					Upload Foto / Video & Rancang Stiker
				</GradientText>
			</h2>
			<p class="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
				Pilih foto atau video dari perangkat Anda terlebih dahulu, lalu tambahkan beberapa teks
				dan emoji, geser posisinya langsung di kanvas, dan unduh hasilnya sebagai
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
					<div
						bind:this={canvasEl}
						role="region"
						aria-label="Kanvas Editor Stiker"
						ondragover={(e) => {
							e.preventDefault();
							isDraggingFile = true;
						}}
						ondragleave={() => (isDraggingFile = false)}
						ondrop={handleCanvasDrop}
						class={[
							'relative flex aspect-square w-full max-w-[340px] items-center justify-center overflow-hidden rounded-[2rem] bg-[#0c0818] shadow-2xl transition-all',
							showStickerBorder && mediaUrl ? 'border-8 border-white' : 'border-2 border-dashed border-white/20',
							isDraggingFile ? 'ring-4 ring-accent-cyan/60' : ''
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
										<path d="M12 16V4m0 0l-4 4m4-4l4 4" stroke-linecap="round" stroke-linejoin="round" />
										<path d="M4 17v1a2 2 0 002 2h12a2 2 0 002-2v-1" stroke-linecap="round" />
									</svg>
								</div>
								<span class="mt-4 text-base font-bold text-white">
									Upload Foto atau Video Lokal
								</span>
								<span class="mt-1.5 text-xs leading-relaxed text-slate-400">
									Klik di sini atau seret file PNG, JPG, WebP, GIF, MP4, atau WebM dari komputer Anda.
								</span>
								<span
									class="mt-4 inline-flex rounded-full bg-svelte px-4 py-1.5 text-xs font-bold text-white"
								>
									Pilih File Media
								</span>
							</button>
						{:else}
							<!-- Media Foto / Video yang Diupload -->
							<div
								class="pointer-events-none absolute inset-0 overflow-hidden"
								style:filter={activeFilter.cssFilter}
							>
								{#if mediaType === 'video'}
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

							<!-- Render Coretan Brush SVG -->
							<svg
								viewBox="0 0 340 340"
								class="pointer-events-none absolute inset-0 h-full w-full"
								aria-hidden="true"
							>
								{#each brushStrokes as stroke (stroke.id)}
									{#if stroke.points.length === 1}
										<circle
											cx={stroke.points[0].x * 3.4}
											cy={stroke.points[0].y * 3.4}
											r={stroke.size / 2}
											fill={stroke.color}
											opacity={stroke.opacity}
											style={stroke.glow
												? `filter: drop-shadow(0 0 6px ${stroke.color})`
												: undefined}
										/>
									{:else if stroke.points.length > 1}
										<path
											d={buildSmoothSvgPath(stroke.points)}
											fill="none"
											stroke={stroke.color}
											stroke-width={stroke.size}
											stroke-linecap="round"
											stroke-linejoin="round"
											opacity={stroke.opacity}
											style={stroke.glow
												? `filter: drop-shadow(0 0 6px ${stroke.color})`
												: undefined}
										/>
									{/if}
								{/each}
							</svg>

							<!-- Render Semua Layer Emoji (Bisa Drag Langsung) -->
							{#each emojiLayers as emoji (emoji.id)}
								<button
									type="button"
									aria-label={`Pindahkan emoji ${emoji.symbol}`}
									onpointerdown={(e) => startLayerDrag('emoji', emoji.id, e)}
									onpointermove={moveLayerDrag}
									onpointerup={stopLayerDrag}
									onpointercancel={stopLayerDrag}
									class={[
										'absolute cursor-grab touch-none select-none rounded-xl p-1 leading-none active:cursor-grabbing',
										selectedEmojiId === emoji.id && activeTab === 'emoji'
											? 'ring-2 ring-accent-cyan ring-offset-2 ring-offset-black/40'
											: ''
									]}
									style:left={`${emoji.x}%`}
									style:top={`${emoji.y}%`}
									style:transform={`translate(-50%, -50%) rotate(${emoji.rotation}deg)`}
									style:font-size={`${emoji.size}px`}
								>
									<span class="drop-shadow-[0_6px_12px_rgba(0,0,0,0.55)]">{emoji.symbol}</span>
								</button>
							{/each}

							<!-- Render Semua Layer Teks (Bisa Drag Langsung) -->
							{#each textLayers as text (text.id)}
								<button
									type="button"
									onpointerdown={(e) => startLayerDrag('text', text.id, e)}
									onpointermove={moveLayerDrag}
									onpointerup={stopLayerDrag}
									onpointercancel={stopLayerDrag}
									class={[
										'absolute max-w-[88%] cursor-grab touch-none select-none rounded-lg px-2.5 py-1 text-center leading-tight active:cursor-grabbing',
										selectedTextId === text.id && activeTab === 'text'
											? 'ring-2 ring-svelte ring-offset-2 ring-offset-black/40'
											: ''
									]}
									style:left={`${text.x}%`}
									style:top={`${text.y}%`}
									style:transform={`translate(-50%, -50%) rotate(${text.rotation}deg)`}
									style:font-size={`${text.fontSize}px`}
									style:color={text.color}
									style:background-color={text.bgColor}
									style:font-family={text.fontFamily === 'serif'
										? 'Georgia, serif'
										: text.fontFamily === 'mono'
											? 'Consolas, monospace'
											: '"Segoe UI", system-ui, sans-serif'}
									style:font-weight={text.bold ? '800' : '500'}
									style:font-style={text.italic ? 'italic' : 'normal'}
									style:text-transform={text.uppercase ? 'uppercase' : 'none'}
									style:text-shadow={text.stroke
										? '-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000, 0 3px 8px rgba(0,0,0,0.7)'
										: 'none'}
								>
									{text.content || 'TEKS'}
								</button>
							{/each}

							{#if isBrushDrawingMode}
								<span
									class="pointer-events-none absolute left-3 top-3 z-30 rounded-full border border-violet-400/40 bg-violet-600/85 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white shadow"
								>
									Mode Kuas Aktif
								</span>
								<div
									role="presentation"
									class="absolute inset-0 z-20 cursor-crosshair touch-none"
									onpointerdown={startBrushStroke}
									onpointermove={moveBrushStroke}
									onpointerup={stopBrushStroke}
									onpointercancel={stopBrushStroke}
								></div>
							{/if}
						{/if}
					</div>

					{#if uploadError}
						<p class="mt-3 text-center text-xs font-medium text-rose-400">{uploadError}</p>
					{/if}

					<!-- Tombol Aksi Media & Download -->
					<div class="mt-4 flex w-full max-w-[340px] flex-wrap items-center justify-center gap-2.5">
						<button
							type="button"
							onclick={() => fileInputEl?.click()}
							class="cursor-pointer rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:border-accent-cyan/60 hover:bg-white/10"
						>
							{mediaUrl ? 'Ganti Media' : 'Pilih Foto / Video'}
						</button>

						{#if mediaType === 'video'}
							<button
								type="button"
								onclick={toggleVideoPlayback}
								class="cursor-pointer rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
							>
								{videoPaused ? '▶ Putar' : '❚❚ Jeda'}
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
						<div class="mt-5 grid w-full max-w-[340px] grid-cols-2 gap-3">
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
								{isExportingGif ? 'Membuat GIF...' : 'Download GIF (.GIF)'}
							</StarBorder>
						</div>

						<p class="mt-3 text-center font-mono text-[11px] text-slate-400">
							{exportStatus ||
								(isBrushDrawingMode
									? `File: ${mediaName} • Mode Kuas aktif — coret langsung di kanvas`
									: `File: ${mediaName} • Seret teks atau emoji langsung di kanvas`)}
						</p>
					{/if}
				</div>

				<!-- Kolom Kanan: Kontrol Multi-Text, Multi-Emoji & Filter -->
				<div class="relative rounded-2xl border border-white/10 bg-black/30 p-5 sm:p-6 lg:col-span-7">
					{#if !mediaUrl}
						<div
							class="flex min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-black/25 p-8 text-center"
						>
							<span class="font-mono text-xs font-semibold uppercase tracking-widest text-svelte-light">
								Langkah 1 Wajib Upload
							</span>
							<h3 class="mt-2 text-xl font-bold text-white">
								Upload Foto atau Video Dulu untuk Mulai Mengedit
							</h3>
							<p class="mt-2 max-w-md text-sm text-slate-400">
								Setelah foto atau video diunggah, panel kontrol untuk menambah teks, mengatur gaya
								font, menambah/menghapus emoji, memasang filter, dan export PNG/GIF akan langsung aktif.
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
						<div class="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
							<div class="inline-flex flex-wrap rounded-full border border-white/10 bg-white/5 p-1">
								<button
									type="button"
									onclick={() => (activeTab = 'text')}
									class={[
										'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition',
										activeTab === 'text' ? 'bg-svelte text-white' : 'text-slate-300 hover:text-white'
									]}
								>
									Teks ({textLayers.length})
								</button>
								<button
									type="button"
									onclick={() => (activeTab = 'emoji')}
									class={[
										'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition',
										activeTab === 'emoji'
											? 'bg-accent-cyan text-slate-950'
											: 'text-slate-300 hover:text-white'
									]}
								>
									Emoji ({emojiLayers.length})
								</button>
								<button
									type="button"
									onclick={() => (activeTab = 'brush')}
									class={[
										'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition',
										activeTab === 'brush'
											? 'bg-violet-500 text-white'
											: 'text-slate-300 hover:text-white'
									]}
								>
									Brush ({brushStrokes.length})
								</button>
								<button
									type="button"
									onclick={() => (activeTab = 'filter')}
									class={[
										'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition',
										activeTab === 'filter'
											? 'bg-accent-emerald text-slate-950'
											: 'text-slate-300 hover:text-white'
									]}
								>
									Filter & Bingkai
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

						{#if activeTab === 'text'}
							<!-- Daftar Layer Teks -->
							<div class="space-y-5">
								<div class="flex flex-wrap items-center gap-2">
									{#each textLayers as layer, index (layer.id)}
										<div
											class={[
												'inline-flex items-center gap-1 rounded-full border pl-3 pr-1.5 py-1 text-xs font-semibold transition',
												selectedTextId === layer.id
													? 'border-svelte bg-svelte/20 text-white'
													: 'border-white/10 bg-white/5 text-slate-300'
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
											Belum ada teks. Klik <strong class="text-white">+ Tambah Teks</strong> untuk membuat teks baru.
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
									<div class="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
										<div class="flex flex-wrap items-center justify-between gap-2">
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
															'cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition',
															selectedText.fontSize === preset.size
																? 'border-svelte bg-svelte/25 text-white'
																: 'border-white/10 bg-white/5 text-slate-300 hover:text-white'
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
												<div class="flex items-center gap-1 rounded-lg border border-white/15 bg-black/50 px-2 py-0.5">
													<input
														type="number"
														aria-label="Ukuran font dalam piksel"
														min={12}
														max={84}
														value={selectedText.fontSize}
														oninput={(e) => {
															const val = Number((e.currentTarget as HTMLInputElement).value);
															if (val >= 12 && val <= 84) setTextSize(val);
														}}
														onchange={(e) =>
															setTextSize(Number((e.currentTarget as HTMLInputElement).value))}
														class="w-11 bg-transparent text-center font-mono text-xs font-bold text-white outline-none"
													/>
													<span class="font-mono text-[10px] text-slate-400">px</span>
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

									<!-- Gaya Font & Toggle -->
									<div class="grid gap-4 sm:grid-cols-2">
										<div>
											<p class="font-mono text-xs text-slate-300">Jenis Font</p>
											<div class="mt-2 flex gap-2">
												{#each ['sans', 'serif', 'mono'] as fam (fam)}
													<button
														type="button"
														onclick={() => (selectedText.fontFamily = fam as 'sans' | 'serif' | 'mono')}
														class={[
															'flex-1 cursor-pointer rounded-lg border py-1.5 text-xs font-semibold capitalize',
															selectedText.fontFamily === fam
																? 'border-svelte bg-svelte/20 text-white'
																: 'border-white/10 bg-white/5 text-slate-300'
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
													onclick={() => (selectedText.bold = !selectedText.bold)}
													class={[
														'cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold',
														selectedText.bold
															? 'border-accent-cyan bg-accent-cyan/20 text-white'
															: 'border-white/10 bg-white/5 text-slate-300'
													]}
												>
													Bold
												</button>
												<button
													type="button"
													onclick={() => (selectedText.italic = !selectedText.italic)}
													class={[
														'cursor-pointer rounded-lg border px-3 py-1.5 text-xs italic',
														selectedText.italic
															? 'border-accent-cyan bg-accent-cyan/20 text-white'
															: 'border-white/10 bg-white/5 text-slate-300'
													]}
												>
													Italic
												</button>
												<button
													type="button"
													onclick={() => (selectedText.uppercase = !selectedText.uppercase)}
													class={[
														'cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold',
														selectedText.uppercase
															? 'border-accent-cyan bg-accent-cyan/20 text-white'
															: 'border-white/10 bg-white/5 text-slate-300'
													]}
												>
													UPPER
												</button>
												<button
													type="button"
													onclick={() => (selectedText.stroke = !selectedText.stroke)}
													class={[
														'cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold',
														selectedText.stroke
															? 'border-accent-cyan bg-accent-cyan/20 text-white'
															: 'border-white/10 bg-white/5 text-slate-300'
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
															'h-7 w-7 cursor-pointer rounded-full border-2 transition',
															selectedText.color === c ? 'border-white scale-110' : 'border-white/20'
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
											<p class="font-mono text-xs text-slate-300">Latar Belakang Teks</p>
											<div class="mt-2 flex flex-wrap gap-1.5">
												{#each TEXT_BGS as bg (bg.label)}
													<button
														type="button"
														onclick={() => (selectedText.bgColor = bg.value)}
														class={[
															'cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium',
															selectedText.bgColor === bg.value
																? 'border-accent-cyan bg-accent-cyan/20 text-white'
																: 'border-white/10 bg-white/5 text-slate-300'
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
											<label for="txt-rot" class="block font-mono text-xs text-slate-300">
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
											<label for="txt-x" class="block font-mono text-xs text-slate-300">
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
											<label for="txt-y" class="block font-mono text-xs text-slate-300">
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
						{:else if activeTab === 'emoji'}
							<!-- Panel Tambah, Hapus & Atur Posisi Emoji -->
							<div class="space-y-5">
								<div>
									<p class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300">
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
										<p class="font-mono text-xs text-slate-300">Emoji Aktif di Kanvas</p>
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
													'inline-flex items-center gap-1.5 rounded-full border pl-3 pr-1.5 py-1 text-sm transition',
													selectedEmojiId === layer.id
														? 'border-accent-cyan bg-accent-cyan/20 text-white'
														: 'border-white/10 bg-white/5 text-slate-300'
												]}
											>
												<button
													type="button"
													onclick={() => (selectedEmojiId = layer.id)}
													class="cursor-pointer"
												>
													{layer.symbol} <span class="font-mono text-[10px] text-slate-400">#{index + 1}</span>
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
												Tidak ada emoji. Pilih salah satu emoji di atas untuk menambahkan.
											</p>
										{/each}
									</div>
								</div>

								{#if selectedEmoji}
									<div class="grid gap-4 border-t border-white/10 pt-4 sm:grid-cols-2">
										<div>
											<label for="em-x" class="block font-mono text-xs text-slate-300">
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
											<label for="em-y" class="block font-mono text-xs text-slate-300">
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
											<label for="em-size" class="block font-mono text-xs text-slate-300">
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
											<label for="em-rot" class="block font-mono text-xs text-slate-300">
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
						{:else if activeTab === 'brush'}
							<!-- Panel Kuas / Coretan Bebas -->
							<div class="space-y-5">
								<div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
									<div class="flex items-center gap-3">
										<div class="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-black/50">
											<span
												class="inline-block rounded-full"
												style:width={`${clamp(brushSize, 4, 28)}px`}
												style:height={`${clamp(brushSize, 4, 28)}px`}
												style:background-color={brushColor}
												style:opacity={brushOpacity / 100}
												style:box-shadow={brushGlow ? `0 0 12px ${brushColor}` : 'none'}
											></span>
										</div>
										<div>
											<p class="text-xs font-bold text-white">Mode Gambar di Kanvas</p>
											<p class="text-[11px] text-slate-400">
												{brushDrawEnabled
													? 'Coret langsung pada stiker. Matikan jika ingin menggeser teks/emoji.'
													: 'Mode gambar dijeda — geser teks/emoji aktif kembali.'}
											</p>
										</div>
									</div>
									<button
										type="button"
										onclick={() => (brushDrawEnabled = !brushDrawEnabled)}
										class={[
											'cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition',
											brushDrawEnabled
												? 'bg-violet-500 text-white shadow shadow-violet-500/30'
												: 'border border-white/20 bg-black/40 text-slate-300'
										]}
									>
										{brushDrawEnabled ? 'Aktif' : 'Nonaktif'}
									</button>
								</div>

								<div>
									<p class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300">
										Warna Kuas
									</p>
									<div class="mt-2 flex flex-wrap items-center gap-2">
										{#each BRUSH_COLORS as c (c)}
											<button
												type="button"
												aria-label={`Pilih warna kuas ${c}`}
												onclick={() => (brushColor = c)}
												class={[
													'h-7 w-7 cursor-pointer rounded-full border-2 transition',
													brushColor === c ? 'scale-110 border-white' : 'border-white/20'
												]}
												style:background-color={c}
											></button>
										{/each}
										<input
											type="color"
											aria-label="Warna kuas kustom"
											bind:value={brushColor}
											class="h-7 w-8 cursor-pointer rounded border border-white/20 bg-transparent"
										/>
									</div>
								</div>

								<div class="grid gap-4 sm:grid-cols-2">
									<div>
										<div class="flex items-center justify-between">
											<label for="brush-size" class="font-mono text-xs text-slate-300">
												Ukuran Kuas ({brushSize}px)
											</label>
											<div class="flex items-center gap-1">
												<button
													type="button"
													onclick={() => (brushSize = clamp(brushSize - 2, 2, 36))}
													class="cursor-pointer rounded border border-white/15 bg-white/5 px-2 py-0.5 text-xs font-bold text-slate-200 hover:text-white"
												>
													-
												</button>
												<button
													type="button"
													onclick={() => (brushSize = clamp(brushSize + 2, 2, 36))}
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
											max="36"
											bind:value={brushSize}
											class="mt-1.5 w-full accent-[#8b5cf6]"
										/>
									</div>

									<div>
										<label for="brush-opacity" class="block font-mono text-xs text-slate-300">
											Opasitas ({brushOpacity}%)
										</label>
										<input
											id="brush-opacity"
											type="range"
											min="20"
											max="100"
											bind:value={brushOpacity}
											class="mt-2.5 w-full accent-[#00d8ff]"
										/>
									</div>
								</div>

								<div class="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
									<button
										type="button"
										onclick={() => (brushGlow = !brushGlow)}
										class={[
											'cursor-pointer rounded-full border px-4 py-1.5 text-xs font-bold transition',
											brushGlow
												? 'border-accent-cyan bg-accent-cyan/20 text-white'
												: 'border-white/15 bg-white/5 text-slate-300'
										]}
									>
										Efek Neon Glow: {brushGlow ? 'ON' : 'OFF'}
									</button>

									<div class="flex flex-wrap gap-2">
										<button
											type="button"
											disabled={brushStrokes.length === 0}
											onclick={undoBrushStroke}
											class="cursor-pointer rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
										>
											Undo Goresan
										</button>
										<button
											type="button"
											disabled={brushStrokes.length === 0}
											onclick={clearBrushStrokes}
											class="cursor-pointer rounded-full border border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
										>
											Hapus Semua ({brushStrokes.length})
										</button>
									</div>
								</div>
							</div>
						{:else}
							<!-- Panel Filter & Bingkai -->
							<div class="space-y-6">
								<div>
									<p class="font-mono text-xs font-semibold uppercase tracking-wider text-slate-300">
										Pilih Filter Foto / Video
									</p>
									<div class="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
										{#each FILTERS as filter (filter.id)}
											<button
												type="button"
												onclick={() => (selectedFilterId = filter.id)}
												class={[
													'cursor-pointer rounded-xl border px-4 py-3 text-left text-xs font-bold transition',
													selectedFilterId === filter.id
														? 'border-accent-emerald bg-accent-emerald/20 text-white'
														: 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25'
												]}
											>
												{filter.label}
											</button>
										{/each}
									</div>
								</div>

								<div class="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 p-4">
									<div>
										<p class="text-sm font-bold text-white">Bingkai Stiker Die-Cut Putih</p>
										<p class="text-xs text-slate-400">
											Menampilkan garis tepi putih tebal membulat khas stiker.
										</p>
									</div>
									<button
										type="button"
										onclick={() => (showStickerBorder = !showStickerBorder)}
										class={[
											'cursor-pointer rounded-full px-4 py-1.5 text-xs font-bold transition',
											showStickerBorder
												? 'bg-accent-emerald text-slate-950'
												: 'border border-white/20 bg-black/40 text-slate-300'
										]}
									>
										{showStickerBorder ? 'Aktif' : 'Nonaktif'}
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
