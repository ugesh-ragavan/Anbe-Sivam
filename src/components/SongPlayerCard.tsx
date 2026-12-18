import React, { useState } from 'react';
import { Heart, ListMusic, Music2, Play, RotateCcw, SkipForward, Square, X } from 'lucide-react';
import { ANBU_FAVORITE_SONGS, type ActiveSongSession, type AnbuSong } from '../services/anbuSongs';

interface SongPlayerCardProps {
  session: ActiveSongSession;
  userFavoriteSongs: string[];
  onStop: () => void;
  onReplay: () => void;
  onNextFav: () => void;
  onToggleUserFavorite: (title: string) => void;
  onPickSong: (song: AnbuSong | { title: string; language: 'ta' | 'en' | 'tanglish' }) => void;
  onPlayFullSongOnYouTube?: (title: string) => void;
}

export const SongPlayerCard: React.FC<SongPlayerCardProps> = ({
  session,
  userFavoriteSongs,
  onStop,
  onReplay,
  onNextFav,
  onToggleUserFavorite,
  onPickSong,
  onPlayFullSongOnYouTube,
}) => {
  const [showSongbook, setShowSongbook] = useState(false);
  const [langFilter, setLangFilter] = useState<'all' | 'ta' | 'en'>('all');

  const isSavedFav =
    session.isUserFavorite ||
    userFavoriteSongs.some((s) => s.toLowerCase().trim() === session.title.toLowerCase().trim());

  const filteredAnbuSongs = ANBU_FAVORITE_SONGS.filter((s) => {
    if (langFilter === 'ta') return s.language === 'ta' || s.language === 'tanglish';
    if (langFilter === 'en') return s.language === 'en';
    return true;
  });

  const langBadge =
    session.language === 'en' ? 'English' : session.language === 'tanglish' ? 'Tanglish' : 'Tamil';

  return (
    <div className="mx-auto w-full max-w-[380px] sm:max-w-[430px] max-h-[68vh] flex flex-col overflow-hidden rounded-2xl border border-rose-200/80 bg-white/95 p-3 sm:p-3.5 shadow-xl backdrop-blur-md">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-white shadow-sm">
            <Music2 className={`h-4 w-4 ${session.status === 'playing' ? 'animate-pulse' : ''}`} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] font-bold uppercase tracking-wider text-rose-600">
                {session.status === 'loading'
                  ? 'Warming up vocals...'
                  : session.status === 'playing'
                  ? 'Anbu Singing'
                  : 'Song Complete'}
              </span>
              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                {langBadge}
              </span>
              {session.isAnbuFavorite && (
                <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                  Anbu’s Fav
                </span>
              )}
            </div>
            <p className="truncate text-sm font-bold text-slate-900">{session.title}</p>
            {session.artist && (
              <p className="truncate text-[11px] text-slate-500">{session.artist}</p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onStop}
          aria-label="Close song player"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Animated Equalizer + Lyrics */}
      {!showSongbook ? (
        <div className="mt-2.5 flex-1 min-h-0 overflow-y-auto rounded-xl bg-gradient-to-br from-rose-50/70 via-white to-amber-50/70 border border-rose-100/80 px-3 py-2.5">
          {session.status === 'playing' && (
            <div className="mb-2 flex items-end gap-1 h-3.5" aria-hidden="true">
              {[
                'h-2',
                'h-3',
                'h-3.5',
                'h-2.5',
                'h-3.5',
                'h-2',
              ].map((heightCls, bar) => (
                <span
                  key={bar}
                  className={`w-1 ${heightCls} rounded-full bg-gradient-to-t from-rose-500 to-amber-400 animate-pulse`}
                />
              ))}
              <span className="ml-1.5 text-[10px] font-semibold text-rose-500">
                Thinking in tune · Singing live
              </span>
            </div>
          )}
          <p className="whitespace-pre-line text-xs sm:text-[13px] leading-relaxed font-medium text-slate-800">
            {session.lyrics}
          </p>
        </div>
      ) : (
        /* Shared Songbook Drawer: User's Favs + Anbu's Favs */
        <div className="mt-2.5 flex-1 min-h-0 overflow-y-auto rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-700">Anbu & Your Songbook</span>
            <div className="flex items-center gap-1">
              {(['all', 'ta', 'en'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setLangFilter(tab)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                    langFilter === tab
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab === 'ta' ? 'Tamil' : 'English'}
                </button>
              ))}
            </div>
          </div>

          {userFavoriteSongs.length > 0 && (
            <div>
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-rose-600">
                Your Saved Favorites ({userFavoriteSongs.length})
              </p>
              <div className="grid grid-cols-1 gap-1">
                {userFavoriteSongs.map((favTitle) => (
                  <button
                    key={favTitle}
                    type="button"
                    onClick={() => {
                      setShowSongbook(false);
                      const builtIn = ANBU_FAVORITE_SONGS.find(
                        (s) => s.title.toLowerCase() === favTitle.toLowerCase()
                      );
                      if (builtIn) {
                        onPickSong(builtIn);
                      } else {
                        onPickSong({
                          title: favTitle,
                          language: /[\u0B80-\u0BFF]/.test(favTitle) ? 'ta' : 'en',
                        });
                      }
                    }}
                    className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-left text-xs font-semibold text-slate-800 border border-rose-100 hover:border-rose-300 hover:bg-rose-50/50 transition"
                  >
                    <span className="truncate">♥ {favTitle}</span>
                    <span className="text-[10px] font-semibold text-rose-600 shrink-0 ml-2">Sing</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-amber-700">
              Anbu’s Favorite Playlist ({filteredAnbuSongs.length})
            </p>
            <div className="grid grid-cols-1 gap-1">
              {filteredAnbuSongs.map((song) => (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => {
                    setShowSongbook(false);
                    onPickSong(song);
                  }}
                  className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-left border border-slate-200/80 hover:border-amber-300 hover:bg-amber-50/40 transition"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-800">{song.title}</p>
                    <p className="truncate text-[10px] text-slate-500">{song.artist}</p>
                  </div>
                  <span className="ml-2 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {song.language === 'en' ? 'EN' : 'Tamil'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Action Controls */}
      <div className="mt-2.5 flex items-center justify-between gap-1.5 flex-wrap">
        <div className="flex items-center gap-1.5">
          {session.status === 'playing' ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800 transition"
            >
              <Square className="h-3 w-3 fill-current" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              onClick={onReplay}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-700 transition"
            >
              <RotateCcw className="h-3 w-3" />
              Sing again
            </button>
          )}
          <button
            type="button"
            onClick={onNextFav}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <SkipForward className="h-3 w-3" />
            Next fav
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {onPlayFullSongOnYouTube && (
            <button
              type="button"
              onClick={() =>
                onPlayFullSongOnYouTube(
                  session.artist && session.artist !== 'Requested Song' && session.artist !== 'Preparing song...'
                    ? `${session.title} ${session.artist}`
                    : session.title
                )
              }
              title="Play original full song via YouTube floating player"
              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" />
              YouTube Full
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleUserFavorite(session.title)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
              isSavedFav
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-rose-50 hover:text-rose-600'
            }`}
          >
            <Heart className={`h-3 w-3 ${isSavedFav ? 'fill-rose-500 text-rose-500' : ''}`} />
            {isSavedFav ? 'Saved' : 'Save fav'}
          </button>
          <button
            type="button"
            onClick={() => setShowSongbook((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
              showSongbook
                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ListMusic className="h-3 w-3" />
            Playlist
          </button>
        </div>
      </div>
    </div>
  );
};
