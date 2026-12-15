import { CATEGORIES, DISTRICTS } from './config.js';

// A light, public search index. Photos, seller links and redemption codes are
// fetched on demand from the existing building endpoint, never in the index.
export function productIndex(buildings) {
  return buildings.filter(b => b.name && !b.archived).flatMap(b => b.products.map(p => ({
    bid: b.id, id: p.id, name: p.name, desc: p.desc, price: p.price,
    floor: Math.min(b.floors, p.floor || 1), badge: p.badge, hasImage: !!p.image,
  })));
}

const normalize = value => String(value ?? '').trim().normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/(\d),(?=\d)/g, '$1').replace(/[^\p{L}\p{N}₹$]+/gu, ' ');

export function searchCity(city, { query = '', district = '', filter = '' } = {}) {
  const words = normalize(query).split(' ').filter(Boolean);
  const matches = (...fields) => {
    const text = normalize(fields.join(' '));
    return words.every(w => text.includes(w));
  };
  const businesses = city.buildings.filter(b => b.name && b.name !== 'Coming soon' &&
    (!district || b.district === district) && (!filter || (filter === 'hiring' ? b.hiring || b.status === 'hiring' :
      filter === 'deals' ? b.deal : b.status === filter)));
  const info = new Map(businesses.map(b => [b.id, [b.name, b.tagline, b.deal?.title,
    DISTRICTS[b.district]?.name, CATEGORIES.find(c => c.id === b.category)?.name]]));
  const products = (city.catalog || []).filter(p => info.has(p.bid) &&
    matches(p.name, p.desc, p.price, p.badge, ...info.get(p.bid)));
  const matchedOwners = new Set(products.map(p => p.bid));
  const results = businesses.filter(b => matchedOwners.has(b.id) || matches(...info.get(b.id)))
    .sort((a, b) => Number(matches(b.name)) - Number(matches(a.name)) || Number(b.featured) - Number(a.featured) || b.score - a.score);
  products.sort((a, b) => Number(matches(b.name)) - Number(matches(a.name)));
  return { businesses: results, products };
}

// Each day, rotate the starting point through the whole directory. Prefer
// distinct districts, one deal and one hiring team. Small cities can still
// offer a shorter route. No coins or paid ranking for completing a trail.
export function dailyTrail(buildings, now) {
  const candidates = buildings.filter(b => b.name && b.name !== 'Coming soon' && b.status !== 'dormant')
    .sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  if (!candidates.length) return [];
  const offset = Math.floor(now / 86400000) % candidates.length;
  const pool = [...candidates.slice(offset), ...candidates.slice(0, offset)];
  const stops = [];
  for (const likes of [() => true, b => b.deal, b => b.hiring]) {
    if (!pool.length) break;
    const fresh = pool.filter(b => stops.every(stop => stop.district !== b.district));
    const list = fresh.length ? fresh : pool;
    const pick = list.find(likes) || list.find(b => b.products) || list[0];
    stops.push(pick);
    pool.splice(pool.indexOf(pick), 1);
  }
  return stops;
}
