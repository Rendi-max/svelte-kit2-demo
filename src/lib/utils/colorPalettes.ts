export type PaletteId = 'vibrant' | 'pastel' | 'warm' | 'cool' | 'mono';

export interface ColorSwatch {
	hex: string;
	name: string;
}

export interface ColorPaletteGroup {
	id: PaletteId;
	label: string;
	colors: ColorSwatch[];
}

export type BrushTool =
	| 'pen'
	| 'tint'
	| 'highlighter'
	| 'spray'
	| 'line'
	| 'rect'
	| 'circle'
	| 'eraser'
	| 'eyedropper';

export type DrawableBrushTool = Exclude<BrushTool, 'eyedropper'>;

export type BrushBlendMode =
	| 'source-over'
	| 'color'
	| 'hue'
	| 'multiply'
	| 'overlay'
	| 'screen';

export type TintBlendMode =
	| 'color'
	| 'multiply'
	| 'overlay'
	| 'soft-light'
	| 'hue';

export interface BrushPoint {
	x: number;
	y: number;
}

export interface SprayDot {
	x: number;
	y: number;
	r: number;
}

export interface BrushStroke {
	id: number;
	tool: DrawableBrushTool;
	points: BrushPoint[];
	sprayDots?: SprayDot[];
	color: string;
	size: number;
	opacity: number;
	glow: boolean;
	blendMode: BrushBlendMode;
	shapeFill?: boolean;
}

export interface ImageAdjustments {
	brightness: number;
	contrast: number;
	saturation: number;
	hueRotate: number;
	sepia: number;
	tintColor: string;
	tintOpacity: number;
	tintBlend: TintBlendMode;
}

export const COLOR_PALETTES: ColorPaletteGroup[] = [
	{
		id: 'vibrant',
		label: 'Vibrant',
		colors: [
			{ hex: '#ff3e00', name: 'Svelte Orange' },
			{ hex: '#ff006e', name: 'Neon Magenta' },
			{ hex: '#ffbe0b', name: 'Electric Amber' },
			{ hex: '#34d399', name: 'Mint Pulse' },
			{ hex: '#00d8ff', name: 'Cyber Cyan' },
			{ hex: '#3b82f6', name: 'Hyper Blue' },
			{ hex: '#8b5cf6', name: 'Vivid Violet' },
			{ hex: '#a855f7', name: 'Laser Purple' },
			{ hex: '#fb7185', name: 'Coral Spark' }
		]
	},
	{
		id: 'pastel',
		label: 'Pastel',
		colors: [
			{ hex: '#ffb3ba', name: 'Blush Pink' },
			{ hex: '#ffdfba', name: 'Peach Cream' },
			{ hex: '#ffffba', name: 'Butter Glow' },
			{ hex: '#baffc9', name: 'Matcha Mint' },
			{ hex: '#bae1ff', name: 'Baby Sky' },
			{ hex: '#d8b4fe', name: 'Soft Lavender' },
			{ hex: '#f5d0fe', name: 'Lilac Mist' },
			{ hex: '#a7f3d0', name: 'Seafoam' },
			{ hex: '#fde68a', name: 'Vanilla Sun' }
		]
	},
	{
		id: 'warm',
		label: 'Warm & Earth',
		colors: [
			{ hex: '#7f1d1d', name: 'Crimson Wood' },
			{ hex: '#b91c1c', name: 'Brick Red' },
			{ hex: '#c2410c', name: 'Terracotta' },
			{ hex: '#d97706', name: 'Ochre Gold' },
			{ hex: '#f59e0b', name: 'Honey Amber' },
			{ hex: '#92400e', name: 'Roasted Cocoa' },
			{ hex: '#a16207', name: 'Bronze' },
			{ hex: '#d6b28d', name: 'Warm Sand' },
			{ hex: '#fef3c7', name: 'Ivory Cream' }
		]
	},
	{
		id: 'cool',
		label: 'Cool & Ocean',
		colors: [
			{ hex: '#082f49', name: 'Abyss Navy' },
			{ hex: '#0369a1', name: 'Deep Ocean' },
			{ hex: '#0ea5e9', name: 'Azure Wave' },
			{ hex: '#06b6d4', name: 'Lagoon Cyan' },
			{ hex: '#14b8a6', name: 'Teal Tide' },
			{ hex: '#10b981', name: 'Emerald Reef' },
			{ hex: '#4f46e5', name: 'Indigo Dusk' },
			{ hex: '#6366f1', name: 'Periwinkle' },
			{ hex: '#e0f2fe', name: 'Glacier Ice' }
		]
	},
	{
		id: 'mono',
		label: 'Monochrome',
		colors: [
			{ hex: '#ffffff', name: 'Pure White' },
			{ hex: '#f1f5f9', name: 'Snow' },
			{ hex: '#cbd5e1', name: 'Silver Mist' },
			{ hex: '#94a3b8', name: 'Cool Gray' },
			{ hex: '#64748b', name: 'Slate' },
			{ hex: '#475569', name: 'Steel' },
			{ hex: '#334155', name: 'Charcoal' },
			{ hex: '#1e293b', name: 'Graphite' },
			{ hex: '#090b14', name: 'Obsidian' }
		]
	}
];

