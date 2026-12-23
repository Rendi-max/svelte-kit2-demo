export interface GifFrameInput {
	data: Uint8ClampedArray;
	delayCs?: number;
}

export interface DecodedGifFrame {
	data: Uint8ClampedArray;
	delayCs: number;
}

export interface DecodedGif {
	width: number;
	height: number;
	frames: DecodedGifFrame[];
}

const PALETTE_SIZE = 256;

interface ColorBin {
	r: number;
	g: number;
	b: number;
	count: number;
}

interface ColorBox {
	bins: ColorBin[];
	rMin: number;
	rMax: number;
	gMin: number;
	gMax: number;
	bMin: number;
	bMax: number;
	totalCount: number;
}

function makeColorBox(bins: ColorBin[]): ColorBox {
	let rMin = 255;
	let rMax = 0;
	let gMin = 255;
	let gMax = 0;
	let bMin = 255;
	let bMax = 0;
	let totalCount = 0;

	for (const bin of bins) {
		if (bin.r < rMin) rMin = bin.r;
		if (bin.r > rMax) rMax = bin.r;
		if (bin.g < gMin) gMin = bin.g;
		if (bin.g > gMax) gMax = bin.g;
		if (bin.b < bMin) bMin = bin.b;
		if (bin.b > bMax) bMax = bin.b;
		totalCount += bin.count;
	}

	return { bins, rMin, rMax, gMin, gMax, bMin, bMax, totalCount };
}

/**
 * Membangun Global Color Table adaptif hingga 256 warna dari seluruh frame (Median-Cut RGB555).
 */
function buildAdaptivePalette(
	frames: GifFrameInput[],
	pixelCount: number
): { palette: Uint8Array; paletteLen: number } {
	const hist = new Uint32Array(32768);
	const step = Math.max(1, Math.floor((pixelCount * frames.length) / 90000));

	for (let fi = 0; fi < frames.length; fi++) {
		const rgba = frames[fi].data;
		const start = (fi * 7) % step;
		for (let i = start; i < pixelCount; i += step) {
			const p = i * 4;
			if (rgba[p + 3] < 16) {
				// Anggap transparan sangat rendah sebagai warna gelap stiker #070510
				hist[(1 << 10) | (0 << 5) | 2]++;
				continue;
			}
			const r5 = rgba[p] >> 3;
			const g5 = rgba[p + 1] >> 3;
			const b5 = rgba[p + 2] >> 3;
			hist[(r5 << 10) | (g5 << 5) | b5]++;
		}
	}

	const bins: ColorBin[] = [];
	for (let key = 0; key < 32768; key++) {
		const count = hist[key];
		if (count === 0) continue;
		const r5 = (key >> 10) & 31;
		const g5 = (key >> 5) & 31;
		const b5 = key & 31;
		bins.push({
			r: (r5 << 3) | (r5 >> 2),
			g: (g5 << 3) | (g5 >> 2),
			b: (b5 << 3) | (b5 >> 2),
			count
		});
	}

	const palette = new Uint8Array(PALETTE_SIZE * 3);
	if (bins.length === 0) {
		return { palette, paletteLen: 1 };
	}

	const boxes: ColorBox[] = [makeColorBox(bins)];
	while (boxes.length < PALETTE_SIZE) {
		let bestBoxIdx = -1;
		let bestScore = -1;

		for (let i = 0; i < boxes.length; i++) {
			const box = boxes[i];
			if (box.bins.length < 2) continue;
			const span = Math.max(box.rMax - box.rMin, box.gMax - box.gMin, box.bMax - box.bMin);
			if (span === 0) continue;
			const score = span * Math.pow(box.totalCount, 0.35);
			if (score > bestScore) {
				bestScore = score;
				bestBoxIdx = i;
			}
		}

		if (bestBoxIdx === -1) break;

		const target = boxes[bestBoxIdx];
		const rSpan = target.rMax - target.rMin;
		const gSpan = target.gMax - target.gMin;
		const bSpan = target.bMax - target.bMin;

		target.bins.sort((a, b) => {
			if (gSpan >= rSpan && gSpan >= bSpan) return a.g - b.g;
			if (rSpan >= gSpan && rSpan >= bSpan) return a.r - b.r;
			return a.b - b.b;
		});

		const half = target.totalCount / 2;
		let acc = 0;
		let splitIdx = 1;
		for (let i = 0; i < target.bins.length - 1; i++) {
			acc += target.bins[i].count;
			if (acc >= half) {
				splitIdx = Math.max(1, i + 1);
				break;
			}
		}

		const left = makeColorBox(target.bins.slice(0, splitIdx));
		const right = makeColorBox(target.bins.slice(splitIdx));
		boxes.splice(bestBoxIdx, 1, left, right);
	}

	const paletteLen = boxes.length;
	for (let i = 0; i < paletteLen; i++) {
		const box = boxes[i];
		let rSum = 0;
		let gSum = 0;
		let bSum = 0;
		for (const bin of box.bins) {
			rSum += bin.r * bin.count;
			gSum += bin.g * bin.count;
			bSum += bin.b * bin.count;
		}
		const p = i * 3;
		palette[p] = Math.round(rSum / box.totalCount);
		palette[p + 1] = Math.round(gSum / box.totalCount);
		palette[p + 2] = Math.round(bSum / box.totalCount);
	}

	return { palette, paletteLen };
}

