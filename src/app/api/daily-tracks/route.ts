import { NextRequest, NextResponse } from 'next/server';
import { Track } from '@/types';
import { SONG_CATALOG } from '@/constants/songs';

export const dynamic = 'force-dynamic';

interface DeezerTrackItem {
  id: number;
  title: string;
  title_short?: string;
  preview?: string;
  artist?: { name?: string };
  album?: { title?: string; cover?: string; cover_medium?: string };
}

interface DeezerSearchResponse { data?: DeezerTrackItem[]; error?: unknown; }

const normalize = (value: string) =>
  value.toLocaleLowerCase('tr-TR').replace(/[’']/g, '').replace(/[^a-z0-9çğıöşü ]/gi, ' ').replace(/\s+/g, ' ').trim();

const isValidPreview = (value?: string): value is string => Boolean(value && /^https?:\/\//i.test(value));

async function resolveSong(title: string, artist: string): Promise<Track> {
  const query = encodeURIComponent(`${title} ${artist}`);
  const response = await fetch(`https://api.deezer.com/search?q=${query}&limit=10`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Deezer HTTP ${response.status}`);
  const data: DeezerSearchResponse = await response.json();
  const wantedTitle = normalize(title);
  const wantedArtist = normalize(artist.split(' / ')[0].replace(' ft.', ''));
  const match = (data.data ?? []).find((item) =>
    isValidPreview(item.preview) && normalize(item.title).includes(wantedTitle) && normalize(item.artist?.name || '').includes(wantedArtist)
  );
  if (!match?.preview || !match.artist?.name || !match.album) throw new Error('Doğrulanmış şarkı önizlemesi bulunamadı');
  return {
    id: match.id,
    title,
    artist,
    album: match.album?.title || '',
    albumCover: match.album?.cover_medium || match.album?.cover || '',
    previewUrl: match.preview,
    difficulty: undefined,
  };
}

export async function GET(request: NextRequest) {
  try {
    const count = Number(request.nextUrl.searchParams.get('count'));
    const difficultyParam = request.nextUrl.searchParams.get('difficulty');
    const difficultyFilter = difficultyParam === 'easy' || difficultyParam === 'hard' ? difficultyParam : null;
    const excludedIndexes = new Set(
      (request.nextUrl.searchParams.get('exclude') || '')
        .split(',')
        .map(Number)
        .filter((index) => Number.isInteger(index) && index >= 0),
    );
    const availableIndexes = [...SONG_CATALOG.keys()].filter((index) => {
      if (excludedIndexes.has(index)) return false;
      if (difficultyFilter && SONG_CATALOG[index].difficulty !== difficultyFilter) return false;
      return true;
    });
    if (availableIndexes.length === 0) throw new Error('Kullanılabilir şarkı kalmadı');

    // Her istekte bağımsız bir şarkı seçilir. `exclude`, aynı oyun içindeki
    // önceki seçimlerin tekrar dönmesini engeller.
    const shuffledIndexes = availableIndexes.sort(() => Math.random() - 0.5);
    const targetCount = count === 5 ? 5 : 1;
    const responseTracks: (Track & { catalogIndex: number })[] = [];
    for (const index of shuffledIndexes) {
      if (responseTracks.length >= targetCount) break;
      const item = SONG_CATALOG[index];
      try {
        const track = await resolveSong(item.title, item.artist);
        if (!track.id || !track.title || !track.artist || !isValidPreview(track.previewUrl)) continue;
        responseTracks.push({ ...track, difficulty: item.difficulty, catalogIndex: index });
      } catch {
        // Deezer'da karşılığı veya geçerli önizlemesi olmayan katalog parçasını atla.
      }
    }
    if (responseTracks.length < targetCount) throw new Error('Yeterli doğrulanmış şarkı bulunamadı');
    return NextResponse.json(count === 5 ? responseTracks : responseTracks[0], {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Katalog şarkısı alınamadı:', error);
    return NextResponse.json({ error: 'Şarkı şu anda yüklenemiyor. Lütfen tekrar deneyin.' }, { status: 502 });
  }
}
