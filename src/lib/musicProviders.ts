import crypto from 'node:crypto';
import { MusicProvider, Track } from '@/types';

const PROVIDER_ORDER: readonly MusicProvider[] = ['apple', 'itunes', 'deezer'];
const REQUEST_TIMEOUT_MS = 5000;

export const isValidPreview = (value?: string): value is string =>
  Boolean(value && /^https?:\/\//i.test(value.trim()));

export const normalizeText = (value: string): string =>
  value
    .toLocaleLowerCase('tr-TR')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9çğıöşü ]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const stripEditionTags = (title: string): string =>
  title
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/-\s*(remaster(ed)?|live|canlı|akustik|acoustic|deluxe|single|versiyon|version|remix|edit).*$/i, '')
    .trim();

/**
 * Aynı sanatçı ve şarkı adına sahip albüm/derleme tekrarlarını tekilleştirir.
 */
export function deduplicateTracks(tracks: Track[]): Track[] {
  const seen = new Map<string, number>();
  const unique: Track[] = [];

  for (const track of tracks) {
    const artistKey = normalizeText(track.artist.split(/[,/&]|ft\.?/i)[0] || track.artist);
    const titleKey = normalizeText(stripEditionTags(track.title)) || normalizeText(track.title);
    const key = `${artistKey}::${titleKey}`;
    const existingIndex = seen.get(key);
    if (existingIndex === undefined) {
      seen.set(key, unique.length);
      unique.push(track);
    } else if (/[(\[]/.test(unique[existingIndex].title) && !/[(\[]/.test(track.title)) {
      unique[existingIndex] = track;
    }
  }

  return unique;
}

const buildTrack = (params: {
  id: number;
  title: string;
  artist: string;
  album: string;
  cover: string;
  previewUrl: string;
  provider: MusicProvider;
}): Track => ({
  id: params.id,
  title: params.title,
  artist: params.artist,
  album: params.album,
  albumCover: params.cover,
  cover: params.cover,
  previewUrl: params.previewUrl,
  provider: params.provider,
});

const toNumericId = (rawId: string | number): number => {
  if (typeof rawId === 'number' && Number.isFinite(rawId)) return rawId;
  const parsed = Number(rawId);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  let hash = 0;
  const str = String(rawId);
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) || 1;
};

// ---------------------------------------------------------------------------
// 1. Apple Music API (JWT + Config)
// ---------------------------------------------------------------------------
let cachedAppleToken: { token: string; expiresAt: number } | null = null;

const base64UrlEncode = (input: Buffer | string): string =>
  Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

function getAppleMusicToken(): string | null {
  const teamId = process.env.APPLE_MUSIC_TEAM_ID?.trim();
  const keyId = process.env.APPLE_MUSIC_KEY_ID?.trim();
  const rawPrivateKey = process.env.APPLE_MUSIC_PRIVATE_KEY?.trim();

  if (!teamId || !keyId || !rawPrivateKey) return null;

  const now = Math.floor(Date.now() / 1000);
  if (cachedAppleToken && cachedAppleToken.expiresAt > now + 60) {
    return cachedAppleToken.token;
  }

  try {
    const privateKey = rawPrivateKey.replace(/\\n/g, '\n');
    const exp = now + 60 * 60 * 12; // 12 saat
    const header = base64UrlEncode(JSON.stringify({ alg: 'ES256', kid: keyId }));
    const payload = base64UrlEncode(JSON.stringify({ iss: teamId, iat: now, exp }));
    const signingInput = `${header}.${payload}`;
    const signature = crypto.sign('sha256', Buffer.from(signingInput), {
      key: privateKey,
      dsaEncoding: 'ieee-p1363',
    });
    const token = `${signingInput}.${base64UrlEncode(signature)}`;
    cachedAppleToken = { token, expiresAt: exp };
    return token;
  } catch (err) {
    console.warn('Apple Music JWT oluşturulamadı:', err);
    return null;
  }
}

interface AppleMusicSong {
  id: string;
  attributes?: {
    name?: string;
    artistName?: string;
    albumName?: string;
    artwork?: { url?: string };
    previews?: { url?: string }[];
  };
}

interface AppleMusicResponse {
  results?: {
    songs?: {
      data?: AppleMusicSong[];
    };
  };
}

async function fetchAppleMusic(query: string, limit = 15): Promise<Track[]> {
  const token = getAppleMusicToken();
  if (!token) throw new Error('Apple Music API yapılandırılmamış');

  const storefront = process.env.APPLE_MUSIC_STOREFRONT?.trim() || 'tr';
  const url = `https://api.music.apple.com/v1/catalog/${encodeURIComponent(storefront)}/search?term=${encodeURIComponent(query)}&types=songs&limit=${limit}`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) throw new Error(`Apple Music HTTP ${response.status}`);
  const data: AppleMusicResponse = await response.json();
  const songs = data.results?.songs?.data ?? [];

  return songs
    .map((item) => {
      const attrs = item.attributes;
      const previewUrl = attrs?.previews?.[0]?.url;
      if (!attrs?.name || !attrs?.artistName || !isValidPreview(previewUrl)) return null;
      const cover = attrs.artwork?.url
        ? attrs.artwork.url.replace('{w}', '300').replace('{h}', '300')
        : '';
      return buildTrack({
        id: toNumericId(item.id),
        title: attrs.name,
        artist: attrs.artistName,
        album: attrs.albumName || '',
        cover,
        previewUrl,
        provider: 'apple',
      });
    })
    .filter((t): t is Track => t !== null);
}

// ---------------------------------------------------------------------------
// 2. iTunes Search API (TTL Cache)
// ---------------------------------------------------------------------------
const ITUNES_CACHE_TTL_MS = 10 * 60 * 1000; // 10 dakika
const ITUNES_CACHE_MAX_SIZE = 300;
const itunesCache = new Map<string, { tracks: Track[]; expiresAt: number }>();

interface ITunesItem {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  previewUrl?: string;
}

interface ITunesResponse {
  results?: ITunesItem[];
}

async function fetchITunes(query: string, limit = 20): Promise<Track[]> {
  const cacheKey = `${query.toLocaleLowerCase('tr-TR')}::${limit}`;
  const cached = itunesCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.tracks;
  }

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&country=TR&limit=${limit}`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) throw new Error(`iTunes HTTP ${response.status}`);
  const data: ITunesResponse = await response.json();
  const items = Array.isArray(data.results) ? data.results : [];

  const tracks = items
    .map((item) => {
      if (!item.trackId || !item.trackName || !item.artistName || !isValidPreview(item.previewUrl)) {
        return null;
      }
      const rawCover = item.artworkUrl100 || item.artworkUrl60 || '';
      const cover = rawCover.replace(/100x100bb|60x60bb/, '300x300bb');
      return buildTrack({
        id: item.trackId,
        title: item.trackName,
        artist: item.artistName,
        album: item.collectionName || '',
        cover,
        previewUrl: item.previewUrl,
        provider: 'itunes',
      });
    })
    .filter((t): t is Track => t !== null);

  if (itunesCache.size >= ITUNES_CACHE_MAX_SIZE) {
    const oldestKey = itunesCache.keys().next().value;
    if (oldestKey) itunesCache.delete(oldestKey);
  }
  itunesCache.set(cacheKey, { tracks, expiresAt: Date.now() + ITUNES_CACHE_TTL_MS });

  return tracks;
}

// ---------------------------------------------------------------------------
// 3. Deezer API
// ---------------------------------------------------------------------------
interface DeezerTrackItem {
  id: number;
  title: string;
  title_short?: string;
  preview?: string;
  artist?: { name?: string };
  album?: { title?: string; cover?: string; cover_medium?: string };
}

interface DeezerSearchResponse {
  data?: DeezerTrackItem[];
  error?: unknown;
}

async function fetchDeezer(query: string, limit = 20): Promise<Track[]> {
  const url = `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=${limit}`;
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) throw new Error(`Deezer HTTP ${response.status}`);
  const data: DeezerSearchResponse = await response.json();
  if (data.error || !Array.isArray(data.data)) {
    throw new Error('Deezer geçersiz yanıt döndürdü');
  }

  return data.data
    .map((item) => {
      if (!item.id || !item.artist?.name || !isValidPreview(item.preview)) return null;
      const cover = item.album?.cover_medium || item.album?.cover || '';
      return buildTrack({
        id: item.id,
        title: item.title_short || item.title,
        artist: item.artist.name,
        album: item.album?.title || '',
        cover,
        previewUrl: item.preview,
        provider: 'deezer',
      });
    })
    .filter((t): t is Track => t !== null);
}

// ---------------------------------------------------------------------------
// Unified Multi-Provider Dispatcher
// ---------------------------------------------------------------------------
export function parseProviderParam(value: string | null): MusicProvider | null {
  if (value === 'apple' || value === 'itunes' || value === 'deezer') return value;
  return null;
}

async function queryProvider(provider: MusicProvider, query: string, limit: number): Promise<Track[]> {
  switch (provider) {
    case 'apple':
      return fetchAppleMusic(query, limit);
    case 'itunes':
      return fetchITunes(query, limit);
    case 'deezer':
      return fetchDeezer(query, limit);
  }
}

/**
 * Arama sorgusunu sağlayıcılarda sırayla çalıştırır.
 * `preferredProvider` verilmişse sadece o sağlayıcıyı dener.
 */
export async function searchWithProviders(
  query: string,
  preferredProvider: MusicProvider | null = null,
  limit = 25,
): Promise<Track[]> {
  const providers = preferredProvider ? [preferredProvider] : PROVIDER_ORDER;
  let lastError: unknown = null;

  for (const provider of providers) {
    try {
      const results = await queryProvider(provider, query, limit);
      if (results.length > 0) {
        return results;
      }
    } catch (err) {
      lastError = err;
    }
  }

  if (preferredProvider && lastError) {
    throw lastError;
  }
  return [];
}

/**
 * Katalogdaki belirli bir şarkı + sanatçıyı sağlayıcılarda sırayla çözer.
 */
export async function resolveSongWithProviders(
  title: string,
  artist: string,
  preferredProvider: MusicProvider | null = null,
): Promise<Track> {
  const providers = preferredProvider ? [preferredProvider] : PROVIDER_ORDER;
  const wantedTitle = normalizeText(title);
  const wantedArtist = normalizeText(artist.split(' / ')[0].replace(' ft.', ''));
  const query = `${title} ${artist}`;

  for (const provider of providers) {
    try {
      const candidates = await queryProvider(provider, query, 10);
      const match = candidates.find(
        (item) =>
          isValidPreview(item.previewUrl) &&
          normalizeText(item.title).includes(wantedTitle) &&
          normalizeText(item.artist).includes(wantedArtist),
      );
      if (match) {
        return buildTrack({
          id: match.id,
          title,
          artist,
          album: match.album,
          cover: match.cover || match.albumCover,
          previewUrl: match.previewUrl,
          provider,
        });
      }
    } catch {
      // Sıradaki sağlayıcıya düş
    }
  }

  throw new Error('Doğrulanmış şarkı önizlemesi bulunamadı');
}
