/**
 * Feature 13 attachments — mime sniff, size caps, media-file write.
 * Pure JS + node:fs/path builtins only. History uses placeholders.
 */

const fs = require('node:fs');
const path = require('node:path');

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_MEDIA_BYTES = 25 * 1024 * 1024;

/**
 * @param {Buffer|Uint8Array} data
 * @param {string} [filename]
 * @returns {string}
 */
function sniffMime(data, filename) {
  const byMagic = sniffMagic(data);
  if (byMagic) return byMagic;
  const byExt = sniffExtension(filename ?? '');
  if (byExt) return byExt;
  return sniffText(data);
}

/**
 * @param {Buffer|Uint8Array} data
 * @returns {string|null}
 */
function sniffMagic(data) {
  const bytes = /** @type {Buffer} */ (data);
  if (hasPrefix(bytes, [0x89, 0x50, 0x4e, 0x47])) return 'image/png';
  if (hasPrefix(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (hasPrefix(bytes, [0x47, 0x49, 0x46])) return 'image/gif';
  if (isWebp(bytes)) return 'image/webp';
  if (hasPrefix(bytes, [0x25, 0x50, 0x44, 0x46])) return 'application/pdf';
  return sniffMediaMagic(bytes);
}

/**
 * @param {Buffer} bytes
 * @returns {string|null}
 */
function sniffMediaMagic(bytes) {
  if (hasPrefix(bytes, [0x49, 0x44, 0x33])) return 'audio/mpeg';
  if (hasPrefix(bytes, [0x52, 0x49, 0x46, 0x46]) && contains(bytes, 'WEBP')) return 'image/webp';
  if (hasPrefix(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return 'video/webm';
  if (bytes.length > 8 && bytes.toString('ascii', 4, 8) === 'ftyp') return 'video/mp4';
  if (hasPrefix(bytes, [0x4f, 0x67, 0x67, 0x53])) return 'audio/ogg';
  return null;
}

/**
 * @param {Buffer} bytes
 * @returns {boolean}
 */
function isWebp(bytes) {
  if (bytes.length < 12) return false;
  return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
}

/**
 * @param {string} filename
 * @returns {string|null}
 */
function sniffExtension(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.txt' || ext === '.md' || ext === '.js') return 'text/plain';
  return null;
}

/**
 * @param {Buffer|Uint8Array} data
 * @returns {string}
 */
function sniffText(data) {
  const text = Buffer.from(data).toString('utf8');
  const printable = text.replace(/[^\n\r\t -~]/g, '').length / Math.max(1, text.length);
  return printable > 0.9 ? 'text/plain' : 'application/octet-stream';
}

/**
 * @param {Buffer} bytes
 * @param {number[]} prefix
 * @returns {boolean}
 */
function hasPrefix(bytes, prefix) {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

/**
 * @param {Buffer} bytes
 * @param {string} needle
 * @returns {boolean}
 */
function contains(bytes, needle) {
  return Buffer.from(bytes).includes(needle);
}

/**
 * @param {Array<{filename?: string, size?: number, kind?: string}>} attachments
 * @returns {{ok: boolean, error?: string, result?: {count: number}}}
 */
function validateAttachments(attachments) {
  if (!Array.isArray(attachments)) return { ok: false, error: 'attachments is required' };
  const bad = attachments.find((item) => !isValidAttachment(item));
  if (bad) return { ok: false, error: `invalid-attachment:${String(bad)}` };
  return { ok: true, result: { count: attachments.length } };
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isValidAttachment(value) {
  if (!value || typeof value !== 'object') return false;
  const record = /** @type {Record<string, unknown>} */ (value);
  const size = /** @type {number} */ (record.size);
  if (typeof size !== 'number' || size < 0) return false;
  const kind = typeof record.kind === 'string' ? record.kind : 'media';
  const limit = kind === 'image' ? MAX_IMAGE_BYTES : MAX_MEDIA_BYTES;
  return size <= limit;
}

/**
 * @param {string} dir
 * @param {Buffer|Uint8Array|{buffer: Buffer, filename?: string}} data
 * @param {string} [filename]
 * @returns {{ok: boolean, error?: string, result?: {path: string, mime: string, size: number}}}
 */
function writeMediaFile(dir, data, filename) {
  try {
    return doWriteMedia(dir, data, filename);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'write-failed' };
  }
}

/**
 * @param {string} dir
 * @param {Buffer|Uint8Array|{buffer: Buffer, filename?: string}} data
 * @param {string|undefined} filename
 * @returns {{ok: boolean, result?: {path: string, mime: string, size: number}}}
 */
function doWriteMedia(dir, data, filename) {
  const buffer = readBuffer(data);
  const name = resolveFilename(data, filename, buffer);
  const mime = sniffMime(buffer, name);
  checkSize(name, mime, buffer.length);
  const target = path.join(dir, name);
  const fsImpl = /** @type {typeof fs} */ (fs);
  fsImpl.mkdirSync(dir, { recursive: true });
  fsImpl.writeFileSync(target, buffer);
  return { ok: true, result: { path: target, mime, size: buffer.length } };
}

/**
 * @param {Buffer|Uint8Array|{buffer: Buffer, filename?: string}} data
 * @returns {Buffer}
 */
function readBuffer(data) {
  if (Buffer.isBuffer(data)) return data;
  if (data && typeof data === 'object' && 'buffer' in data)
    return /** @type {Buffer} */ (data.buffer);
  return Buffer.from(/** @type {Uint8Array} */ (data));
}

/**
 * @param {Buffer|Uint8Array|{buffer: Buffer, filename?: string}} data
 * @param {string|undefined} filename
 * @param {Buffer} buffer
 * @returns {string}
 */
function resolveFilename(data, filename, buffer) {
  if (filename) return filename;
  if (data && typeof data === 'object' && 'filename' in data) return String(data.filename);
  return `media-${Buffer.from(buffer).length}.${extFor(sniffMime(buffer, ''))}`;
}

/**
 * @param {string} mime
 * @returns {string}
 */
function extFor(mime) {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'application/pdf') return 'pdf';
  return 'bin';
}

/**
 * @param {string} name
 * @param {string} mime
 * @param {number} size
 * @returns {void}
 */
function checkSize(name, mime, size) {
  void name;
  const limit = mime.startsWith('image/') ? MAX_IMAGE_BYTES : MAX_MEDIA_BYTES;
  if (size > limit) throw new Error(`size-limit:${mime}`);
}

/**
 * @param {string} attachmentId
 * @param {string} kind
 * @returns {string}
 */
function buildPlaceholder(attachmentId, kind) {
  return `[Attachment ${attachmentId} (${kind}) — stored as media file]`;
}

module.exports = {
  MAX_IMAGE_BYTES,
  MAX_MEDIA_BYTES,
  buildPlaceholder,
  sniffMime,
  validateAttachments,
  writeMediaFile,
};
