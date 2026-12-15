// "Fill from my website" in the HQ builder: read a founder's public home page and return its
// name, tagline, description, theme colour and icon, so the builder can fill itself in.
// Safe by design: only http(s) on ports 80/443, every address checked at connect time (no private,
// loopback or link-local networks, so DNS tricks cannot reach internal services), small size
// limits, a short timeout and at most three redirects. Nothing is stored here.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import { AppError } from '../shared/engine.js';

const MAX_HTML = 700 * 1024, MAX_IMG = 250 * 1024, TIMEOUT = 7000;

export function privateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return privateAddress(v.slice(7));
  return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80') || v.startsWith('ff');
}
// dns.lookup wrapper that refuses private addresses; used by the socket itself, so it is checked
// for the address actually connected to.
function safeLookup(host, opts, cb) {
  dns.lookup(host, { ...opts, all: true }, (err, addrs) => {
    if (err) return cb(err);
    const ok = addrs.filter((a) => !privateAddress(a.address));
    if (!ok.length) return cb(new AppError('blocked', 'That address is not a public website.'));
    if (opts && opts.all) return cb(null, ok);
    cb(null, ok[0].address, ok[0].family);
  });
}

function get(url, max, accept, hops = 0) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(url); } catch { return reject(new AppError('bad_url', 'Enter your website address, like yourstartup.in')); }
    if (!/^https?:$/.test(u.protocol) || (u.port && !['80', '443'].includes(u.port)) || u.username || u.password) return reject(new AppError('bad_url', 'Only normal http(s) website addresses work.'));
    if (net.isIP(u.hostname.replace(/^\[|\]$/g, ''))) return reject(new AppError('bad_url', 'Use your website name, not an IP address.'));
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.get(u, { lookup: safeLookup, timeout: TIMEOUT, headers: { 'User-Agent': 'BusinessCityBot/1.0 (+site import)', Accept: accept, 'Accept-Language': 'en' } }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (hops >= 3) return reject(new AppError('redirects', 'That website redirects too many times.'));
        return resolve(get(new URL(res.headers.location, u).href, max, accept, hops + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new AppError('http', `The website answered with ${res.statusCode}.`)); }
      const chunks = []; let size = 0;
      res.on('data', (c) => { size += c.length; if (size > max) { req.destroy(); resolve({ url: u.href, type: res.headers['content-type'] || '', body: Buffer.concat(chunks), cut: true }); } else chunks.push(c); });
      res.on('end', () => resolve({ url: u.href, type: res.headers['content-type'] || '', body: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new AppError('timeout', 'The website took too long to answer.')));
    req.on('error', (e) => reject(e instanceof AppError ? e : new AppError('unreachable', 'Could not open that website. Check the address.')));
  });
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/\s+/g, ' ').trim();
function meta(html, key) {
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${key}["'][^>]*>`, 'i');
  const tag = html.match(re)?.[0];
  return tag ? decode(tag.match(/content=["']([^"']*)["']/i)?.[1] || '') : '';
}

export async function importSite(raw) {
  const s = String(raw || '').trim().slice(0, 300);
  if (!s) throw new AppError('bad_url', 'Enter your website address.');
  const page = await get(/^https?:\/\//i.test(s) ? s : 'https://' + s, MAX_HTML, 'text/html');
  if (!/html/i.test(page.type)) throw new AppError('not_html', 'That address is not a web page.');
  const html = page.body.toString('utf8');
  const title = decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || '');
  const ogTitle = meta(html, 'og:site_name') || meta(html, 'og:title');
  const desc = meta(html, 'description') || meta(html, 'og:description');
  const theme = (meta(html, 'theme-color').match(/^#[0-9a-f]{6}$/i) || [''])[0].toLowerCase();
  // the name: the site name, else the title up to a separator
  const name = (ogTitle || title).split(/\s[|–—:-]\s/)[0].trim().slice(0, 40);
  const tagline = (title.includes(' — ') || title.includes(' - ') || title.includes(' | ') ? title.split(/\s[|–—-]\s/).slice(1).join(' · ') : desc).trim().slice(0, 90);
  // the icon: apple-touch-icon, then an og:image, then a plain icon
  const icons = [...html.matchAll(/<link[^>]+rel=["']([^"']+)["'][^>]*>/gi)].map((m) => ({ rel: m[1].toLowerCase(), href: m[0].match(/href=["']([^"']+)["']/i)?.[1] })).filter((x) => x.href);
  const pick = icons.find((x) => x.rel.includes('apple-touch-icon')) || (meta(html, 'og:image') && { href: meta(html, 'og:image') }) || icons.find((x) => /\bicon\b/.test(x.rel) && !/\.ico(\?|$)/i.test(x.href));
  let logo = null;
  if (pick) {
    try {
      const img = await get(new URL(pick.href, page.url).href, MAX_IMG, 'image/png,image/jpeg,image/webp');
      const t = (img.type.match(/image\/(png|jpeg|webp)/) || [])[1];
      if (t && !img.cut) logo = `data:image/${t};base64,${img.body.toString('base64')}`;
    } catch { /* no icon is fine */ }
  }
  return { website: page.url, name, tagline, story: desc.slice(0, 600), color: theme || null, logo };
}
