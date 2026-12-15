// Uploaded images (logos, product photos) are stored as files named by their content hash and
// served from /media with a one-year cache. The database keeps only the short path, so db.json
// stays small and the city loads fast even with hundreds of HQs.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import crypto from 'node:crypto';
import { AppError } from '../shared/engine.js';
import { LIMITS } from '../shared/config.js';

const DATA_URL = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;

export function createMedia(dir) {
  mkdirSync(dir, { recursive: true });
  const put = (v) => {
    if (typeof v !== 'string' || !v.startsWith('data:')) return v;
    if (v.length > LIMITS.image) throw new AppError('image_too_big', 'That image is too large. Use one under about 250 KB.');
    const m = DATA_URL.exec(v);
    if (!m) throw new AppError('bad_image', 'Images must be PNG, JPEG or WebP.');
    const buf = Buffer.from(m[2], 'base64');
    const ext = m[1] === 'jpeg' ? 'jpg' : m[1];
    const name = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32) + '.' + ext;
    const file = join(dir, name);
    if (!existsSync(file)) writeFileSync(file, buf);
    return '/media/' + name;
  };
  return {
    dir,
    put,
    // Replace data-URL images in an HQ edit with /media paths before the engine sees it.
    externalize(patch) {
      if (!patch || typeof patch !== 'object') return patch;
      const out = { ...patch };
      if ('logo' in out) out.logo = put(out.logo);
      if (Array.isArray(out.products)) out.products = out.products.map((p) => (p && typeof p === 'object' && 'image' in p ? { ...p, image: put(p.image) } : p));
      return out;
    },
    // Move any images still inside the database (older saves, resident logos) out to files.
    migrate(db) {
      let n = 0;
      for (const b of Object.values(db.buildings || {})) {
        if (typeof b.logo === 'string' && b.logo.startsWith('data:')) { b.logo = put(b.logo); n++; }
        for (const p of b.products || []) if (typeof p.image === 'string' && p.image.startsWith('data:')) { p.image = put(p.image); n++; }
      }
      return n;
    },
  };
}