function findNearestColor(
	r: number,
	g: number,
	b: number,
	palette: Uint8Array,
	paletteLen: number,
	lut: Int16Array
): number {
	const cr = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
	const cg = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
	const cb = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
	const key = ((cr & 0xf8) << 7) | ((cg & 0xf8) << 2) | (cb >> 3);
	const cached = lut[key];
	if (cached >= 0) return cached;

	let bestIdx = 0;
	let bestDist = Infinity;
	for (let i = 0, p = 0; i < paletteLen; i++, p += 3) {
		const dr = cr - palette[p];
		const dg = cg - palette[p + 1];
		const db = cb - palette[p + 2];
		const dist = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
		if (dist < bestDist) {
			bestDist = dist;
			bestIdx = i;
			if (dist === 0) break;
		}
	}

	lut[key] = bestIdx;
	return bestIdx;
}

/**
 * Memetakan pixel RGBA ke indeks palet adaptif dengan Floyd-Steinberg error-diffusion dithering.
 */
function quantizeFrameDithered(
	rgba: Uint8ClampedArray,
	width: number,
	height: number,
	palette: Uint8Array,
	paletteLen: number,
	lut: Int16Array
): Uint8Array {
	const indices = new Uint8Array(width * height);
	const rowStride = (width + 2) * 3;
	let curErr = new Float32Array(rowStride);
	let nextErr = new Float32Array(rowStride);
	const diffusionScale = 0.85;

	for (let y = 0; y < height; y++) {
		nextErr.fill(0);
		for (let x = 0; x < width; x++) {
			const pixIdx = y * width + x;
			const p = pixIdx * 4;
			const eIdx = (x + 1) * 3;

			const rawR = rgba[p] + curErr[eIdx];
			const rawG = rgba[p + 1] + curErr[eIdx + 1];
			const rawB = rgba[p + 2] + curErr[eIdx + 2];

			const r = rawR < 0 ? 0 : rawR > 255 ? 255 : rawR;
			const g = rawG < 0 ? 0 : rawG > 255 ? 255 : rawG;
			const b = rawB < 0 ? 0 : rawB > 255 ? 255 : rawB;

			const idx = findNearestColor(r, g, b, palette, paletteLen, lut);
			indices[pixIdx] = idx;

			const pi = idx * 3;
			const er = (r - palette[pi]) * diffusionScale;
			const eg = (g - palette[pi + 1]) * diffusionScale;
			const eb = (b - palette[pi + 2]) * diffusionScale;

			const rightIdx = eIdx + 3;
			curErr[rightIdx] += er * (7 / 16);
			curErr[rightIdx + 1] += eg * (7 / 16);
			curErr[rightIdx + 2] += eb * (7 / 16);

			const blIdx = eIdx - 3;
			nextErr[blIdx] += er * (3 / 16);
			nextErr[blIdx + 1] += eg * (3 / 16);
			nextErr[blIdx + 2] += eb * (3 / 16);

			nextErr[eIdx] += er * (5 / 16);
			nextErr[eIdx + 1] += eg * (5 / 16);
			nextErr[eIdx + 2] += eb * (5 / 16);

			nextErr[rightIdx] += er * (1 / 16);
			nextErr[rightIdx + 1] += eg * (1 / 16);
			nextErr[rightIdx + 2] += eb * (1 / 16);
		}
		const tmp = curErr;
		curErr = nextErr;
		nextErr = tmp;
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
	const HASH_SIZE = 8192;
	const HASH_MASK = HASH_SIZE - 1;
	const hashKeys = new Int32Array(HASH_SIZE).fill(-1);
	const hashVals = new Int16Array(HASH_SIZE);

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
		let slot = ((key * 2654435761) >>> 19) & HASH_MASK;
		let existing = -1;

		while (true) {
			const k = hashKeys[slot];
			if (k === key) {
				existing = hashVals[slot];
				break;
			}
			if (k === -1) break;
			slot = (slot + 1) & HASH_MASK;
		}

		if (existing !== -1) {
			prefix = existing;
		} else {
			writeBits(prefix, codeSize);
			if (nextCode < 4096) {
				if (nextCode === 1 << codeSize && codeSize < 12) {
					codeSize++;
				}
				hashKeys[slot] = key;
				hashVals[slot] = nextCode++;
			} else {
				writeBits(clearCode, codeSize);
				hashKeys.fill(-1);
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

function buildGifHeaderChunks(
	width: number,
	height: number,
	frameCount: number,
	palette: Uint8Array
): Uint8Array[] {
	const chunks: Uint8Array[] = [
		new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]),
		new Uint8Array([
			width & 0xff,
			(width >> 8) & 0xff,
			height & 0xff,
			(height >> 8) & 0xff,
			0xf7,
			0x00,
			0x00
		]),
		palette
	];

	if (frameCount > 1) {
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

	return chunks;
}

function appendGifFrameChunks(
	chunks: Uint8Array[],
	frame: GifFrameInput,
	width: number,
	height: number,
	safeDelay: number,
	palette: Uint8Array,
	paletteLen: number,
	lut: Int16Array
) {
	const frameDelay = Math.max(2, Math.round(frame.delayCs ?? safeDelay));

	chunks.push(
		new Uint8Array([
			0x21,
			0xf9,
			0x04,
			0x04,
			frameDelay & 0xff,
			(frameDelay >> 8) & 0xff,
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

	const indices = quantizeFrameDithered(frame.data, width, height, palette, paletteLen, lut);
	chunks.push(encodeLzw(indices));
}

function finalizeGifBlob(chunks: Uint8Array[]): Blob {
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

	const pixelCount = width * height;
	const safeDelay = Math.max(2, Math.round(delayCs));
	const { palette, paletteLen } = buildAdaptivePalette(frames, pixelCount);
	const lut = new Int16Array(32768).fill(-1);
	const chunks = buildGifHeaderChunks(width, height, frames.length, palette);

	for (const frame of frames) {
		appendGifFrameChunks(chunks, frame, width, height, safeDelay, palette, paletteLen, lut);
	}

	return finalizeGifBlob(chunks);
}

/**
 * Versi non-blocking dari `encodeGif` yang memberi jeda ke event loop browser
 * agar UI dan indikator progres tetap mulus saat mengompresi banyak frame.
 */
export async function encodeGifAsync(
	frames: GifFrameInput[],
	width: number,
	height: number,
	delayCs = 10,
	onProgress?: (done: number, total: number) => void
): Promise<Blob> {
	if (frames.length === 0) {
		throw new Error('Minimal dibutuhkan 1 frame untuk membuat GIF.');
	}

	const pixelCount = width * height;
	const safeDelay = Math.max(2, Math.round(delayCs));
	const { palette, paletteLen } = buildAdaptivePalette(frames, pixelCount);
	const lut = new Int16Array(32768).fill(-1);
	const chunks = buildGifHeaderChunks(width, height, frames.length, palette);

	for (let i = 0; i < frames.length; i++) {
		appendGifFrameChunks(chunks, frames[i], width, height, safeDelay, palette, paletteLen, lut);
		onProgress?.(i + 1, frames.length);
		if ((i + 1) % 4 === 0) {
			await new Promise((r) => setTimeout(r, 0));
		}
	}

	return finalizeGifBlob(chunks);
}

function decodeGifLzw(
	bytes: Uint8Array,
	startPos: number,
	minCodeSize: number,
	pixelCount: number
): { indices: Uint8Array; nextPos: number } {
	const indices = new Uint8Array(pixelCount);
	const clearCode = 1 << minCodeSize;
	const eoiCode = clearCode + 1;

	const prefixes = new Int32Array(4096);
	const suffixes = new Uint8Array(4096);
	const firstChars = new Uint8Array(4096);
	const stack = new Uint8Array(4096);

	for (let c = 0; c < clearCode; c++) {
		prefixes[c] = -1;
		suffixes[c] = c;
		firstChars[c] = c;
	}

	let pos = startPos;
	let subRemain = 0;
	let bitBuf = 0;
	let bitCount = 0;

	const nextByte = (): number => {
		while (subRemain === 0) {
			if (pos >= bytes.length) return -1;
			subRemain = bytes[pos++];
			if (subRemain === 0) return -1;
		}
		if (pos >= bytes.length) return -1;
		subRemain--;
		return bytes[pos++];
	};

	const readCode = (width: number): number => {
		while (bitCount < width) {
			const b = nextByte();
			if (b < 0) return -1;
			bitBuf |= b << bitCount;
			bitCount += 8;
		}
		const code = bitBuf & ((1 << width) - 1);
		bitBuf >>>= width;
		bitCount -= width;
		return code;
	};

	let codeSize = minCodeSize + 1;
	let nextCode = eoiCode + 1;
	let prevCode = -1;
	let outPos = 0;

	while (outPos < pixelCount) {
		const code = readCode(codeSize);
		if (code < 0 || code === eoiCode) break;

		if (code === clearCode) {
			codeSize = minCodeSize + 1;
			nextCode = eoiCode + 1;
			prevCode = -1;
			continue;
		}

		if (prevCode === -1) {
			if (code < clearCode) {
				indices[outPos++] = code;
				prevCode = code;
			}
			continue;
		}

		let stackLen = 0;
		let cur = code;
		let k = 0;

		if (cur === nextCode) {
			cur = prevCode;
			k = firstChars[prevCode];
			stack[stackLen++] = k;
		} else if (cur > nextCode) {
			break;
		}

		while (cur >= clearCode && stackLen < 4096) {
			stack[stackLen++] = suffixes[cur];
			cur = prefixes[cur];
		}

		if (cur < 0 || cur >= clearCode) break;
		const first = firstChars[cur];
		stack[stackLen++] = first;

		for (let i = stackLen - 1; i >= 0 && outPos < pixelCount; i--) {
			indices[outPos++] = stack[i];
		}

		if (nextCode < 4096) {
			prefixes[nextCode] = prevCode;
			suffixes[nextCode] = first;
			firstChars[nextCode] = firstChars[prevCode];
			nextCode++;
			if (nextCode === 1 << codeSize && codeSize < 12) {
				codeSize++;
			}
		}

		prevCode = code;
	}

	pos += subRemain;
	while (pos < bytes.length) {
		const len = bytes[pos++];
		if (len === 0) break;
		pos += len;
	}

	return { indices, nextPos: pos };
}

/**
 * Men-decode seluruh frame animasi GIF87a/GIF89a menjadi RGBA frame berurutan.
 * Dipakai sebagai fallback saat browser belum mendukung WebCodecs ImageDecoder.
 */
export function decodeGifFrames(buffer: ArrayBuffer): DecodedGif {
	const bytes = new Uint8Array(buffer);
	if (bytes.length < 14) return { width: 0, height: 0, frames: [] };

	const header = String.fromCharCode(
		bytes[0],
		bytes[1],
		bytes[2],
		bytes[3],
		bytes[4],
		bytes[5]
	);
	if (header !== 'GIF87a' && header !== 'GIF89a') {
		return { width: 0, height: 0, frames: [] };
	}

	const width = bytes[6] | (bytes[7] << 8);
	const height = bytes[8] | (bytes[9] << 8);
	const lsdPacked = bytes[10];
	let pos = 13;

	let gct = new Uint8Array(0);
	if (lsdPacked & 0x80) {
		const gctLen = 1 << ((lsdPacked & 7) + 1);
		gct = bytes.subarray(pos, pos + gctLen * 3);
		pos += gctLen * 3;
	}

	const skipSubBlocks = () => {
		while (pos < bytes.length) {
			const len = bytes[pos++];
			if (len === 0) break;
			pos += len;
		}
	};

	const canvas = new Uint8ClampedArray(width * height * 4);
	const frames: DecodedGifFrame[] = [];
	const passStarts = [0, 4, 2, 1];
	const passSteps = [8, 8, 4, 2];

	let gceDisposal = 0;
	let gceHasTrans = false;
	let gceDelayCs = 10;
	let gceTransIndex = 0;

	while (pos < bytes.length) {
		const block = bytes[pos++];
		if (block === 0x3b) break;

		if (block === 0x21) {
			const label = bytes[pos++];
			if (label === 0xf9 && pos < bytes.length) {
				const blockSize = bytes[pos++];
				if (blockSize === 4 && pos + 4 <= bytes.length) {
					const packed = bytes[pos];
					gceDisposal = (packed >> 2) & 7;
					gceHasTrans = (packed & 1) === 1;
					const delay = bytes[pos + 1] | (bytes[pos + 2] << 8);
					gceDelayCs = delay >= 2 ? delay : 10;
					gceTransIndex = bytes[pos + 3];
					pos += 4;
				} else {
					pos += blockSize;
				}
			}
			skipSubBlocks();
			continue;
		}

		if (block === 0x2c && pos + 9 <= bytes.length) {
			const left = bytes[pos] | (bytes[pos + 1] << 8);
			const top = bytes[pos + 2] | (bytes[pos + 3] << 8);
			const imgW = bytes[pos + 4] | (bytes[pos + 5] << 8);
			const imgH = bytes[pos + 6] | (bytes[pos + 7] << 8);
			const packed = bytes[pos + 8];
			pos += 9;

			const hasLct = (packed & 0x80) !== 0;
			const interlaced = (packed & 0x40) !== 0;
			let colorTable = gct;
			if (hasLct) {
				const lctLen = 1 << ((packed & 7) + 1);
				colorTable = bytes.subarray(pos, pos + lctLen * 3);
				pos += lctLen * 3;
			}

			if (pos >= bytes.length) break;
			const minCodeSize = bytes[pos++];
			const { indices, nextPos } = decodeGifLzw(bytes, pos, minCodeSize, imgW * imgH);
			pos = nextPos;

			const prevCanvas = gceDisposal === 3 ? canvas.slice() : null;
			let srcRow = 0;

			const paintRow = (iy: number) => {
				const cy = top + iy;
				if (cy < 0 || cy >= height) {
					srcRow++;
					return;
				}
				for (let ix = 0; ix < imgW; ix++) {
					const cx = left + ix;
					if (cx < 0 || cx >= width) continue;
					const colorIdx = indices[srcRow * imgW + ix];
					if (gceHasTrans && colorIdx === gceTransIndex) continue;
					const ci = colorIdx * 3;
					if (ci + 2 >= colorTable.length) continue;
					const dp = (cy * width + cx) * 4;
					canvas[dp] = colorTable[ci];
					canvas[dp + 1] = colorTable[ci + 1];
					canvas[dp + 2] = colorTable[ci + 2];
					canvas[dp + 3] = 255;
				}
				srcRow++;
			};

			if (interlaced) {
				for (let p = 0; p < 4; p++) {
					for (let iy = passStarts[p]; iy < imgH; iy += passSteps[p]) {
						paintRow(iy);
					}
				}
			} else {
				for (let iy = 0; iy < imgH; iy++) {
					paintRow(iy);
				}
			}

			frames.push({
				data: new Uint8ClampedArray(canvas),
				delayCs: gceDelayCs
			});

			if (gceDisposal === 2) {
				for (let iy = 0; iy < imgH; iy++) {
					const cy = top + iy;
					if (cy < 0 || cy >= height) continue;
					for (let ix = 0; ix < imgW; ix++) {
						const cx = left + ix;
						if (cx < 0 || cx >= width) continue;
						const dp = (cy * width + cx) * 4;
						canvas[dp] = 0;
						canvas[dp + 1] = 0;
						canvas[dp + 2] = 0;
						canvas[dp + 3] = 0;
					}
				}
			} else if (gceDisposal === 3 && prevCanvas) {
				canvas.set(prevCanvas);
			}

			gceDisposal = 0;
			gceHasTrans = false;
			gceDelayCs = 10;
			gceTransIndex = 0;
			continue;
		}

		break;
	}

	return { width, height, frames };
}
