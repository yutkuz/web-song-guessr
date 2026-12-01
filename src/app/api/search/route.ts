import { NextRequest, NextResponse } from 'next/server';
import { isAllowedArtist } from '@/constants/artists';
import {
  deduplicateTracks,
  isValidPreview,
  normalizeText,
  parseProviderParam,
  searchWithProviders,
} from '@/lib/musicProviders';

const matchesQueryInTitleOrArtist = (query: string, title: string, artist: string): boolean => {
  const tokens = normalizeText(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return false;
  const haystack = normalizeText(`${title} ${artist}`);
  return tokens.every((token) => haystack.includes(token));
};

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const query = searchParams.get('q')?.trim();
    const providerParam = searchParams.get('provider');
    const preferredProvider = parseProviderParam(providerParam);

    if (providerParam && !preferredProvider) {
      return NextResponse.json(
        { error: 'Geçersiz sağlayıcı. apple, itunes veya deezer kullanın.' },
        { status: 400 },
      );
    }

    if (!query) {
      return NextResponse.json(
        { error: 'Arama sorgusu gerekli' },
        { status: 400 },
      );
    }

    const rawTracks = await searchWithProviders(query, preferredProvider, 25);
    const filtered = rawTracks.filter(
      (item) =>
        isValidPreview(item.previewUrl) &&
        isAllowedArtist(item.artist) &&
        matchesQueryInTitleOrArtist(query, item.title, item.artist),
    );
    const tracks = deduplicateTracks(filtered).slice(0, 15);

    return NextResponse.json(tracks);
  } catch (error) {
    console.error('Search API error:', error);
    return NextResponse.json(
      { error: 'Müzik servisine bağlanılamadı' },
      { status: 502 },
    );
  }
}
