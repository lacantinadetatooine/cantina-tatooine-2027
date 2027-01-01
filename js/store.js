// Almacenamiento Local-First (IndexedDB + fallback localStorage), Estado, CRUD, Demo y Copias JSON/CSV
import { generatePosterDataUrl } from './icons.js';

const DB_NAME = 'cantina_tatooine_2027_db';
const DB_VERSION = 1;
const STORE_ITEMS = 'items';
const STORE_GUESTS = 'guests';
const STORE_META = 'meta';

const LS_FALLBACK_ITEMS = 'cantina_items_v1';
const LS_FALLBACK_GUESTS = 'cantina_guests_v1';
const LS_SETTINGS = 'cantina_settings_v1';

export const READING_OPTIONS = [
  { value: 'no_leido', label: 'No leído' },
  { value: 'en_lectura', label: 'En lectura' },
  { value: 'leido', label: 'Leído' }
];

export const REVIEW_OPTIONS = [
  { value: 'reseñar', label: 'Reseñar' },
  { value: 'reseñado', label: 'Reseñado' },
  { value: 'no_reseña', label: 'No reseña' }
];

export const CONTENT_OPTIONS = [
  { value: 'guardado', label: 'Guardado' },
  { value: 'quiero_revisar', label: 'Quiero revisar' },
  { value: 'revisado', label: 'Revisado' }
];

export const MOVIE_STATUS_OPTIONS = [
  { value: 'por_ver', label: 'Por ver' },
  { value: 'vista', label: 'Vista' }
];

export const BOOK_SUBTYPES = [
  { value: 'novela', label: 'Novela / Libro' },
  { value: 'arte', label: 'Libro de arte' },
  { value: 'estudio', label: 'Estudio / Ref.' },
  { value: 'otros', label: 'Otros' }
];

export const COMIC_UNIVERSES = ['Star Wars', 'Marvel', 'Otros'];

export const PURCHASE_CATEGORIES = [
  { value: 'comic', label: 'Cómic', color: '#F06A28' },
  { value: 'libro', label: 'Libro', color: '#5BA375' },
  { value: 'arte', label: 'Libro de arte', color: '#E0A83B' },
  { value: 'estudio', label: 'Estudio / Ref.', color: '#569ED6' },
  { value: 'cine', label: 'Cine', color: '#D95B55' },
  { value: 'merch', label: 'Merch / Colección', color: '#9D7FD1' },
  { value: 'otro', label: 'Otro', color: '#9C9488' }
];

export const PLATFORMS = ['Instagram', 'TikTok', 'YouTube', 'X / Threads', 'Podcast', 'Otra'];

const DEFAULT_SETTINGS = {
  theme: 'dark',
  activeYear: 2027,
  includeLinkedPrices: true,
  hologramMode: true,
  hologramSpin: true,
  supabaseUrl: '',
  supabaseAnonKey: '',
  lastSyncedAt: null,
  demoCleared: false,
  goals: {
    comics: 40,
    books: 12,
    movies: 15
  }
};

export function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatEUR(val) {
  const n = Number(val) || 0;
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: n % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  }).format(n);
}

