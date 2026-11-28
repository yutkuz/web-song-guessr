import songs from '@/data/songs.json';

export type SongDifficulty = 'easy' | 'medium' | 'hard';

export interface SongCatalogItem {
  title: string;
  artist: string;
  year: number;
  genre: string;
  difficulty: SongDifficulty;
}

export const SONG_CATALOG = songs as SongCatalogItem[];
