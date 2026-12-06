export interface GifFrameInput {
	data: Uint8ClampedArray;
}

const PALETTE_SIZE = 256;

/**
 * Membangun Global Color Table 256 warna:
 * - 0..215: kubus RGB 6x6x6
 * - 216..255: 40 tingkat grayscale halus
 */
function buildPalette(): Uint8Array {
	const table = new Uint8Array(PALETTE_SIZE * 3);
	let offset = 0;

	for (let r = 0; r < 6; r++) {
		const rv = Math.round((r * 255) / 5);
		for (let g = 0; g < 6; g++) {
			const gv = Math.round((g * 255) / 5);
			for (let b = 0; b < 6; b++) {
				table[offset++] = rv;
				table[offset++] = gv;
				table[offset++] = Math.round((b * 255) / 5);
			}
		}
	}

	for (let i = 0; i < 40; i++) {
		const gray = Math.round((i * 255) / 39);
		table[offset++] = gray;
		table[offset++] = gray;
		table[offset++] = gray;
	}

	return table;
}

const GLOBAL_PALETTE = buildPalette();

/**
 * Memetakan pixel RGBA ke indeks palet 256 warna dalam waktu O(1).
 */
function quantizeFrame(rgba: Uint8ClampedArray, pixelCount: number): Uint8Array {
	const indices = new Uint8Array(pixelCount);

	for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
		const r = rgba[p];
		const g = rgba[p + 1];
		const b = rgba[p + 2];
		const a = rgba[p + 3];

		if (a < 16) {
			indices[i] = 216;
			continue;
		}

		const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));
		if (maxDiff < 10) {
			const grayIdx = Math.round(((r + g + b) / 3) * (39 / 255));
			indices[i] = 216 + grayIdx;
		} else {
			const ri = Math.round((r * 5) / 255);
			const gi = Math.round((g * 5) / 255);
			const bi = Math.round((b * 5) / 255);
			indices[i] = ri * 36 + gi * 6 + bi;
		}
	}

	return indices;
}

/**
 * Mengompresi array indeks palet menggunakan LZW (minCodeSize = 8, LSB-first).
 */
function encodeLzw(indices: Uint8Array): Uint8Array {
	const minCodeSize = 8;
	const clearCode = 1 << minCodeSize; // 256
	const eoiCode = clearCode + 1; // 257

	const out: number[] = [minCodeSize];
	const subBlock: number[] = [];

	let curByte = 0;
	let curBits = 0;

	const pushByte = (b: number) => {
		subBlock.push(b & 0xff);
		if (subBlock.length === 255) {
			out.push(255, ...subBlock);
			subBlock.length = 0;
		}
	};

	const writeBits = (code: number, width: number) => {
		curByte |= code << curBits;
		curBits += width;
		while (curBits >= 8) {
			pushByte(curByte);
			curByte >>>= 8;
			curBits -= 8;
		}
	};

	let codeSize = minCodeSize + 1;
	let nextCode = eoiCode + 1;
	const dict = new Map<number, number>();

	writeBits(clearCode, codeSize);

	if (indices.length === 0) {
		writeBits(eoiCode, codeSize);
		if (curBits > 0) pushByte(curByte);
		if (subBlock.length > 0) out.push(subBlock.length, ...subBlock);
		out.push(0);
		return new Uint8Array(out);
	}

	let prefix = indices[0];
	for (let i = 1; i < indices.length; i++) {
		const suffix = indices[i];
		const key = (prefix << 8) | suffix;
		const existing = dict.get(key);

		if (existing !== undefined) {
			prefix = existing;
		} else {
			writeBits(prefix, codeSize);
			if (nextCode < 4096) {
				if (nextCode === 1 << codeSize && codeSize < 12) {
					codeSize++;
				}
				dict.set(key, nextCode++);
			} else {
				writeBits(clearCode, codeSize);
				dict.clear();
				codeSize = minCodeSize + 1;
				nextCode = eoiCode + 1;
			}
			prefix = suffix;
		}
	}

	writeBits(prefix, codeSize);
	if (nextCode === 1 << codeSize && codeSize < 12) {
		codeSize++;
	}
	writeBits(eoiCode, codeSize);

	if (curBits > 0) {
		pushByte(curByte);
	}
	if (subBlock.length > 0) {
		out.push(subBlock.length, ...subBlock);
	}
	out.push(0); // block terminator

	return new Uint8Array(out);
}

/**
 * Meng-encode kumpulan frame menjadi file animasi GIF89a (Blob `image/gif`).
 */
export function encodeGif(
	frames: GifFrameInput[],
	width: number,
	height: number,
	delayCs = 10
): Blob {
	if (frames.length === 0) {
		throw new Error('Minimal dibutuhkan 1 frame untuk membuat GIF.');
	}

	const chunks: Uint8Array[] = [];
	const pixelCount = width * height;
	const safeDelay = Math.max(2, Math.round(delayCs));

	chunks.push(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]));

	chunks.push(
		new Uint8Array([
			width & 0xff,
			(width >> 8) & 0xff,
			height & 0xff,
			(height >> 8) & 0xff,
			0xf7,
			0x00,
			0x00
		])
	);

	chunks.push(GLOBAL_PALETTE);

	if (frames.length > 1) {
		chunks.push(
			new Uint8Array([
				0x21,
				0xff,
				0x0b,
				0x4e,
				0x45,
				0x54,
				0x53,
				0x43,
				0x41,
				0x50,
				0x45,
				0x32,
				0x2e,
				0x30,
				0x03,
				0x01,
				0x00,
				0x00,
				0x00
			])
		);
	}

	for (const frame of frames) {
		chunks.push(
			new Uint8Array([
				0x21,
				0xf9,
				0x04,
				0x04,
				safeDelay & 0xff,
				(safeDelay >> 8) & 0xff,
				0x00,
				0x00
			])
		);

		chunks.push(
			new Uint8Array([
				0x2c,
				0x00,
				0x00,
				0x00,
				0x00,
				width & 0xff,
				(width >> 8) & 0xff,
				height & 0xff,
				(height >> 8) & 0xff,
				0x00
			])
		);

		const indices = quantizeFrame(frame.data, pixelCount);
		chunks.push(encodeLzw(indices));
	}

	chunks.push(new Uint8Array([0x3b]));

	const totalBytes = chunks.reduce((sum, part) => sum + part.length, 0);
	const output = new Uint8Array(totalBytes);
	let offset = 0;
	for (const part of chunks) {
		output.set(part, offset);
		offset += part.length;
	}

	return new Blob([output], { type: 'image/gif' });
}
