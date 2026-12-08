import { parseZipArchive, readZipEntry } from './zip';

const MAX_TOTAL_XML_SIZE = 80 * 1024 * 1024;
const PDFJS_VERSION = '4.4.168';
const PDFJS_BASE = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let pdfjsPromise: Promise<any> | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function loadPdfJs(): Promise<any> {
  if (!pdfjsPromise) {
    pdfjsPromise = import(/* @vite-ignore */ `${PDFJS_BASE}/pdf.min.mjs`)
      .then((mod) => {
        mod.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}/pdf.worker.min.mjs`;
        return mod;
      })
      .catch((error) => {
        pdfjsPromise = null;
        throw new Error(`PDF 엔진을 불러오지 못했습니다 (인터넷 연결 확인): ${error.message}`);
      });
  }
  return pdfjsPromise;
}

function parseXml(bytes: Uint8Array): Document {
  let xml: string;
  try {
    xml = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('문서 XML을 UTF-8로 읽지 못했습니다.');
  }
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('문서 XML 구조를 읽지 못했습니다.');
  }
  return doc;
}

function extractParagraphs(doc: Document, format: 'docx' | 'hwpx'): string[] {
  const namespace =
    format === 'docx'
      ? 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
      : '*';
  const paragraphs = doc.getElementsByTagNameNS(namespace, 'p');
  const lines: string[] = [];

  for (const paragraph of Array.from(paragraphs)) {
    let text = '';
    const walk = (node: Node) => {
      for (const child of Array.from(node.childNodes)) {
        if (child.nodeType !== Node.ELEMENT_NODE) continue;
        const el = child as Element;
        const name = el.localName;
        if (name === 'p') continue;
        if (name === 't') {
          text += el.textContent || '';
        } else if (name === 'tab') {
          text += '\t';
        } else if (
          (format === 'docx' && (name === 'br' || name === 'cr')) ||
          (format === 'hwpx' && name === 'lineBreak')
        ) {
          text += '\n';
        } else {
          walk(el);
        }
      }
    };
    walk(paragraph);
    lines.push(text);
  }

  return lines;
}

export async function readDocxFile(file: File): Promise<string> {
  const zip = parseZipArchive(await file.arrayBuffer());
  const entry = zip.entries.find((item) => item.name.toLowerCase() === 'word/document.xml');
  if (!entry) throw new Error('DOCX 본문을 찾지 못했습니다.');
  const bytes = await readZipEntry(zip, entry);
  return extractParagraphs(parseXml(bytes), 'docx').join('\n');
}

export async function readHwpxFile(file: File): Promise<string> {
  const zip = parseZipArchive(await file.arrayBuffer());
  const sections = zip.entries
    .filter((item) => /^Contents\/section\d+\.xml$/i.test(item.name))
    .sort((a, b) => {
      const aNumber = Number(a.name.match(/section(\d+)/i)?.[1] ?? 0);
      const bNumber = Number(b.name.match(/section(\d+)/i)?.[1] ?? 0);
      return aNumber - bNumber;
    });

  if (!sections.length) throw new Error('HWPX 본문을 찾지 못했습니다.');
  const total = sections.reduce((sum, item) => sum + item.uncompressedSize, 0);
  if (total > MAX_TOTAL_XML_SIZE) throw new Error('HWPX 본문 데이터가 너무 큽니다.');

  const lines: string[] = [];
  for (const section of sections) {
    const bytes = await readZipEntry(zip, section);
    for (const line of extractParagraphs(parseXml(bytes), 'hwpx')) {
      lines.push(line);
    }
  }
  return lines.join('\n');
}

export async function readHwpxBytes(buffer: ArrayBuffer): Promise<string> {
  const zip = parseZipArchive(buffer);
  const sections = zip.entries
    .filter((item) => /^Contents\/section\d+\.xml$/i.test(item.name))
    .sort((a, b) => {
      const aNumber = Number(a.name.match(/section(\d+)/i)?.[1] ?? 0);
      const bNumber = Number(b.name.match(/section(\d+)/i)?.[1] ?? 0);
      return aNumber - bNumber;
    });
  const lines: string[] = [];
  for (const section of sections) {
    const bytes = await readZipEntry(zip, section);
    for (const line of extractParagraphs(parseXml(bytes), 'hwpx')) {
      lines.push(line);
    }
  }
  return lines.join('\n');
}

export async function readTextFile(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('euc-kr', { fatal: true }).decode(bytes);
    } catch {
      throw new Error('텍스트 인코딩을 확인하지 못했습니다. UTF-8로 저장해 주세요.');
    }
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
