import type {
	BrushBlendMode,
	BrushPoint,
	BrushStroke,
	SprayDot
} from './colorPalettes';

export const BRUSH_BUCKET_ORDER: BrushBlendMode[] = [
	'color',
	'hue',
	'multiply',
	'overlay',
	'screen',
	'source-over'
];

export function generateSprayDots(
	center: BrushPoint,
	brushSize: number
): SprayDot[] {
	const spreadPct = Math.max(1.2, (brushSize / 340) * 100 * 0.85);
	const dotCount = Math.min(26, Math.max(10, Math.round(brushSize * 0.65)));
	const dots: SprayDot[] = [];

	for (let i = 0; i < dotCount; i++) {
		const angle = Math.random() * Math.PI * 2;
		const dist = Math.sqrt(Math.random()) * spreadPct;
		const x = center.x + Math.cos(angle) * dist;
		const y = center.y + Math.sin(angle) * dist;
		if (x < 0 || x > 100 || y < 0 || y > 100) continue;
		const r = Math.max(0.7, Math.min(3.2, brushSize * (0.04 + Math.random() * 0.08)));
		dots.push({ x, y, r });
	}

	return dots;
}

function drawSmoothPath(
	ctx: CanvasRenderingContext2D,
	points: BrushPoint[],
	size: number
) {
	const p0 = points[0];
	ctx.moveTo((p0.x / 100) * size, (p0.y / 100) * size);
	if (points.length === 2) {
		const p1 = points[1];
		ctx.lineTo((p1.x / 100) * size, (p1.y / 100) * size);
		return;
	}
	for (let i = 1; i < points.length - 1; i++) {
		const curr = points[i];
		const next = points[i + 1];
		const cx = (curr.x / 100) * size;
		const cy = (curr.y / 100) * size;
		const mx = ((curr.x + next.x) / 2 / 100) * size;
		const my = ((curr.y + next.y) / 2 / 100) * size;
		ctx.quadraticCurveTo(cx, cy, mx, my);
	}
	const last = points[points.length - 1];
	ctx.lineTo((last.x / 100) * size, (last.y / 100) * size);
}

export function renderBrushBucket(
	ctx: CanvasRenderingContext2D,
	size: number,
	strokes: BrushStroke[],
	targetBlend: BrushBlendMode
): void {
	ctx.clearRect(0, 0, size, size);
	const scaleRatio = size / 340;

	for (const stroke of strokes) {
		if (stroke.tool === 'eraser') {
			if (stroke.points.length === 0) continue;
			ctx.save();
			ctx.globalCompositeOperation = 'destination-out';
			ctx.globalAlpha = 1;
			ctx.fillStyle = '#000000';
			ctx.strokeStyle = '#000000';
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
				ctx.fill();
			} else {
				ctx.beginPath();
				ctx.lineCap = 'round';
				ctx.lineJoin = 'round';
				ctx.lineWidth = stroke.size * scaleRatio;
				drawSmoothPath(ctx, stroke.points, size);
				ctx.stroke();
			}
			ctx.restore();
			continue;
		}

		if (stroke.blendMode !== targetBlend) continue;
		if (stroke.tool !== 'spray' && stroke.points.length === 0) continue;

		ctx.save();
		ctx.globalCompositeOperation = 'source-over';
		ctx.globalAlpha = stroke.opacity;

		if (stroke.tool === 'tint') {
			ctx.shadowColor = stroke.color;
			ctx.shadowBlur = Math.max(4, stroke.size * 0.35) * scaleRatio;
		} else if (stroke.glow) {
			ctx.shadowColor = stroke.color;
			ctx.shadowBlur = 10 * scaleRatio;
		}

		if (stroke.tool === 'spray') {
			const dots = stroke.sprayDots ?? [];
			ctx.fillStyle = stroke.color;
			for (const dot of dots) {
				ctx.beginPath();
				ctx.arc(
					(dot.x / 100) * size,
					(dot.y / 100) * size,
					dot.r * scaleRatio,
					0,
					Math.PI * 2
				);
				ctx.fill();
			}
		} else if (
			stroke.tool === 'line' ||
			stroke.tool === 'rect' ||
			stroke.tool === 'circle'
		) {
			const start = stroke.points[0];
			const end = stroke.points[stroke.points.length - 1];
			const x1 = (start.x / 100) * size;
			const y1 = (start.y / 100) * size;
			const x2 = (end.x / 100) * size;
			const y2 = (end.y / 100) * size;

			ctx.lineWidth = Math.max(1.5, stroke.size * scaleRatio);
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';
			ctx.strokeStyle = stroke.color;
			ctx.fillStyle = stroke.color;

			if (stroke.tool === 'line') {
				ctx.beginPath();
				ctx.moveTo(x1, y1);
				ctx.lineTo(x2, y2);
				ctx.stroke();
			} else if (stroke.tool === 'rect') {
				const rx = Math.min(x1, x2);
				const ry = Math.min(y1, y2);
				const rw = Math.abs(x2 - x1);
				const rh = Math.abs(y2 - y1);
				if (stroke.shapeFill) {
					ctx.fillRect(rx, ry, rw, rh);
				} else {
					ctx.strokeRect(rx, ry, rw, rh);
				}
			} else {
				const cx = (x1 + x2) / 2;
				const cy = (y1 + y2) / 2;
				const rx = Math.max(1, Math.abs(x2 - x1) / 2);
				const ry = Math.max(1, Math.abs(y2 - y1) / 2);
				ctx.beginPath();
				ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
				if (stroke.shapeFill) {
					ctx.fill();
				} else {
					ctx.stroke();
				}
			}
		} else {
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
				ctx.lineCap = stroke.tool === 'highlighter' ? 'butt' : 'round';
				ctx.lineJoin = 'round';
				ctx.lineWidth = stroke.size * scaleRatio;
				ctx.strokeStyle = stroke.color;
				drawSmoothPath(ctx, stroke.points, size);
				ctx.stroke();
			}
		}

		ctx.restore();
	}
}

export function getActiveBrushBuckets(strokes: BrushStroke[]): BrushBlendMode[] {
	const present = new Set<BrushBlendMode>();
	for (const stroke of strokes) {
		if (stroke.tool === 'eraser') continue;
		present.add(stroke.blendMode);
	}
	return BRUSH_BUCKET_ORDER.filter((mode) => present.has(mode));
}

export function compositeBrushLayers(
	targetCtx: CanvasRenderingContext2D,
	size: number,
	strokes: BrushStroke[],
	scratchCanvas?: HTMLCanvasElement
): void {
	const buckets = getActiveBrushBuckets(strokes);
	if (buckets.length === 0) return;

	const offscreen = scratchCanvas ?? document.createElement('canvas');
	if (offscreen.width !== size || offscreen.height !== size) {
		offscreen.width = size;
		offscreen.height = size;
	}
	const scratchCtx = offscreen.getContext('2d');
	if (!scratchCtx) return;

	for (const bucket of buckets) {
		renderBrushBucket(scratchCtx, size, strokes, bucket);
		targetCtx.save();
		targetCtx.globalCompositeOperation = bucket;
		targetCtx.drawImage(offscreen, 0, 0);
		targetCtx.restore();
	}
}
