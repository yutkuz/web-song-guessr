import { NextRequest, NextResponse } from 'next/server';
import { Track } from '@/types';
import { SONG_CATALOG } from '@/constants/songs';
import {
  isValidPreview,
  parseProviderParam,
  resolveSongWithProviders,
} from '@/lib/musicProviders';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const count = Number(request.nextUrl.searchParams.get('count'));
    const difficultyParam = request.nextUrl.searchParams.get('difficulty');
    const difficultyFilter = difficultyParam === 'easy' || difficultyParam === 'hard' ? difficultyParam : null;
    const providerParam = request.nextUrl.searchParams.get('provider');
    const preferredProvider = parseProviderParam(providerParam);

    if (providerParam && !preferredProvider) {
      return NextResponse.json(
        { error: 'Geçersiz sağlayıcı. apple, itunes veya deezer kullanın.' },
        { status: 400 },
      );
    }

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
        const track = await resolveSongWithProviders(item.title, item.artist, preferredProvider);
        if (!track.id || !track.title || !track.artist || !isValidPreview(track.previewUrl)) continue;
        responseTracks.push({ ...track, difficulty: item.difficulty, catalogIndex: index });
      } catch {
        // Sağlayıcılarda karşılığı veya geçerli önizlemesi olmayan katalog parçasını atla.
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
