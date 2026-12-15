// Only ship the icons in use. No external icon fonts, scripts or network calls.
import {
  createElement, Search, Compass, BriefcaseBusiness, TicketPercent, Bookmark,
  Plus, UserRound, ChevronDown, ChevronRight, ChevronLeft, Route, Footprints,
  Bike, CarFront, Plane, PlaneTakeoff, PlaneLanding, MapPin, Expand, Map as MapIcon,
  Sun, Moon, Camera, Volume2, VolumeX, Settings2, Keyboard, Pause, Play, X,
  ArrowUp, ArrowRight, ArrowUpRight, ChevronsUp, Gauge, Waypoints, Trophy,
  ShoppingBag, Share2, Check, Building2, Store, Landmark, TrainFront, Gamepad2,
  Trees, Coffee, Shirt, Braces, Cpu, Sparkles, Cloud, GraduationCap, BookOpen,
  HeartPulse, Podcast, Wallet, Zap, Maximize, Minimize, Send, Info, Gift, Mouse,
  Star, ChartNoAxesCombined, ScrollText, Gavel, CircleHelp, Coins, Flag, Menu,
  CornerDownLeft, Navigation, Layers, Target, Globe, Copy, Tag, RotateCcw,
  Hourglass, Package, Timer, Palette, Construction, Flame,
} from 'lucide';

const icons = {
  search: Search, compass: Compass, jobs: BriefcaseBusiness, deals: TicketPercent,
  saved: Bookmark, plus: Plus, user: UserRound, down: ChevronDown, next: ChevronRight,
  prev: ChevronLeft, route: Route, walk: Footprints, bike: Bike, car: CarFront,
  jet: Plane, takeoff: PlaneTakeoff, land: PlaneLanding, pin: MapPin, expand: Expand,
  map: MapIcon, day: Sun, night: Moon, photo: Camera, sound: Volume2, mute: VolumeX,
  settings: Settings2, controls: Keyboard, pause: Pause, play: Play, close: X,
  up: ArrowUp, arrow: ArrowRight, external: ArrowUpRight, climb: ChevronsUp, speed: Gauge,
  network: Waypoints, trophy: Trophy, bag: ShoppingBag, share: Share2, check: Check,
  hq: Building2, store: Store, investor: Landmark, metro: TrainFront, gaming: Gamepad2,
  park: Trees, food: Coffee, fashion: Shirt, tech: Braces, ai: Cpu, beauty: Sparkles,
  cloud: Cloud, education: GraduationCap, passport: BookOpen, health: HeartPulse,
  creator: Podcast, finance: Wallet, bolt: Zap, full: Maximize, shrink: Minimize,
  send: Send, info: Info, gift: Gift, mouse: Mouse, star: Star, skyline: ChartNoAxesCombined,
  ledger: ScrollText, market: Gavel, help: CircleHelp, coins: Coins, pitch: Flag,
  menu: Menu, enter: CornerDownLeft, navigation: Navigation, floors: Layers,
  race: Target, globe: Globe, copy: Copy, tag: Tag, reset: RotateCcw,
  waitlist: Hourglass, parcel: Package, timer: Timer, garage: Palette, build: Construction, boost: Flame,
};

const cache = new Map();
export function icon(name, size = 18) {
  const id = name + size;
  if (!cache.has(id)) {
    const svg = createElement(icons[name] || Building2);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('class', 'ic');
    svg.setAttribute('stroke-width', '1.9');
    cache.set(id, svg.outerHTML);
  }
  return cache.get(id);
}

export function decorate(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    el.innerHTML = icon(el.dataset.icon, Number(el.dataset.size) || 18);
  });
}

const logoCache = new Map();
export function initialsLogo(name, color) {
  const k = name + color;
  if (logoCache.has(k)) return logoCache.get(k);
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d'); g.fillStyle = color || '#111'; g.fillRect(0, 0, 96, 96);
  g.fillStyle = '#fff'; g.font = '700 42px "Space Grotesk", Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(name || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?', 48, 52);
  const u = c.toDataURL(); logoCache.set(k, u); return u;
}
