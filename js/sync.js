// Motor de sincronización opcional con Supabase (Auth + Postgres RLS + Storage de portadas)
import { store, uuid } from './store.js';

const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const COVER_BUCKET = 'cantina-covers';

class CloudSync {
  constructor() {
    this.client = null;
    this.user = null;
    this.status = 'local'; // local | syncing | synced | error
    this.lastError = '';
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.listeners.forEach((fn) => fn(this));
  }

  isConfigured() {
    return Boolean(store.settings.supabaseUrl?.trim() && store.settings.supabaseAnonKey?.trim());
  }

  async ensureClient() {
    if (!this.isConfigured()) {
      this.client = null;
      this.user = null;
      this.status = 'local';
      this.emit();
      return null;
    }

    if (this.client) return this.client;

    try {
      const mod = await import(SUPABASE_CDN);
      this.client = mod.createClient(
        store.settings.supabaseUrl.trim(),
        store.settings.supabaseAnonKey.trim(),
        {
          auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
          }
        }
      );

      const { data } = await this.client.auth.getUser();
      this.user = data?.user || null;

      this.client.auth.onAuthStateChange((_event, session) => {
        this.user = session?.user || null;
        this.status = this.user ? 'synced' : 'local';
        this.emit();
      });

      this.emit();
      return this.client;
    } catch (err) {
      this.status = 'error';
      this.lastError = 'No se pudo cargar Supabase (revisa conexión o URL).';
      this.emit();
      throw err;
    }
  }

  resetClient() {
    this.client = null;
    this.user = null;
    this.status = 'local';
    this.lastError = '';
    this.emit();
  }

  async signUp(email, password) {
    const sb = await this.ensureClient();
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) throw error;
    this.user = data.user || null;
    this.emit();
    return data;
  }

  async signIn(email, password) {
    const sb = await this.ensureClient();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    this.user = data.user || null;
    await this.syncAll();
    return data;
  }

  async signInMagicLink(email) {
    const sb = await this.ensureClient();
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await sb.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo }
    });
    if (error) throw error;
  }

  async signOut() {
    if (this.client) {
      await this.client.auth.signOut();
    }
    this.user = null;
    this.status = 'local';
    this.emit();
  }

  // Upload image file to Supabase Storage if logged in; otherwise return compressed data URL
  async uploadCoverImage(file) {
    const compressedDataUrl = await compressImageToDataUrl(file, 720, 0.8);

    if (!this.user || !this.client) {
      return { url: compressedDataUrl, source: 'upload', storage: 'local' };
    }

    try {
      const blob = await dataUrlToBlob(compressedDataUrl);
      const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
      const path = `${this.user.id}/${uuid()}.${ext}`;
      const { error } = await this.client.storage.from(COVER_BUCKET).upload(path, blob, {
        contentType: blob.type,
        upsert: true
      });
      if (error) throw error;

      const { data } = this.client.storage.from(COVER_BUCKET).getPublicUrl(path);
      if (data?.publicUrl) {
        return { url: data.publicUrl, source: 'upload', storage: 'supabase' };
      }
      return { url: compressedDataUrl, source: 'upload', storage: 'local' };
    } catch {
      // Graceful fallback to embedded compressed cover if Storage bucket isn't ready
      return { url: compressedDataUrl, source: 'upload', storage: 'local' };
    }
  }

  async syncAll() {
    if (!this.isConfigured()) {
      this.status = 'local';
      this.emit();
      return { ok: false, reason: 'No configurado' };
    }

    const sb = await this.ensureClient();
    const { data: userData } = await sb.auth.getUser();
    if (!userData?.user) {
      this.status = 'local';
      this.emit();
      return { ok: false, reason: 'Sin sesión iniciada' };
    }
    this.user = userData.user;
    this.status = 'syncing';
    this.lastError = '';
    this.emit();

    try {
      // 1. Pull remote items & guests
      const [itemsRes, guestsRes] = await Promise.all([
        sb.from('cantina_items').select('*').eq('user_id', this.user.id),
        sb.from('cantina_guests').select('*').eq('user_id', this.user.id)
      ]);

      if (itemsRes.error) throw itemsRes.error;
      if (guestsRes.error) throw guestsRes.error;

      const remoteItems = (itemsRes.data || []).map((row) => ({
        ...(row.data || {}),
        id: row.id,
        type: row.type,
        title: row.title,
        deleted: Boolean(row.deleted),
        updatedAt: row.updated_at
      }));

      const remoteGuests = (guestsRes.data || []).map((row) => ({
        ...(row.data || {}),
        id: row.id,
        name: row.name,
        deleted: Boolean(row.deleted),
        updatedAt: row.updated_at
      }));

      // 2. Last-Write-Wins merge locally
      await store.mergeRemoteData(remoteItems, remoteGuests, 'merge');

      // 3. Push merged state back up (upsert in small chunks)
      const itemsToPush = store.items.map((i) => ({
        id: i.id,
        user_id: this.user.id,
        type: i.type,
        title: i.title || 'Sin título',
        data: i,
        deleted: Boolean(i.deleted),
        updated_at: i.updatedAt || new Date().toISOString()
      }));

      const guestsToPush = store.guests.map((g) => ({
        id: g.id,
        user_id: this.user.id,
        name: g.name || 'Sin nombre',
        data: g,
        deleted: Boolean(g.deleted),
        updated_at: g.updatedAt || new Date().toISOString()
      }));

      for (let i = 0; i < itemsToPush.length; i += 50) {
        const chunk = itemsToPush.slice(i, i + 50);
        const { error } = await sb.from('cantina_items').upsert(chunk, { onConflict: 'id' });
        if (error) throw error;
      }

      for (let i = 0; i < guestsToPush.length; i += 50) {
        const chunk = guestsToPush.slice(i, i + 50);
        const { error } = await sb.from('cantina_guests').upsert(chunk, { onConflict: 'id' });
        if (error) throw error;
      }

      const now = new Date().toISOString();
      store.saveSettings({ lastSyncedAt: now });
      this.status = 'synced';
      this.emit();
      return { ok: true, count: store.activeItems().length };
    } catch (err) {
      this.status = 'error';
      this.lastError = err?.message || 'Error al sincronizar';
      this.emit();
      return { ok: false, reason: this.lastError };
    }
  }
}

export function compressImageToDataUrl(file, maxWidth = 720, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        try {
          const webp = canvas.toDataURL('image/webp', quality);
          if (webp.startsWith('data:image/webp')) {
            resolve(webp);
            return;
          }
        } catch {
          // fallback jpeg
        }
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Imagen no válida'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Error leyendo archivo'));
    reader.readAsDataURL(file);
  });
}

async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

export const cloudSync = new CloudSync();