export function formatDateES(iso) {
  if (!iso) return '';
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

// IndexedDB helper
function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_GUESTS)) {
        db.createObjectStore(STORE_GUESTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll(storeName) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(storeName, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbReplaceAll(storeName, rows) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const st = tx.objectStore(storeName);
    st.clear();
    rows.forEach((r) => st.put(r));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function buildDemoItems() {
  const now = new Date().toISOString();
  const baseYear = 2027;
  return [
    {
      id: uuid(),
      type: 'comic',
      title: 'Star Wars: Alianza Rebelde Vol. 1',
      subtitle: 'Jason Aaron · Panini / Planeta',
      universe: 'Star Wars',
      readingStatus: 'leido',
      reviewStatus: 'reseñado',
      contentStatus: 'revisado',
      price: 16.95,
      store: 'Librería local',
      rating: 5,
      dateAdded: `${baseYear}-01-02`,
      dateFinished: `${baseYear}-01-05`,
      purchaseDate: `${baseYear}-01-02`,
      year: baseYear,
      tags: ['Ejemplo', 'Alianza Rebelde', 'Canon'],
      notes: 'Gran arranque para recomendar en el primer carrusel de 2027.',
      coverSource: 'url',
      coverUrl: generatePosterDataUrl({ title: 'Alianza Rebelde Vol. 1', badge: 'Star Wars', accent: '#F06A28', bg1: '#262C34', bg2: '#13181E', subtitle: 'Cómic · Ejemplo' }),
      isDemo: true,
      deleted: false,
      updatedAt: now
    },
    {
      id: uuid(),
      type: 'comic',
      title: 'Darth Vader: Ecos de la Fuerza #3',
      subtitle: 'Greg Pak · Grapa',
      universe: 'Star Wars',
      readingStatus: 'en_lectura',
      reviewStatus: 'reseñar',
      contentStatus: 'quiero_revisar',
      price: 4.5,
      store: 'Tienda cómics',
      rating: 4,
      dateAdded: `${baseYear}-01-08`,
      dateFinished: '',
      purchaseDate: `${baseYear}-01-08`,
      year: baseYear,
      tags: ['Ejemplo', 'Grapa'],
      notes: 'Sacar reel rápido comparando portadas variantes.',
      coverSource: 'url',
      coverUrl: generatePosterDataUrl({ title: 'Ecos de la Fuerza #3', badge: 'Star Wars', accent: '#E0A83B', bg1: '#27231C', bg2: '#14171D', subtitle: 'En lectura · Ejemplo' }),
      isDemo: true,
      deleted: false,
      updatedAt: now
    },
    {
      id: uuid(),
      type: 'comic',
      title: 'Daredevil: Nacimiento',
      subtitle: 'Marvel Must-Have',
      universe: 'Marvel',
      readingStatus: 'no_leido',
      reviewStatus: 'no_reseña',
      contentStatus: 'guardado',
      price: 20,
      store: 'Amazon',
      rating: 0,
      dateAdded: `${baseYear}-01-10`,
      dateFinished: '',
      purchaseDate: `${baseYear}-01-10`,
      year: baseYear,
      tags: ['Ejemplo', 'Marvel', 'Tapa dura'],
      notes: 'Pendiente para el fin de semana.',
      coverSource: 'url',
      coverUrl: generatePosterDataUrl({ title: 'Daredevil: Nacimiento', badge: 'Marvel', accent: '#D95B55', bg1: '#2B2023', bg2: '#14171D', subtitle: 'No leído · Ejemplo' }),
      isDemo: true,
      deleted: false,
      updatedAt: now
    },
    {
      id: uuid(),
      type: 'book',
      title: 'The Art of Star Wars: Andor',
      subtitle: 'Phil Szostak · Tapa dura',
      universe: 'Star Wars',
      bookSubtype: 'arte',
      readingStatus: 'en_lectura',
      reviewStatus: 'reseñar',
      contentStatus: 'quiero_revisar',
      price: 42.5,
      store: 'FNAC',
      rating: 5,
      dateAdded: `${baseYear}-01-06`,
      dateFinished: '',
      purchaseDate: `${baseYear}-01-06`,
      year: baseYear,
      tags: ['Ejemplo', 'Arte', 'Rebelión'],
      notes: 'Bocetos espectaculares de Ferrix y la Rebelión. Grabar vídeo pasando páginas.',
      coverSource: 'url',
      coverUrl: generatePosterDataUrl({ title: 'The Art of Andor', badge: 'Libro de arte', accent: '#F06A28', bg1: '#2A231D', bg2: '#15191F', subtitle: 'Star Wars · Ejemplo' }),
      isDemo: true,
      deleted: false,
      updatedAt: now
    },
    {
      id: uuid(),
      type: 'book',
      title: 'Archivos de la Alianza Rebelde',
      subtitle: 'Daniel Wallace · Guía de estudio',
      universe: 'Star Wars',
      bookSubtype: 'estudio',
      readingStatus: 'leido',
      reviewStatus: 'reseñado',
      contentStatus: 'revisado',
      price: 29.9,
      store: 'Planeta Cómic',
      rating: 5,
      dateAdded: `${baseYear}-01-03`,
      dateFinished: `${baseYear}-01-12`,
      purchaseDate: `${baseYear}-01-03`,
      year: baseYear,
      tags: ['Ejemplo', 'Referencia'],
      notes: 'Imprescindible para documentar datos de Yavin IV y Hoth.',
      coverSource: 'url',
      coverUrl: generatePosterDataUrl({ title: 'Archivos Rebeldes', badge: 'Estudio / Ref.', accent: '#569ED6', bg1: '#1C2630', bg2: '#121820', subtitle: 'Star Wars · Ejemplo' }),
      isDemo: true,
      deleted: false,
      updatedAt: now
    },
    {
      id: uuid(),
      type: 'movie',
      title: 'The Mandalorian & Grogu (Cine)',
      subtitle: 'Jon Favreau · Estreno en salas',
      movieStatus: 'por_ver',
      reviewStatus: 'reseñar',
      contentStatus: 'quiero_revisar',
      cinema: 'Sala IMAX',
      price: 11.5,
      store: 'Taquilla cine',
      rating: 0,
      dateAdded: `${baseYear}-01-11`,
      dateFinished: '',
      purchaseDate: `${baseYear}-01-11`,
      year: baseYear,
      tags: ['Ejemplo', 'Estreno'],
      notes: 'Reservar entrada de estreno y grabar primera impresión saliendo de la sala.',
      coverSource: 'url',
      coverUrl: generatePosterDataUrl({ title: 'Mandalorian & Grogu', badge: 'Película cine', accent: '#E0A83B', bg1: '#232824', bg2: '#14191F', subtitle: 'Por ver · Ejemplo' }),
      isDemo: true,
      deleted: false,
      updatedAt: now
    },
    {
      id: uuid(),
      type: 'purchase',
      title: 'Taza artesanal Soles de Tatooine',
      subtitle: 'Atrezo para directos',
      purchaseCategory: 'merch',
      price: 18.0,
      store: 'Tienda indie',
      dateAdded: `${baseYear}-01-09`,
      purchaseDate: `${baseYear}-01-09`,
      year: baseYear,
      tags: ['Ejemplo', 'Setup'],
      notes: 'Para que quede guay en cámara durante los cafés.',
      coverSource: null,
      coverUrl: '',
      isDemo: true,
      deleted: false,
      updatedAt: now
    }
  ];
}

class CantinaStore {
  constructor() {
    this.items = [];
    this.guests = [];
    this.settings = { ...DEFAULT_SETTINGS };
    this.useIDB = true;
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.listeners.forEach((fn) => fn(this));
  }

  async init() {
    // Load settings
    try {
      const saved = localStorage.getItem(LS_SETTINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        this.settings = {
          ...DEFAULT_SETTINGS,
          ...parsed,
          goals: { ...DEFAULT_SETTINGS.goals, ...(parsed.goals || {}) }
        };
      }
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }

    // Load items & guests from IndexedDB (fallback localStorage)
    try {
      this.items = await idbGetAll(STORE_ITEMS);
      this.guests = await idbGetAll(STORE_GUESTS);
    } catch {
      this.useIDB = false;
      try {
        this.items = JSON.parse(localStorage.getItem(LS_FALLBACK_ITEMS) || '[]');
        this.guests = JSON.parse(localStorage.getItem(LS_FALLBACK_GUESTS) || '[]');
      } catch {
        this.items = [];
        this.guests = [];
      }
    }

    // Seed tasteful starter examples on very first launch
    if (this.items.length === 0 && !this.settings.demoCleared) {
      this.items = buildDemoItems();
      await this.persistAllItems();
    }

    this.emit();
  }

  saveSettings(patch = {}) {
    this.settings = {
      ...this.settings,
      ...patch,
      goals: { ...this.settings.goals, ...(patch.goals || {}) }
    };
    try {
      localStorage.setItem(LS_SETTINGS, JSON.stringify(this.settings));
    } catch {
      // ignore quota error
    }
    this.emit();
  }

  async persistItem(item) {
    if (this.useIDB) {
      await idbPut(STORE_ITEMS, item);
    } else {
      localStorage.setItem(LS_FALLBACK_ITEMS, JSON.stringify(this.items));
    }
  }

  async persistAllItems() {
    if (this.useIDB) {
      await idbReplaceAll(STORE_ITEMS, this.items);
    } else {
      localStorage.setItem(LS_FALLBACK_ITEMS, JSON.stringify(this.items));
    }
  }

  async persistGuest(guest) {
    if (this.useIDB) {
      await idbPut(STORE_GUESTS, guest);
    } else {
      localStorage.setItem(LS_FALLBACK_GUESTS, JSON.stringify(this.guests));
    }
  }

  async persistAllGuests() {
    if (this.useIDB) {
      await idbReplaceAll(STORE_GUESTS, this.guests);
    } else {
      localStorage.setItem(LS_FALLBACK_GUESTS, JSON.stringify(this.guests));
    }
  }

  activeItems(year = null) {
    return this.items.filter((i) => !i.deleted && (year === null || Number(i.year) === Number(year)));
  }

  activeGuests() {
    return this.guests.filter((g) => !g.deleted);
  }

  hasDemoItems() {
    return this.items.some((i) => !i.deleted && i.isDemo);
  }

  getById(id) {
    return this.items.find((i) => i.id === id && !i.deleted) || null;
  }

  getAvailableYears() {
    const set = new Set([2026, 2027, 2028, Number(this.settings.activeYear) || 2027]);
    this.activeItems().forEach((i) => {
      if (i.year) set.add(Number(i.year));
    });
    return Array.from(set).sort((a, b) => a - b);
  }

  async addItemsBatch(payloads = []) {
    const now = new Date().toISOString();
    const added = [];
    for (const payload of payloads) {
      const type = payload.type || 'comic';
      const item = {
        id: payload.id || uuid(),
        type,
        title: String(payload.title || '').trim(),
        subtitle: String(payload.subtitle || '').trim(),
        universe: type === 'book' ? 'Star Wars' : (payload.universe || 'Star Wars'),
        bookSubtype: type === 'book' ? (payload.bookSubtype || 'novela') : '',
        readingStatus: (type === 'comic' || type === 'book') ? (payload.readingStatus || 'no_leido') : '',
        reviewStatus: (type === 'comic' || type === 'book' || type === 'movie') ? (payload.reviewStatus || 'no_reseña') : '',
        movieStatus: type === 'movie' ? (payload.movieStatus || 'por_ver') : '',
        contentStatus: payload.contentStatus || 'guardado',
        purchaseCategory: type === 'purchase' ? (payload.purchaseCategory || 'otro') : '',
        platform: '',
        link: String(payload.link || '').trim(),
        cinema: String(payload.cinema || '').trim(),
        store: String(payload.store || '').trim(),
        price: payload.price !== '' && payload.price !== null && payload.price !== undefined ? Number(payload.price) : null,
        rating: Number(payload.rating) || 0,
        dateAdded: payload.dateAdded || todayISO(),
        dateFinished: payload.dateFinished || '',
        purchaseDate: payload.purchaseDate || (payload.price ? (payload.dateAdded || todayISO()) : ''),
        year: Number(payload.year) || Number(this.settings.activeYear) || 2027,
        tags: Array.isArray(payload.tags) ? payload.tags.filter(Boolean) : [],
        notes: String(payload.notes || '').trim(),
        coverUrl: payload.coverUrl || '',
        coverSource: payload.coverSource || (payload.coverUrl ? 'url' : null),
        isDemo: false,
        deleted: false,
        updatedAt: now
      };
      added.push(item);
    }
    this.items = [...added, ...this.items];
    await this.persistAllItems();
    this.emit();
    return added;
  }

  async addItem(payload) {
    const now = new Date().toISOString();
    const type = payload.type || 'comic';
    const item = {
      id: payload.id || uuid(),
      type,
      title: String(payload.title || '').trim(),
      subtitle: String(payload.subtitle || '').trim(),
      universe: type === 'book' ? (payload.universe || 'Star Wars') : (payload.universe || 'Star Wars'),
      bookSubtype: type === 'book' ? (payload.bookSubtype || 'novela') : '',
      readingStatus: (type === 'comic' || type === 'book') ? (payload.readingStatus || 'no_leido') : '',
      reviewStatus: (type === 'comic' || type === 'book' || type === 'movie') ? (payload.reviewStatus || 'no_reseña') : '',
      movieStatus: type === 'movie' ? (payload.movieStatus || 'por_ver') : '',
      contentStatus: payload.contentStatus || 'guardado',
      purchaseCategory: type === 'purchase' ? (payload.purchaseCategory || 'otro') : '',
      platform: type === 'content' ? (payload.platform || 'Instagram') : '',
      link: String(payload.link || '').trim(),
      cinema: String(payload.cinema || '').trim(),
      store: String(payload.store || '').trim(),
      price: payload.price !== '' && payload.price !== null && payload.price !== undefined ? Number(payload.price) : null,
      rating: Number(payload.rating) || 0,
      dateAdded: payload.dateAdded || todayISO(),
      dateFinished: payload.dateFinished || '',
      purchaseDate: payload.purchaseDate || (payload.price ? (payload.dateAdded || todayISO()) : ''),
      year: Number(payload.year) || Number(this.settings.activeYear) || 2027,
      tags: Array.isArray(payload.tags) ? payload.tags.filter(Boolean) : [],
      notes: String(payload.notes || '').trim(),
      coverUrl: payload.coverUrl || '',
      coverSource: payload.coverSource || (payload.coverUrl ? 'url' : null),
      isDemo: false,
      deleted: false,
      updatedAt: now
    };
    this.items.unshift(item);
    await this.persistItem(item);
    this.emit();
    return item;
  }

  async updateItem(id, patch) {
    const idx = this.items.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    const prev = this.items[idx];
    const next = {
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString()
    };

    // Auto-record finish date when marking as Leído / Vista in one click
    if (patch.readingStatus === 'leido' && prev.readingStatus !== 'leido' && !patch.dateFinished) {
      next.dateFinished = next.dateFinished || todayISO();
    }
    if (patch.readingStatus && patch.readingStatus !== 'leido' && !('dateFinished' in patch)) {
      next.dateFinished = '';
    }
    if (patch.movieStatus === 'vista' && prev.movieStatus !== 'vista' && !patch.dateFinished) {
      next.dateFinished = next.dateFinished || todayISO();
    }
    if (patch.price !== undefined && patch.price !== null && patch.price !== '' && !next.purchaseDate) {
      next.purchaseDate = todayISO();
    }

    this.items[idx] = next;
    await this.persistItem(next);
    this.emit();
    return next;
  }

  async deleteItem(id) {
    const idx = this.items.findIndex((i) => i.id === id);
    if (idx === -1) return;
    this.items[idx] = {
      ...this.items[idx],
      deleted: true,
      updatedAt: new Date().toISOString()
    };
    await this.persistItem(this.items[idx]);
    this.emit();
  }

  async clearDemoItems() {
    const now = new Date().toISOString();
    this.items = this.items.map((i) => (i.isDemo ? { ...i, deleted: true, updatedAt: now } : i));
    await this.persistAllItems();
    this.saveSettings({ demoCleared: true });
  }

  async loadDemoItems() {
    const demo = buildDemoItems();
    this.items = [...demo, ...this.items];
    await this.persistAllItems();
    this.saveSettings({ demoCleared: false });
  }

  // Café con Droides guest ideas
  async addGuest(name, role = '', notes = '') {
    const guest = {
      id: uuid(),
      name: String(name || '').trim(),
      role: String(role || '').trim(),
      notes: String(notes || '').trim(),
      status: 'idea',
      deleted: false,
      updatedAt: new Date().toISOString()
    };
    this.guests.unshift(guest);
    await this.persistGuest(guest);
    this.emit();
    return guest;
  }

  async deleteGuest(id) {
    const idx = this.guests.findIndex((g) => g.id === id);
    if (idx === -1) return;
    this.guests[idx] = {
      ...this.guests[idx],
      deleted: true,
      updatedAt: new Date().toISOString()
    };
    await this.persistGuest(this.guests[idx]);
    this.emit();
  }

  // Merge cloud or backup records using Last-Write-Wins on updatedAt
  async mergeRemoteData(remoteItems = [], remoteGuests = [], mode = 'merge') {
    if (mode === 'replace') {
      this.items = remoteItems.map((r) => ({ ...r, id: r.id || uuid(), updatedAt: r.updatedAt || new Date().toISOString() }));
      this.guests = remoteGuests.map((g) => ({ ...g, id: g.id || uuid(), updatedAt: g.updatedAt || new Date().toISOString() }));
    } else {
      const itemMap = new Map(this.items.map((i) => [i.id, i]));
      for (const r of remoteItems) {
        const local = itemMap.get(r.id);
        if (!local || new Date(r.updatedAt || 0) >= new Date(local.updatedAt || 0)) {
          itemMap.set(r.id, r);
        }
      }
      this.items = Array.from(itemMap.values());

      const guestMap = new Map(this.guests.map((g) => [g.id, g]));
      for (const r of remoteGuests) {
        const local = guestMap.get(r.id);
        if (!local || new Date(r.updatedAt || 0) >= new Date(local.updatedAt || 0)) {
          guestMap.set(r.id, r);
        }
      }
      this.guests = Array.from(guestMap.values());
    }

    await this.persistAllItems();
    await this.persistAllGuests();
    this.emit();
  }

  // Export full portable backup JSON (ideal for account-to-account transfer)
  exportJSON() {
    const payload = {
      app: 'la-cantina-de-tatooine-2027',
      version: 1,
      exportedAt: new Date().toISOString(),
      items: this.items.filter((i) => !i.deleted),
      guests: this.guests.filter((g) => !g.deleted),
      goals: this.settings.goals
    };
    return JSON.stringify(payload, null, 2);
  }

  exportCSV(year = null) {
    const rows = this.activeItems(year);
    const headers = [
      'id', 'tipo', 'titulo', 'subtitulo', 'universo', 'subtipo_libro',
      'estado_lectura', 'estado_reseña', 'estado_peli', 'estado_contenido',
      'categoria_compra', 'precio_eur', 'tienda', 'valoracion',
      'fecha_alta', 'fecha_fin', 'fecha_compra', 'año', 'etiquetas', 'notas'
    ];
    const esc = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [headers.join(',')];
    for (const r of rows) {
      lines.push([
        r.id, r.type, r.title, r.subtitle, r.universe, r.bookSubtype,
        r.readingStatus, r.reviewStatus, r.movieStatus, r.contentStatus,
        r.purchaseCategory, r.price ?? '', r.store, r.rating || '',
        r.dateAdded, r.dateFinished, r.purchaseDate, r.year,
        (r.tags || []).join('; '), r.notes
      ].map(esc).join(','));
    }
    return '\uFEFF' + lines.join('\r\n');
  }
}

export const store = new CantinaStore();
