// قارئ APK محلي (بيشتغل على جهاز الزائر): بيقري الهيكل + الـManifest + عيّنات الـDEX
// من غير تحميل الملف كامل للسيرفر. الملف نفسه ما بيشتغلش وما بيتخزنش أبدًا.
// صغير ومبني بـWeb APIs قياسية (Blob/DecompressionStream/crypto) — من غير أي مكتبات.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DoozApkExtract = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  // فك ضغط deflate مع تحمّل الانقطاع: عيّنة الـDEX بتتقرأ من أول الملف بس
  // (الـstream بيطلع اللي قدر عليه قبل أي خطأ في نهاية الجزء المقروء).
  async function inflateTolerant(bytes) {
    if (!bytes || !bytes.length) return new Uint8Array(0);
    try {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const reader = stream.getReader();
      const chunks = [];
      let total = 0;
      for (;;) {
        let part;
        try { part = await reader.read(); } catch (_) { break; }
        if (part.done) break;
        chunks.push(part.value);
        total += part.value.length;
        if (total >= 2 * 1024 * 1024) { try { await reader.cancel(); } catch (_) {} break; }
      }
      const out = new Uint8Array(total);
      let off = 0;
      for (const c of chunks) { out.set(c, off); off += c.length; }
      return out;
    } catch (_) {
      return new Uint8Array(0);
    }
  }

  async function readSlice(file, start, length) {
    return new Uint8Array(await file.slice(start, Math.min(file.size, start + length)).arrayBuffer());
  }

  // يستخرج أجزاء التحليل من ملف APK/ZIP — file = Blob (أي حاجة فيها slice/arrayBuffer)
  // يرجع null لو مش ZIP صالح. الحجم: أقصى 256MB قراءة محلية، وبصمة SHA-256 حتى 128MB.
  async function extractApkParts(file) {
    if (!file || file.size < 22 || file.size > 256 * 1024 * 1024) return null;
    const out = { size: file.size, sha256: null, entries: [], manifest: null, dex: [], certs: [], hasLib: false };

    // EOCD في آخر 65KB
    const tailLen = Math.min(file.size, 65557);
    const tail = await readSlice(file, file.size - tailLen, tailLen);
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 0x05 && tail[i + 3] === 0x06) { eocd = i; break; }
    }
    if (eocd < 0) return null;
    const count = u16(tail, eocd + 10);
    const cdSize = u32(tail, eocd + 12);
    const cdOff = u32(tail, eocd + 16);
    if (!count || cdOff >= file.size) return null;

    // الـCentral Directory كامل (الحد المعقول: 8MB)
    const cd = await readSlice(file, cdOff, Math.min(cdSize + 46, 8 * 1024 * 1024));
    const wanted = [];
    let off = 0;
    for (let n = 0; n < count && off + 46 <= cd.length; n++) {
      if (u32(cd, off) !== 0x02014b50) break;
      const method = u16(cd, off + 10);
      const compSize = u32(cd, off + 20);
      const uncompSize = u32(cd, off + 24);
      const nameLen = u16(cd, off + 28);
      const extraLen = u16(cd, off + 30);
      const cmtLen = u16(cd, off + 32);
      const localOff = u32(cd, off + 42);
      const name = new TextDecoder('utf-8').decode(cd.subarray(off + 46, off + 46 + nameLen));
      if (out.entries.length < 1500) out.entries.push(name);
      if (/^lib\//.test(name)) out.hasLib = true;

      const isManifest = name === 'AndroidManifest.xml';
      const dexMatch = /^classes\d*\.dex$/.test(name);
      const certMatch = /^META-INF\/.+\.(RSA|DSA|EC)$/i.test(name);
      if (isManifest && out.manifest === null) wanted.push({ name, method, compSize, uncompSize, localOff, kind: 'manifest' });
      else if (dexMatch && out.dex.length < 2) wanted.push({ name, method, compSize, uncompSize, localOff, kind: 'dex' });
      else if (certMatch && out.certs.length < 2) wanted.push({ name, method, compSize, uncompSize, localOff, kind: 'cert' });
      off += 46 + nameLen + extraLen + cmtLen;
    }

    for (const w of wanted) {
      const hdr = await readSlice(file, w.localOff, 30);
      if (hdr.length < 30 || u32(hdr, 0) !== 0x04034b50) continue;
      const ln = u16(hdr, 26);
      const le = u16(hdr, 28);
      const dataStart = w.localOff + 30 + ln + le;
      let raw;
      if (w.kind === 'manifest') {
        raw = await readSlice(file, dataStart, Math.min(w.compSize, 3 * 1024 * 1024));
        const data = w.method === 0 ? raw : await inflateTolerant(raw);
        out.manifest = data.length ? data : null;
      } else if (w.kind === 'dex') {
        // عيّنة: أول 1.5MB مفكوك من أول الـDEX (نفس روح الفحص الكامل اللي بيمسح أول 3MB بس)
        raw = await readSlice(file, dataStart, Math.min(w.compSize, 2 * 1024 * 1024));
        const data = (w.method === 0 ? raw : await inflateTolerant(raw)).subarray(0, 1536 * 1024);
        if (data.length) out.dex.push({ name: w.name, data });
      } else {
        raw = await readSlice(file, dataStart, Math.min(w.compSize, 64 * 1024));
        const data = w.method === 0 ? raw : await inflateTolerant(raw);
        if (data.length) out.certs.push({ name: w.name, data });
      }
    }

    // البصمة كاملة محليًا — فوق 128MB بصراحة بنرجع null (تتعرض «غير متاح»)
    if (file.size <= 128 * 1024 * 1024 && typeof crypto !== 'undefined' && crypto.subtle) {
      try {
        const d = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
        out.sha256 = [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
      } catch (_) { out.sha256 = null; }
    }
    return out;
  }

  return { extractApkParts, inflateTolerant };
});
