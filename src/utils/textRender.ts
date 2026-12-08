export function escHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SAFE_CSS_COLOR = /^(?:#[0-9a-f]{3,8}|[a-z]{3,20})$/i;

export function safeHtml(s: string): string {
  return escHtml(s)
    .replace(
      /&lt;R\s+(\d+:\d+:\d+)&gt;([\s\S]*?)&lt;\/R&gt;/gi,
      (_m, refCoord, label) =>
        `<a class="xref text-[var(--blue)] border-b border-dotted border-[var(--gold)] cursor-pointer hover:bg-[var(--gold-soft)] font-semibold" data-ref="${refCoord}">${label}</a>`
    )
    .replace(
      /&lt;W\s*([HG]\d{1,5})&gt;/gi,
      (_m, c) =>
        `<a class="strong text-[var(--blue)] border-b border-dotted border-[#dccdbd] cursor-pointer hover:bg-[var(--blue-soft)]" data-code="${String(c).toUpperCase()}">${String(c).toUpperCase()}</a>`
    )
    .replace(
      /&lt;(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s(?:[^&>]|&quot;|&#39;|&amp;)*)?)\s*\/?&gt;/g,
      (_m, sl, name, attrs) => {
        const tag = name.toLowerCase();
        if (tag === 'br') return '<br>';
        if (tag === 'font') {
          if (sl) return '</span>';
          const c = attrs.match(/color\s*=\s*(?:&quot;|&#39;)?([^&"'>\s;]+)/i);
          const colorVal = c?.[1]?.trim() || '';
          return SAFE_CSS_COLOR.test(colorVal) ? `<span style="color:${colorVal}">` : '<span>';
        }
        if (['b', 'i', 'u', 'sup', 'sub', 'em', 'strong', 'span', 'p'].includes(tag)) {
          return `<${sl}${tag}>`;
        }
        return '';
      }
    );
}

export function lexiconToHtml(body: string): string {
  // 1. Safely render <font color='...'>, <br>, <b>, <i>, <R ...>, <W H1234> tags
  const safe = safeHtml(body).replace(/\r?\n/g, '<br>');
  // 2. Link bare Strong's codes (H1234 / G5678) ONLY in text nodes outside existing <a> tags
  let inAnchor = false;
  return safe
    .split(/(<[^>]*>)/)
    .map((part) => {
      if (part.startsWith('<')) {
        if (/^<a\b/i.test(part)) inAnchor = true;
        else if (/^<\/a>/i.test(part)) inAnchor = false;
        return part;
      }
      if (inAnchor) return part;
      return part.replace(
        /\b([HG]\d{1,5})\b/g,
        '<a class="strong text-[var(--blue)] border-b border-dotted border-[#dccdbd] cursor-pointer hover:bg-[var(--blue-soft)]" data-code="$1">$1</a>'
      );
    })
    .join('');
}

export function txtToHtml(t: string): string {
  return safeHtml(t).replace(/\n/g, '<br>');
}

export function codeToHtml(t: string): string {
  return escHtml(t).replace(
    /&lt;W\s*([HG]\d+)&gt;/g,
    (_m, c) =>
      `<a class="strong text-[var(--blue)] border-b border-dotted border-[#dccdbd] cursor-pointer hover:bg-[var(--blue-soft)]" data-code="${c}">${c}</a>`
  );
}

export function parsingToHtml(t: string, isNt = false): string {
  const fontCls = isNt ? 'font-grk' : 'font-heb';
  const fontSize = isNt ? '1.03em' : '1.05em';
  // Order matters! Convert source markers ([ ] @ # *) BEFORE injecting Tailwind HTML tags containing [...]
  return escHtml(t)
    .replace(/\[/g, `<span class="${fontCls}" style="font-size:${fontSize}">`)
    .replace(/\]/g, '</span>')
    .replace(/@/g, '<br>&nbsp;→ ')
    .replace(/# /g, ': <span style="color:#a90ba4">')
    .replace(/\*/g, '</span><br>')
    .replace(
      /&lt;W\s*([HG]\d+)&gt;/gi,
      (_m, c) =>
        `<a class="strong text-[var(--blue)] border-b border-dotted border-[#dccdbd] cursor-pointer hover:bg-[var(--blue-soft)]" data-code="${String(c).toUpperCase()}">${String(c).toUpperCase()}</a>`
    );
}

export function sanitizeRichHtml(raw: string): string {
  if (!raw) return '';
  if (typeof DOMParser === 'undefined') return escHtml(raw);
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const blockedTags = new Set([
    'script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button', 'link', 'meta', 'base',
  ]);
  const walk = (parent: Element) => {
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const el = node as Element;
      const tag = el.tagName.toLowerCase();
      if (blockedTags.has(tag)) {
        el.remove();
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim();
        if (name.startsWith('on') || name === 'srcdoc') {
          el.removeAttribute(attr.name);
        } else if (
          (name === 'href' || name === 'src' || name === 'xlink:href') &&
          !/^(?:https?:\/\/|#|\/)/i.test(val)
        ) {
          el.removeAttribute(attr.name);
        } else if (name === 'style' && /(?:expression|javascript:|url\s*\()/i.test(val)) {
          el.removeAttribute(attr.name);
        }
      }
      walk(el);
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

export function sanitizeSvg(raw: string): string {
  if (!raw) return '';
  if (typeof DOMParser === 'undefined') return '';
  const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length > 0) return '';
  const svg = doc.documentElement;
  if (!svg || svg.tagName.toLowerCase() !== 'svg') return '';
  const blocked = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'animate', 'set']);
  const walk = (parent: Element) => {
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      const el = node as Element;
      if (blocked.has(el.tagName.toLowerCase())) {
        el.remove();
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim();
        if (name.startsWith('on')) {
          el.removeAttribute(attr.name);
        } else if (
          (name === 'href' || name === 'xlink:href') &&
          !/^#[a-zA-Z0-9_-]+$/.test(val)
        ) {
          el.removeAttribute(attr.name);
        }
      }
      walk(el);
    }
  };
  walk(svg);
  return new XMLSerializer().serializeToString(svg);
}

export function hiliteHtml(html: string, words: string[]): string {
  if (!words || !words.length) return html;
  const parts = html.split(/(<[^>]*>)/);
  return parts
    .map((p) => {
      if (p.startsWith('<')) return p;
      let out = p;
      for (const w of words) {
        if (!w) continue;
        const re = new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
        out = out.replace(
          re,
          '<mark class="bg-[#fff09a] text-inherit px-[1px] rounded-[2px]">$1</mark>'
        );
      }
      return out;
    })
    .join('');
}

export function markdownToSafeHtml(src: string): string {
  const inline = (s: string) => {
    const escaped = escHtml(s);
    return escaped
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/\*([^*]+)\*/g, '<i>$1</i>')
      .replace(/~~([^~]+)~~/g, '<s>$1</s>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, href) => {
        const cleanHref = String(href).replace(/&quot;|&#39;/g, '');
        const safeHref = /^https?:\/\/[^\s"'<>]+$/i.test(cleanHref) ? escHtml(cleanHref) : '#';
        return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a>`;
      });
  };

  const out: string[] = [];
  let buf: string[] = [];
  let list: { t: 'ul' | 'ol'; items: string[] } | null = null;
  let inCode = false;
  let codeBuf: string[] = [];

  const flushP = () => {
    if (buf.length) {
      out.push(`<p>${buf.map(inline).join('<br>')}</p>`);
      buf = [];
    }
  };

  const flushL = () => {
    if (list) {
      out.push(
        `<${list.t}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.t}>`
      );
      list = null;
    }
  };

  for (const ln of String(src).split(/\r?\n/)) {
    if (/^```/.test(ln)) {
      if (inCode) {
        out.push(`<pre><code>${codeBuf.join('\n')}</code></pre>`);
        codeBuf = [];
        inCode = false;
      } else {
        flushP();
        flushL();
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(escHtml(ln));
      continue;
    }
    const h = ln.match(/^(#{1,4})\s+(.*)/);
    if (h) {
      flushP();
      flushL();
      out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(ln)) {
      flushP();
      flushL();
      out.push('<hr>');
      continue;
    }
    const q = ln.match(/^>\s?(.*)/);
    if (q) {
      flushP();
      flushL();
      out.push(`<blockquote>${inline(q[1])}</blockquote>`);
      continue;
    }
    const ul = ln.match(/^\s*[-*]\s+(.*)/);
    const ol = ln.match(/^\s*\d+\.\s+(.*)/);
    if (ul || ol) {
      flushP();
      const t = ul ? 'ul' : 'ol';
      if (!list || list.t !== t) {
        flushL();
        list = { t, items: [] };
      }
      list.items.push((ul || ol)![1]);
      continue;
    }
    if (!ln.trim()) {
      flushP();
      flushL();
      continue;
    }
    buf.push(ln);
  }

  flushP();
  flushL();
  if (inCode) out.push(`<pre><code>${codeBuf.join('\n')}</code></pre>`);
  return out.join('\n') || '<p>&nbsp;</p>';
}
