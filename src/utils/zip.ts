const MAX_ZIP_ENTRY_SIZE = 40 * 1024 * 1024;
const TE = new TextEncoder();

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    t[n] = c;
  }
  return t;
})();

function crc32(u8: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) {
    c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function read16(view: DataView, offset: number): number {
  if (offset < 0 || offset + 2 > view.byteLength) {
    throw new Error('ZIP 파일 구조가 손상되었습니다.');
  }
  return view.getUint16(offset, true);
}

function read32(view: DataView, offset: number): number {
  if (offset < 0 || offset + 4 > view.byteLength) {
    throw new Error('ZIP 파일 구조가 손상되었습니다.');
  }
  return view.getUint32(offset, true);
}

export function concatBytes(parts: Uint8Array[]): Uint8Array {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

export interface ZipEntryMeta {
  name: string;
  flags: number;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
}

export interface ParsedZip {
  bytes: Uint8Array;
  view: DataView;
  entries: ZipEntryMeta[];
}

export function parseZipArchive(buffer: ArrayBuffer): ParsedZip {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const minimum = Math.max(0, bytes.length - 22 - 65535);
  let endOffset = -1;

  for (let offset = bytes.length - 22; offset >= minimum; offset--) {
    if (read32(view, offset) === 0x06054b50) {
      const commentLength = read16(view, offset + 20);
      if (offset + 22 + commentLength === bytes.length) {
        endOffset = offset;
        break;
      }
    }
  }

  if (endOffset < 0) {
    throw new Error('ZIP 기반 문서 구조를 찾지 못했습니다.');
  }

  const disk = read16(view, endOffset + 4);
  const directoryDisk = read16(view, endOffset + 6);
  const diskEntries = read16(view, endOffset + 8);
  const count = read16(view, endOffset + 10);
  const directorySize = read32(view, endOffset + 12);
  const directoryOffset = read32(view, endOffset + 16);

  if (disk !== 0 || directoryDisk !== 0 || diskEntries !== count) {
    throw new Error('분할 ZIP 문서는 지원하지 않습니다.');
  }
  if (count === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff) {
    throw new Error('ZIP64 문서는 지원하지 않습니다.');
  }
  if (count > 20000 || directoryOffset + directorySize > endOffset) {
    throw new Error('ZIP 디렉터리 구조가 올바르지 않습니다.');
  }

  const decoder = new TextDecoder('utf-8');
  const entries: ZipEntryMeta[] = [];
  let offset = directoryOffset;

  for (let i = 0; i < count; i++) {
    if (read32(view, offset) !== 0x02014b50) {
      throw new Error('ZIP 항목을 읽지 못했습니다.');
    }
    const flags = read16(view, offset + 8);
    const method = read16(view, offset + 10);
    const compressedSize = read32(view, offset + 20);
    const uncompressedSize = read32(view, offset + 24);
    const nameLength = read16(view, offset + 28);
    const extraLength = read16(view, offset + 30);
    const commentLength = read16(view, offset + 32);
    const localOffset = read32(view, offset + 42);

    const nameStart = offset + 46;
    const nameEnd = nameStart + nameLength;
    const nextOffset = nameEnd + extraLength + commentLength;
    if (nameEnd > bytes.length || nextOffset > directoryOffset + directorySize) {
      throw new Error('ZIP 항목 길이가 올바르지 않습니다.');
    }

    entries.push({
      name: decoder.decode(bytes.subarray(nameStart, nameEnd)),
      flags,
      method,
      compressedSize,
      uncompressedSize,
      localOffset,
    });
    offset = nextOffset;
  }

  return { bytes, view, entries };
}

export async function readZipEntry(
  zip: ParsedZip,
  entry: ZipEntryMeta,
  maxSize = MAX_ZIP_ENTRY_SIZE
): Promise<Uint8Array> {
  if (entry.flags & 1) throw new Error('암호화된 ZIP 문서는 지원하지 않습니다.');
  if (entry.uncompressedSize > maxSize) {
    throw new Error('문서 본문 데이터가 너무 큽니다.');
  }

  const offset = entry.localOffset;
  if (read32(zip.view, offset) !== 0x04034b50) {
    throw new Error('ZIP 본문 위치가 올바르지 않습니다.');
  }

  const nameLength = read16(zip.view, offset + 26);
  const extraLength = read16(zip.view, offset + 28);
  const start = offset + 30 + nameLength + extraLength;
  const end = start + entry.compressedSize;
  if (end > zip.bytes.length) throw new Error('ZIP 본문이 손상되었습니다.');

  const compressed = zip.bytes.subarray(start, end);
  if (entry.method === 0) {
    if (compressed.length !== entry.uncompressedSize) {
      throw new Error('ZIP 항목 크기가 올바르지 않습니다.');
    }
    return compressed;
  }

  if (entry.method !== 8) {
    throw new Error('지원하지 않는 ZIP 압축 방식입니다.');
  }

  if (typeof DecompressionStream === 'undefined') {
    throw new Error('압축 해제 기능이 필요합니다. 최신 브라우저를 사용해 주세요.');
  }

  const copyBuf = new Uint8Array(compressed.byteLength);
  copyBuf.set(compressed);
  const stream = new Blob([copyBuf]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxSize) {
        await reader.cancel();
        throw new Error('압축 해제된 본문이 너무 큽니다.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (total !== entry.uncompressedSize) {
    throw new Error('압축 해제된 데이터 크기가 올바르지 않습니다.');
  }

  return concatBytes(chunks);
}

export async function readAllZipFiles(buffer: ArrayBuffer): Promise<Record<string, Uint8Array>> {
  const zip = parseZipArchive(buffer);
  const out: Record<string, Uint8Array> = {};
  for (const entry of zip.entries) {
    if (entry.name.endsWith('/') || entry.name.endsWith('\\')) continue;
    out[entry.name] = await readZipEntry(zip, entry);
  }
  return out;
}

export function writeZipArchive(files: [string, Uint8Array][]): Uint8Array {
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let off = 0;

  for (const [name, data] of files) {
    const nb = TE.encode(name);
    const crc = crc32(data);
    const sz = data.length;

    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, 0, true);
    lh.setUint16(10, 0, true);
    lh.setUint16(12, 0, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, sz, true);
    lh.setUint32(22, sz, true);
    lh.setUint16(26, nb.length, true);
    lh.setUint16(28, 0, true);
    chunks.push(new Uint8Array(lh.buffer), nb, data);

    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true);
    ch.setUint16(12, 0, true);
    ch.setUint16(14, 0, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, sz, true);
    ch.setUint32(24, sz, true);
    ch.setUint16(28, nb.length, true);
    ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), nb);

    off += 30 + nb.length + sz;
  }

  let csize = 0;
  for (const c of central) csize += c.length;

  const eo = new DataView(new ArrayBuffer(22));
  eo.setUint32(0, 0x06054b50, true);
  eo.setUint16(8, files.length, true);
  eo.setUint16(10, files.length, true);
  eo.setUint32(12, csize, true);
  eo.setUint32(16, off, true);

  return concatBytes([...chunks, ...central, new Uint8Array(eo.buffer)]);
}