export const BRUSH_BLEND_MODES: { id: BrushBlendMode; label: string }[] = [
	{ id: 'source-over', label: 'Normal' },
	{ id: 'color', label: 'Colorize' },
	{ id: 'hue', label: 'Hue' },
	{ id: 'multiply', label: 'Multiply' },
	{ id: 'overlay', label: 'Overlay' },
	{ id: 'screen', label: 'Screen' }
];

export const TINT_BLEND_MODES: { id: TintBlendMode; label: string }[] = [
	{ id: 'color', label: 'Color' },
	{ id: 'multiply', label: 'Multiply' },
	{ id: 'overlay', label: 'Overlay' },
	{ id: 'soft-light', label: 'Soft Light' },
	{ id: 'hue', label: 'Hue' }
];

export const DEFAULT_IMAGE_ADJUSTMENTS: ImageAdjustments = {
	brightness: 100,
	contrast: 100,
	saturation: 100,
	hueRotate: 0,
	sepia: 0,
	tintColor: '#ff3e00',
	tintOpacity: 0,
	tintBlend: 'color'
};

export function buildCombinedCssFilter(
	baseFilter: string,
	adj: ImageAdjustments
): string {
	const parts: string[] = [];
	if (baseFilter && baseFilter !== 'none') {
		parts.push(baseFilter);
	}
	if (adj.brightness !== 100) {
		parts.push(`brightness(${(adj.brightness / 100).toFixed(2)})`);
	}
	if (adj.contrast !== 100) {
		parts.push(`contrast(${(adj.contrast / 100).toFixed(2)})`);
	}
	if (adj.saturation !== 100) {
		parts.push(`saturate(${(adj.saturation / 100).toFixed(2)})`);
	}
	if (adj.hueRotate !== 0) {
		parts.push(`hue-rotate(${adj.hueRotate}deg)`);
	}
	if (adj.sepia > 0) {
		parts.push(`sepia(${(adj.sepia / 100).toFixed(2)})`);
	}
	return parts.length > 0 ? parts.join(' ') : 'none';
}

export function normalizeHexColor(input: string): string | null {
	const cleaned = input.trim().toLowerCase();
	const withHash = cleaned.startsWith('#') ? cleaned : `#${cleaned}`;
	if (/^#[0-9a-f]{6}$/.test(withHash)) {
		return withHash;
	}
	if (/^#[0-9a-f]{3}$/.test(withHash)) {
		const r = withHash[1];
		const g = withHash[2];
		const b = withHash[3];
		return `#${r}${r}${g}${g}${b}${b}`;
	}
	return null;
}

export function rgbToHex(r: number, g: number, b: number): string {
	const toHex = (value: number) =>
		Math.min(255, Math.max(0, Math.round(value)))
			.toString(16)
			.padStart(2, '0');
	return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
