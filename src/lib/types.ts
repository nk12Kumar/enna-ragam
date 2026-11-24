export interface Raga {
  id: string;
  name: string;
  aliases: string[];
  tradition: 'Carnatic' | 'Hindustani' | string;
  category: 'melakarta' | 'janya' | string;
  melakartaNumber: number | null;
  melakartaCandidates: number[];
  arohanaText: string;
  avarohanaText: string;
  arohana: number[];
  avarohana: number[];
  scaleDetail: string[];
  type: string;
  timeOfDay: string;
  vadi: string;
  samvadi: string;
  similar: string;
  thaat: string;
  intro: string;
  source: string;
  popular: boolean;
  songCount: number;
  filmSongCount: number;
}

export interface RagaDetail extends Raga {
  parent: { id: string; name: string } | null;
  derived: { id: string; name: string; song_count: number }[];
  sameScale: { id: string; name: string; arohana: number[] }[];
  songs: Song[];
}

export interface Tala {
  id: string;
  name: string;
  commonName: string;
  tala: string;
  jati: string;
  laghuAksharas: number;
  angas: number[];
  beats: number;
  angasText: string;
  note: string;
  popular: boolean;
  system?: 'sapta' | 'chapu' | string;
  source: string;
  songCount?: number;
}

export interface Song {
  id: number;
  title: string;
  kind: 'classical' | 'film' | string;
  composer: string;
  ragaId: string | null;
  ragaName: string;
  talaId: string | null;
  talaName: string;
  language: string;
  film: string;
  year: string;
  singer: string;
  source: string;
  provenance: string;
}

export interface SongDetail extends Song {
  raga: Raga | null;
  tala: Tala | null;
}

export interface Identification {
  id: number;
  createdAt: string;
  title: string;
  artist: string;
  album: string;
  songId: number | null;
  ragaId: string | null;
  ragaName: string | null;
  talaId: string | null;
  confidence: number | null;
  method: string;
  provider: string;
}

export interface Enrichment {
  song: { id: number; title: string; kind: string; composer: string; film: string; year: string; singer: string; language: string; source: string } | null;
  raga: { id: string; name: string; tradition: string } | null;
  tala: { id: string; name: string } | null;
  candidates: { songId: number; title: string; composer: string; ragaId: string | null; ragaName: string | null; talaName: string | null; score: number; film: string }[];
  confidence: number;
  method: string;
}

export interface RecognitionResult {
  ok?: boolean;
  code?: string;
  provider?: string;
  matched?: boolean;
  demo?: boolean;
  title?: string;
  artist?: string;
  album?: string;
  artwork?: string;
  releaseDate?: string;
  songLink?: string;
  links?: { spotify?: string; appleMusic?: string };
  error?: string;
  enrichment?: Enrichment | null;
  message?: string;
  note?: string;
  configured?: boolean;
}

export interface Stats {
  generatedAt?: string;
  ragas: number;
  melakarta?: number;
  janya?: number;
  talas: number;
  songs: number;
  classicalSongs?: number;
  filmSongs?: number;
  linkedSongs?: number;
  sources?: string[];
  byComposer?: { composer: string; n: number }[];
  byLanguage?: { language: string; n: number }[];
}

export interface RagaFilters {
  q?: string;
  tradition?: string;
  category?: string;
  scope?: 'popular' | 'all';
  limit?: number;
  offset?: number;
}
