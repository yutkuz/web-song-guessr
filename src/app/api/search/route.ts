import { NextRequest, NextResponse } from 'next/server';
import { SONG_CATALOG } from '@/constants/songs';
import {
  deduplicateTracks,
  isValidPreview,
  normalizeText,
  parseProviderParam,
  searchWithProviders,
} from '@/lib/musicProviders';

// Tahmin havuzu yalnızca Türkçe müzik sanatçılarından oluşur.
const EXTRA_TURKISH_ARTISTS = [
  'Tarkan', 'Sezen Aksu', 'Barış Manço', 'Cem Karaca', 'Athena', 'Mor ve Ötesi',
  'Duman', 'Teoman', 'Şebnem Ferah', 'Mabel Matiz', 'Kenan Doğulu', 'Sertab Erener',
  'Hadise', 'Gülşen', 'Demet Akalın', 'Edis', 'Simge', 'Yalın', 'Buray', 'Emre Aydın',
  'Murat Boz', 'Oğuzhan Koç', 'Sıla', 'Bengü', 'Hande Yener', 'Ajda Pekkan',
  'Nilüfer', 'İbrahim Tatlıses', 'Müslüm Gürses', 'Yıldız Tilbe',
  'Derya Uluğ', 'Ebru Yaşar', 'Sibel Can', 'Serdar Ortaç', 'Murat Dalkılıç',
  'Mustafa Ceceli', 'Gökhan Türkmen', 'İrem Derici', 'Aleyna Tilki', 'Melike Şahin',
  'Semicenk', 'Reynmen', 'Burak Bulut', 'Kubilay Karça', 'BLOK3', 'Lvbel C5',
  'Motive', 'Uzi', 'Ezhel', 'Ceza', 'Sagopa Kajmer', 'Gazapizm', 'Ben Fero',
  'Kaan Boşnak', 'Can Bonomo', 'Manga', 'Pinhani', 'Yüzyüzeyken Konuşuruz',
  'Adamlar', 'Büyük Ev Ablukada', 'Kalben', 'Melek Mosso', 'Merve Özbey',
  'Tuğba Yurt', 'Zakkum', 'İlyas Yalçıntaş', 'Funda Arar', 'Feridun Düzağaç',
  'Orhan Gencebay', 'Erol Evgin', 'Metin Özülkü', 'Selda Bağcan',
  'Yonca Evcimik', 'MFÖ', 'Haluk Levent', 'Candan Erçetin', 'Kahtalı Mıçe',
  'Emrah Karaduman', 'Aşık Veysel', 'Musa Eroğlu',
];

const ALLOWED_ARTISTS = new Set<string>([
  ...EXTRA_TURKISH_ARTISTS.map(normalizeText),
  ...SONG_CATALOG.flatMap((song) =>
    song.artist
      .split(/\s*\/\s*|\s+ft\.\s+/i)
      .map((part) => normalizeText(part))
      .filter(Boolean),
  ),
]);

const isTurkishArtist = (artistName: string): boolean => {
  const normalized = normalizeText(artistName);
  if (ALLOWED_ARTISTS.has(normalized)) return true;
  const primary = normalizeText(artistName.split(/[,/&]|ft\.?/i)[0] || artistName);
  return ALLOWED_ARTISTS.has(primary);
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
      (item) => isValidPreview(item.previewUrl) && isTurkishArtist(item.artist),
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
