const MAX_FILE = 30 * 1024 * 1024;
const MAX_SECTION = 40 * 1024 * 1024;
const MAX_TOTAL = 80 * 1024 * 1024;
const FREE = 0xffffffff;
const END = 0xfffffffe;

function status(message: string) {
  self.postMessage({ type: 'status', message });
}

function u16(view: DataView, offset: number): number {
  if (offset < 0 || offset + 2 > view.byteLength) {
    throw new Error('HWP 데이터가 예상보다 짧습니다.');
  }
  return view.getUint16(offset, true);
}

function u32(view: DataView, offset: number): number {
  if (offset < 0 || offset + 4 > view.byteLength) {
    throw new Error('HWP 데이터가 예상보다 짧습니다.');
  }
  return view.getUint32(offset, true);
}

function join(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function parseCfb(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (bytes.length < 512 || bytes.length > MAX_FILE) {
    throw new Error('HWP 파일 크기가 올바르지 않습니다.');
  }

  const signature = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  for (let i = 0; i < signature.length; i++) {
    if (bytes[i] !== signature[i]) {
      throw new Error('HWP 5.x 저장 구조를 찾지 못했습니다.');
    }
  }

  const version = u16(view, 26);
  const byteOrder = u16(view, 28);
  const sectorShift = u16(view, 30);
  const miniShift = u16(view, 32);

  if (
    byteOrder !== 0xfffe ||
    !((version === 3 && sectorShift === 9) || (version === 4 && sectorShift === 12)) ||
    miniShift !== 6
  ) {
    throw new Error('지원하지 않는 HWP 저장 구조입니다.');
  }

  const sectorSize = 2 ** sectorShift;
  const miniSize = 2 ** miniShift;
  const sectorCount = Math.floor(bytes.length / sectorSize) - 1;

  const fatCount = u32(view, 44);
  const firstDirectory = u32(view, 48);
  const miniCutoff = u32(view, 56);
  const firstMiniFat = u32(view, 60);
  const miniFatCount = u32(view, 64);
  const firstDifat = u32(view, 68);
  const difatCount = u32(view, 72);

  if (sectorCount < 0 || fatCount > sectorCount || miniFatCount > sectorCount || difatCount > sectorCount) {
    throw new Error('HWP 할당 테이블이 올바르지 않습니다.');
  }

  function sectorOffset(id: number): number {
    if (!Number.isInteger(id) || id < 0 || id >= sectorCount) {
      throw new Error('HWP 섹터 위치가 올바르지 않습니다.');
    }
    const offset = (id + 1) * sectorSize;
    if (offset + sectorSize > bytes.length) {
      throw new Error('HWP 섹터가 파일 범위를 벗어났습니다.');
    }
    return offset;
  }

  function sectorBytes(id: number): Uint8Array {
    const offset = sectorOffset(id);
    return bytes.subarray(offset, offset + sectorSize);
  }

  const fatSectors: number[] = [];
  for (let i = 0; i < 109; i++) {
    const id = u32(view, 76 + i * 4);
    if (id !== FREE) fatSectors.push(id);
  }

  let difat = firstDifat;
  const seenDifat = new Set<number>();
  for (let i = 0; i < difatCount; i++) {
    if (difat === END || difat === FREE || seenDifat.has(difat)) {
      throw new Error('HWP DIFAT 연결이 올바르지 않습니다.');
    }
    seenDifat.add(difat);
    const offset = sectorOffset(difat);
    const count = sectorSize / 4 - 1;
    for (let j = 0; j < count; j++) {
      const id = u32(view, offset + j * 4);
      if (id !== FREE) fatSectors.push(id);
    }
    difat = u32(view, offset + sectorSize - 4);
  }

  if (fatSectors.length < fatCount) {
    throw new Error('HWP FAT 정보를 찾지 못했습니다.');
  }

  const fat: number[] = [];
  for (const id of fatSectors.slice(0, fatCount)) {
    const offset = sectorOffset(id);
    for (let i = 0; i < sectorSize; i += 4) {
      fat.push(u32(view, offset + i));
    }
  }

  function chain(start: number, table: number[], maxUnits: number): number[] {
    if (start === END) return [];
    if (start === FREE) throw new Error('HWP 스트림 위치가 올바르지 않습니다.');
    const result: number[] = [];
    const seen = new Set<number>();
    let current = start;
    while (current !== END) {
      if (
        current === FREE ||
        !Number.isInteger(current) ||
        current >= table.length ||
        seen.has(current) ||
        result.length >= maxUnits
      ) {
        throw new Error('HWP 스트림 연결이 올바르지 않습니다.');
      }
      seen.add(current);
      result.push(current);
      current = table[current];
    }
    return result;
  }

  function readRegular(start: number, size: number, maxSize: number): Uint8Array {
    if (size === 0) return new Uint8Array(0);
    if (!Number.isSafeInteger(size) || size > maxSize) {
      throw new Error('HWP 스트림이 너무 큽니다.');
    }
    const ids = chain(start, fat, sectorCount + 1);
    const required = Math.ceil(size / sectorSize);
    if (ids.length < required) throw new Error('HWP 스트림이 중간에 끝났습니다.');
    const output = new Uint8Array(size);
    let position = 0;
    for (let i = 0; i < required; i++) {
      const part = sectorBytes(ids[i]);
      const length = Math.min(part.length, size - position);
      output.set(part.subarray(0, length), position);
      position += length;
    }
    return output;
  }

  const directoryIds = chain(firstDirectory, fat, sectorCount + 1);
  if (!directoryIds.length || directoryIds.length * sectorSize > MAX_FILE) {
    throw new Error('HWP 디렉터리를 읽지 못했습니다.');
  }

  const directoryBytes = join(directoryIds.map(sectorBytes));
  const directoryView = new DataView(
    directoryBytes.buffer,
    directoryBytes.byteOffset,
    directoryBytes.byteLength
  );
  const decoder = new TextDecoder('utf-16le');
  interface DirEntry {
    name: string;
    type: number;
    left: number;
    right: number;
    child: number;
    start: number;
    size: number;
  }
  const entries: DirEntry[] = [];

  for (let offset = 0; offset + 128 <= directoryBytes.length; offset += 128) {
    const nameLength = u16(directoryView, offset + 64);
    const type = directoryBytes[offset + 66];
    let name = '';
    if (type !== 0) {
      if (nameLength < 2 || nameLength > 64 || nameLength % 2 !== 0) {
        throw new Error('HWP 디렉터리 이름이 올바르지 않습니다.');
      }
      name = decoder.decode(directoryBytes.subarray(offset, offset + nameLength - 2));
    }
    const low = u32(directoryView, offset + 120);
    const high = u32(directoryView, offset + 124);
    const size = version === 3 ? low : high * 0x100000000 + low;
    if (!Number.isSafeInteger(size)) throw new Error('HWP 스트림 크기가 너무 큽니다.');
    entries.push({
      name,
      type,
      left: u32(directoryView, offset + 68),
      right: u32(directoryView, offset + 72),
      child: u32(directoryView, offset + 76),
      start: u32(directoryView, offset + 116),
      size,
    });
  }

  const root = entries[0];
  if (!root || root.type !== 5) throw new Error('HWP 루트 저장소를 찾지 못했습니다.');

  const miniFat: number[] = [];
  if (miniFatCount > 0) {
    const ids = chain(firstMiniFat, fat, sectorCount + 1);
    if (ids.length < miniFatCount) throw new Error('HWP MiniFAT 데이터가 부족합니다.');
    for (const id of ids.slice(0, miniFatCount)) {
      const offset = sectorOffset(id);
      for (let i = 0; i < sectorSize; i += 4) miniFat.push(u32(view, offset + i));
    }
  }

  const rootStream = root.size > 0 ? readRegular(root.start, root.size, MAX_FILE) : new Uint8Array(0);

  function readMini(start: number, size: number): Uint8Array {
    if (size === 0) return new Uint8Array(0);
    if (size > MAX_FILE) throw new Error('HWP 미니 스트림이 너무 큽니다.');
    const maxUnits = Math.ceil(rootStream.length / miniSize);
    const ids = chain(start, miniFat, maxUnits + 1);
    const required = Math.ceil(size / miniSize);
    if (ids.length < required) throw new Error('HWP 미니 스트림이 중간에 끝났습니다.');
    const output = new Uint8Array(size);
    let position = 0;
    for (let i = 0; i < required; i++) {
      const offset = ids[i] * miniSize;
      if (offset + miniSize > rootStream.length) throw new Error('HWP 미니 스트림 위치가 올바르지 않습니다.');
      const length = Math.min(miniSize, size - position);
      output.set(rootStream.subarray(offset, offset + length), position);
      position += length;
    }
    return output;
  }

  const streams = new Map<string, DirEntry>();
  const visited = new Set<number>();
  const stack: { id: number; parent: string }[] = [];
  if (root.child !== FREE) stack.push({ id: root.child, parent: '' });

  while (stack.length) {
    const item = stack.pop()!;
    if (item.id === FREE) continue;
    if (item.id >= entries.length || visited.has(item.id)) {
      throw new Error('HWP 디렉터리 연결이 올바르지 않습니다.');
    }
    visited.add(item.id);
    const entry = entries[item.id];
    if (!entry || entry.type === 0) throw new Error('HWP 디렉터리 항목이 올바르지 않습니다.');
    if (entry.left !== FREE) stack.push({ id: entry.left, parent: item.parent });
    if (entry.right !== FREE) stack.push({ id: entry.right, parent: item.parent });
    const path = item.parent ? `${item.parent}/${entry.name}` : entry.name;
    if (entry.type === 2) streams.set(path.toLowerCase(), entry);
    else if (entry.type === 1 && entry.child !== FREE) stack.push({ id: entry.child, parent: path });
  }

  function readStream(entry: DirEntry): Uint8Array {
    if (!entry || entry.type !== 2) throw new Error('HWP 스트림을 찾지 못했습니다.');
    return entry.size < miniCutoff
      ? readMini(entry.start, entry.size)
      : readRegular(entry.start, entry.size, MAX_FILE);
  }

  return { streams, readStream };
}

function inflateRaw(input: Uint8Array, limit: number): Uint8Array {
  let position = 0;
  let bitBuffer = 0;
  let bitCount = 0;
  let output = new Uint8Array(Math.min(32768, limit));
  let outputLength = 0;

  function bits(count: number): number {
    if (count === 0) return 0;
    while (bitCount < count) {
      if (position >= input.length) throw new Error('압축 데이터가 중간에 끝났습니다.');
      bitBuffer |= input[position++] << bitCount;
      bitCount += 8;
    }
    const value = bitBuffer & ((1 << count) - 1);
    bitBuffer >>>= count;
    bitCount -= count;
    return value;
  }

  function append(value: number) {
    if (outputLength >= limit) throw new Error('압축 해제된 HWP 본문이 너무 큽니다.');
    if (outputLength >= output.length) {
      const size = Math.min(limit, Math.max(output.length * 2, outputLength + 1));
      const expanded = new Uint8Array(size);
      expanded.set(output);
      output = expanded;
    }
    output[outputLength++] = value;
  }

  function makeHuffman(lengths: Uint8Array | number[]) {
    let maxLength = 0;
    for (const length of lengths) {
      if (length > 15) throw new Error('압축 코드 길이가 올바르지 않습니다.');
      maxLength = Math.max(maxLength, length);
    }
    if (maxLength === 0) return { maxLength: 0, table: new Map<number, number>() };
    const counts = new Uint16Array(maxLength + 1);
    for (const length of lengths) if (length > 0) counts[length]++;
    let available = 1;
    for (let length = 1; length <= maxLength; length++) {
      available = available * 2 - counts[length];
      if (available < 0) throw new Error('압축 코드 트리가 올바르지 않습니다.');
    }
    const next = new Uint32Array(maxLength + 1);
    let code = 0;
    for (let length = 1; length <= maxLength; length++) {
      code = (code + (counts[length - 1] || 0)) << 1;
      next[length] = code;
    }
    const table = new Map<number, number>();
    for (let symbol = 0; symbol < lengths.length; symbol++) {
      const length = lengths[symbol];
      if (!length) continue;
      let value = next[length]++;
      let reversed = 0;
      for (let i = 0; i < length; i++) {
        reversed = (reversed << 1) | (value & 1);
        value >>>= 1;
      }
      table.set((length << 16) | reversed, symbol);
    }
    return { maxLength, table };
  }

  function symbol(tree: { maxLength: number; table: Map<number, number> }): number {
    let value = 0;
    for (let length = 1; length <= tree.maxLength; length++) {
      value |= bits(1) << (length - 1);
      const key = (length << 16) | value;
      if (tree.table.has(key)) return tree.table.get(key)!;
    }
    throw new Error('압축 코드를 해석하지 못했습니다.');
  }

  const lengthBase = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
  const lengthExtra = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
  const distanceBase = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
  const distanceExtra = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
  const order = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
  let finalBlock = false;

  while (!finalBlock) {
    finalBlock = bits(1) === 1;
    const type = bits(2);
    if (type === 0) {
      const discard = bitCount % 8;
      if (discard) bits(discard);
      const length = bits(16);
      const inverse = bits(16);
      if (((length ^ inverse) & 0xffff) !== 0xffff) throw new Error('압축 블록 길이가 올바르지 않습니다.');
      for (let i = 0; i < length; i++) append(bits(8));
      continue;
    }
    if (type !== 1 && type !== 2) throw new Error('지원하지 않는 압축 블록입니다.');
    let literalTree, distanceTree;
    if (type === 1) {
      const literalLengths = new Uint8Array(288);
      const distanceLengths = new Uint8Array(32);
      for (let i = 0; i <= 143; i++) literalLengths[i] = 8;
      for (let i = 144; i <= 255; i++) literalLengths[i] = 9;
      for (let i = 256; i <= 279; i++) literalLengths[i] = 7;
      for (let i = 280; i <= 287; i++) literalLengths[i] = 8;
      distanceLengths.fill(5);
      literalTree = makeHuffman(literalLengths);
      distanceTree = makeHuffman(distanceLengths);
    } else {
      const literalCount = bits(5) + 257;
      const distanceCount = bits(5) + 1;
      const codeCount = bits(4) + 4;
      if (literalCount > 286 || distanceCount > 32) throw new Error('압축 코드 개수가 올바르지 않습니다.');
      const codeLengths = new Uint8Array(19);
      for (let i = 0; i < codeCount; i++) codeLengths[order[i]] = bits(3);
      const codeTree = makeHuffman(codeLengths);
      const lengths: number[] = [];
      const total = literalCount + distanceCount;
      while (lengths.length < total) {
        const current = symbol(codeTree);
        if (current <= 15) {
          lengths.push(current);
          continue;
        }
        let repeat = 0;
        let value = 0;
        if (current === 16) {
          if (!lengths.length) throw new Error('압축 반복 코드가 올바르지 않습니다.');
          repeat = bits(2) + 3;
          value = lengths[lengths.length - 1];
        } else if (current === 17) {
          repeat = bits(3) + 3;
        } else if (current === 18) {
          repeat = bits(7) + 11;
        } else {
          throw new Error('압축 코드가 올바르지 않습니다.');
        }
        if (lengths.length + repeat > total) throw new Error('압축 반복 길이가 올바르지 않습니다.');
        for (let i = 0; i < repeat; i++) lengths.push(value);
      }
      const literalLengths = lengths.slice(0, literalCount);
      const distanceLengths = lengths.slice(literalCount);
      if (!literalLengths[256]) throw new Error('압축 종료 코드를 찾지 못했습니다.');
      literalTree = makeHuffman(literalLengths);
      distanceTree = makeHuffman(distanceLengths);
    }
    while (true) {
      const current = symbol(literalTree);
      if (current < 256) {
        append(current);
        continue;
      }
      if (current === 256) break;
      const index = current - 257;
      if (index < 0 || index >= lengthBase.length) throw new Error('압축 길이 코드가 올바르지 않습니다.');
      const length = lengthBase[index] + bits(lengthExtra[index]);
      const distanceSymbol = symbol(distanceTree);
      if (distanceSymbol >= distanceBase.length) throw new Error('압축 거리 코드가 올바르지 않습니다.');
      const distance = distanceBase[distanceSymbol] + bits(distanceExtra[distanceSymbol]);
      if (distance <= 0 || distance > outputLength) throw new Error('압축 참조 위치가 올바르지 않습니다.');
      for (let i = 0; i < length; i++) append(output[outputLength - distance]);
    }
  }
  return output.slice(0, outputLength);
}

function decodeParagraph(bytes: Uint8Array): string {
  if (bytes.length % 2 !== 0) throw new Error('HWP 문단 텍스트 길이가 올바르지 않습니다.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const units: number[] = [];
  for (let offset = 0; offset < bytes.length; offset += 2) units.push(view.getUint16(offset, true));
  const extended = new Set([0x0001,0x0002,0x0003,0x0004,0x0005,0x0006,0x0007,0x0008,0x0009,0x000b,0x000c,0x000e,0x000f,0x0010,0x0011,0x0012,0x0015,0x0016,0x0017]);
  const result: string[] = [];
  for (let i = 0; i < units.length; i++) {
    const code = units[i];
    if (extended.has(code)) {
      if (i + 8 > units.length) throw new Error('HWP 제어 문자 데이터가 잘렸습니다.');
      if (code === 0x0009) result.push('\t');
      i += 7;
    } else if (code === 0x000a) result.push('\n');
    else if (code === 0x000d) {
      // paragraph end
    } else if (code === 0x0018) result.push('-');
    else if (code === 0x001e || code === 0x001f) result.push(' ');
    else if (code >= 0x0020) result.push(String.fromCharCode(code));
  }
  return result.join('');
}

function extractSection(bytes: Uint8Array): string[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const paragraphs: string[] = [];
  let offset = 0;
  while (offset < bytes.length) {
    if (offset + 4 > bytes.length) throw new Error('HWP 본문 레코드가 잘렸습니다.');
    const header = u32(view, offset);
    offset += 4;
    const tag = header & 0x3ff;
    let size = header >>> 20;
    if (size === 0xfff) {
      size = u32(view, offset);
      offset += 4;
    }
    if (size > bytes.length - offset) throw new Error('HWP 본문 레코드 크기가 올바르지 않습니다.');
    if (tag === 67) paragraphs.push(decodeParagraph(bytes.subarray(offset, offset + size)));
    offset += size;
  }
  return paragraphs;
}

async function convert(file: File): Promise<string> {
  if (file.size > MAX_FILE) throw new Error('30MB 이하의 HWP 파일을 선택해 주세요.');
  status('HWP 파일을 읽는 중...');
  const buffer = await file.arrayBuffer();
  status('HWP 문서 구조를 분석하는 중...');
  const cfb = parseCfb(buffer);
  const headerEntry = cfb.streams.get('fileheader');
  if (!headerEntry) throw new Error('HWP 파일 헤더를 찾지 못했습니다.');
  const header = cfb.readStream(headerEntry);
  if (header.length < 40) throw new Error('HWP 파일 헤더가 손상되었습니다.');
  const signature = new TextDecoder('ascii').decode(header.subarray(0, 17));
  if (signature !== 'HWP Document File') throw new Error('지원하는 HWP 5.x 문서가 아닙니다.');
  const headerView = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const flags = u32(headerView, 36);
  const compressed = Boolean(flags & 0x01);
  const encrypted = Boolean(flags & 0x02);
  const distributable = Boolean(flags & 0x04);
  const drm = Boolean(flags & 0x10);
  if (encrypted || distributable || drm) throw new Error('암호화·배포용·DRM HWP는 지원하지 않습니다.');

  const sections: { number: number; entry: typeof headerEntry }[] = [];
  for (const [path, entry] of cfb.streams.entries()) {
    const match = path.match(/^bodytext\/section(\d+)$/i);
    if (match) sections.push({ number: Number(match[1]), entry });
  }
  sections.sort((a, b) => a.number - b.number);
  if (!sections.length) throw new Error('HWP 본문 구역을 찾지 못했습니다.');

  const paragraphs: string[] = [];
  let total = 0;
  for (let i = 0; i < sections.length; i++) {
    status(`HWP 본문 변환 중... ${i + 1}/${sections.length} 구역`);
    let data = cfb.readStream(sections[i].entry);
    if (compressed) data = inflateRaw(data, MAX_SECTION);
    else if (data.length > MAX_SECTION) throw new Error('HWP 본문 구역이 너무 큽니다.');
    total += data.length;
    if (total > MAX_TOTAL) throw new Error('HWP 전체 본문이 너무 큽니다.');
    for (const p of extractSection(data)) paragraphs.push(p);
  }
  status('텍스트를 정리하는 중...');
  return paragraphs.map((p) => p.replace(/\r\n?/g, '\n')).join('\n');
}

self.onmessage = async (event: MessageEvent<{ file: File }>) => {
  try {
    const text = await convert(event.data.file);
    self.postMessage({ type: 'done', text });
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : 'HWP 변환 실패',
    });
  }
};