function xmlEscape(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

const HWPX_HEADER_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><hh:head xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core" xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head" version="1.2" secCnt="1"><hh:beginNum page="1" footnote="1" endnote="1" pic="1" tbl="1" equation="1"/><hh:refList><hh:fontfaces itemCnt="1"><hh:fontface lang="HANGUL" fontCnt="1"><hh:font id="0" face="함초롬바탕" type="TTF" isEmbedded="0"/></hh:fontface></hh:fontfaces><hh:borderFills itemCnt="1"><hh:borderFill id="1" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"/></hh:borderFills><hh:charProperties itemCnt="2"><hh:charPr id="0" height="1000" textColor="#000000" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1"><hh:fontRef hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/></hh:charPr><hh:charPr id="1" height="1400" textColor="#000000" shadeColor="none" useFontSpace="0" useKerning="0" symMark="NONE" borderFillIDRef="1"><hh:fontRef hangul="0" latin="0" hanja="0" japanese="0" other="0" symbol="0" user="0"/><hh:bold/></hh:charPr></hh:charProperties><hh:paraProperties itemCnt="1"><hh:paraPr id="0" tabPrIDRef="0" condense="0" fontLineHeight="0" snapToGrid="1" suppressLineNumbers="0" checked="0"><hh:align horizontal="JUSTIFY" vertical="BASELINE"/></hh:paraPr></hh:paraProperties><hh:styles itemCnt="1"><hh:style id="0" type="PARA" name="바탕글" engName="Normal" paraPrIDRef="0" charPrIDRef="0" nextStyleIDRef="0" langID="1042" lockForm="0"/></hh:styles></hh:refList></hh:head>`;

export function buildHwpxArchive(text: string, title: string): Uint8Array {
  const lines = String(text).split(/\r?\n/);
  const body = lines
    .map((line, i) => {
      const heading = line.match(/^(#{1,3})\s+(.*)/);
      const cid = heading ? 1 : 0;
      const content = heading ? heading[2] : line;
      return `<hp:p id="${i + 2}" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="${cid}"><hp:t xml:space="preserve">${xmlEscape(content)}</hp:t></hp:run></hp:p>`;
    })
    .join('');

  const sectionXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><hs:sec xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section">${body}</hs:sec>`;
  const hpf = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><opf:package xmlns:opf="http://www.idpf.org/2007/opf/" version="" unique-identifier="" id=""><opf:metadata><opf:title>${xmlEscape(title || '문서')}</opf:title><opf:language>ko</opf:language></opf:metadata><opf:manifest><opf:item id="header" href="Contents/header.xml" media-type="application/xml"/><opf:item id="section0" href="Contents/section0.xml" media-type="application/xml"/></opf:manifest><opf:spine><opf:itemref idref="header" linear="yes"/><opf:itemref idref="section0" linear="yes"/></opf:spine></opf:package>`;

  return writeZipArchive([
    ['mimetype', TE.encode('application/hwp+zip')],
    [
      'META-INF/container.xml',
      TE.encode(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><ocf:container xmlns:ocf="urn:oasis:names:tc:opendocument:xmlns:container"><ocf:rootfiles><ocf:rootfile full-path="Contents/content.hpf" media-type="application/hwpml-package+xml"/></ocf:rootfiles></ocf:container>'
      ),
    ],
    ['Contents/header.xml', TE.encode(HWPX_HEADER_XML)],
    ['Contents/content.hpf', TE.encode(hpf)],
    ['Contents/section0.xml', TE.encode(sectionXml)],
  ]);
}
