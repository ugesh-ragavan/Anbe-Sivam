import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Disc3,
  ExternalLink,
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  Minimize2,
  Move,
  Music,
  Play,
  Search,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from 'lucide-react';
import type { MusicQueueTrack } from '../types';

export type MusicPlayerProvider = 'youtube' | 'spotify' | 'preview';

export interface SpotifyWindowSession {
  open: boolean;
  loading: boolean;
  query: string;
  kind: 'track' | 'playlist' | 'album' | 'artist' | 'episode' | 'show';
  provider: MusicPlayerProvider;
  found: boolean;
  title: string;
  artist?: string | null;
  thumbnailUrl: string | null;
  embedUrl: string | null;
  youtubeEmbedUrl?: string | null;
  spotifyEmbedUrl?: string | null;
  previewAudioUrl?: string | null;
  tracks?: MusicQueueTrack[];
  queueIndex?: number;
  vibeBucket?: 'comfort' | 'uplift' | 'focus';
  canonicalUrl: string;
  spotifySearchUrl: string;
  youtubeSearchUrl: string;
  fallbackUsed?: boolean;
  fallbackNote?: string | null;
  error?: string | null;
}

interface SpotifyFloatingWindowProps {
  session: SpotifyWindowSession | null;
  onClose: () => void;
  onSearch: (
    query: string,
    kind?: 'track' | 'playlist' | 'album' | 'artist',
    provider?: 'youtube' | 'spotify' | 'auto'
  ) => void;
  onNextTrack?: () => void;
  onPrevTrack?: () => void;
  onSelectQueueIndex?: (idx: number) => void;
  comfortSuggestion?: string | null;
}

type DockCorner = 'bottom-right' | 'top-right' | 'bottom-left';

const QUICK_MIXES: Array<{ label: string; query: string }> = [
  { label: 'Comfort Melodies', query: 'Late night Ilaiyaraaja soothing melodies' },
  { label: 'Focus Beats', query: 'Lofi instrumental focus chill beats' },
  { label: 'Gym Hype', query: 'Upbeat gym workout Tamil hits' },
];

export const SpotifyFloatingWindow: React.FC<SpotifyFloatingWindowProps> = ({
  session,
  onClose,
  onSearch,
  onNextTrack,
  onPrevTrack,
  onSelectQueueIndex,
  comfortSuggestion,
}) => {
  const [minimized, setMinimized] = useState(false);
  const [dock, setDock] = useState<DockCorner>('bottom-right');
  const [inputQuery, setInputQuery] = useState('');
  const [queueOpen, setQueueOpen] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const endedHandledUrlRef = useRef<string>('');
  const onNextTrackRef = useRef(onNextTrack);
  onNextTrackRef.current = onNextTrack;

  useEffect(() => {
    if (session?.query) {
      setInputQuery(session.query);
    }
  }, [session?.query]);

  useEffect(() => {
    if (session?.open) {
      setMinimized(false);
    }
  }, [session?.open, session?.embedUrl, session?.previewAudioUrl]);

  const activeProvider: MusicPlayerProvider = session?.provider || 'youtube';
  const isSpotifyActive =
    activeProvider === 'spotify' &&
    Boolean(session?.spotifyEmbedUrl || session?.embedUrl?.includes('spotify.com'));
  const rawYoutubeUrl =
    session?.youtubeEmbedUrl || (activeProvider === 'youtube' ? session?.embedUrl : null);

  const activeYoutubeUrl = useMemo(() => {
    if (!rawYoutubeUrl) return null;
    try {
      const url = new URL(rawYoutubeUrl);
      if (!url.searchParams.has('enablejsapi')) {
        url.searchParams.set('enablejsapi', '1');
      }
      if (typeof window !== 'undefined' && !url.searchParams.has('origin')) {
        url.searchParams.set('origin', window.location.origin);
      }
      return url.toString();
    } catch {
      return rawYoutubeUrl;
    }
  }, [rawYoutubeUrl]);

  const activeSpotifyUrl =
    session?.spotifyEmbedUrl || (activeProvider === 'spotify' ? session?.embedUrl : null);

  const queueTracks = session?.tracks || [];
  const queueIndex = typeof session?.queueIndex === 'number' ? session.queueIndex : 0;
  const hasQueue = !isSpotifyActive && queueTracks.length > 1;

  // Listen to YouTube IFrame JS API events to auto-advance cleanly when a track ends
  useEffect(() => {
    endedHandledUrlRef.current = '';
    if (!session?.open || isSpotifyActive || !activeYoutubeUrl) return;

    const handleMessage = (event: MessageEvent) => {
      if (
        !event.origin.includes('youtube.com') &&
        !event.origin.includes('youtube-nocookie.com')
      ) {
        return;
      }
      let payload: unknown = event.data;
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      if (!payload || typeof payload !== 'object') return;
      const msg = payload as {
        event?: string;
        info?: number | { playerState?: number };
      };
      const ended =
        (msg.event === 'onStateChange' && msg.info === 0) ||
        (msg.event === 'infoDelivery' &&
          typeof msg.info === 'object' &&
          msg.info !== null &&
          msg.info.playerState === 0);

      if (ended && endedHandledUrlRef.current !== activeYoutubeUrl) {
        endedHandledUrlRef.current = activeYoutubeUrl;
        onNextTrackRef.current?.();
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [session?.open, isSpotifyActive, activeYoutubeUrl]);

  if (!session || !session.open) return null;

  const dockClass =
    dock === 'top-right'
      ? 'top-16 left-3 right-3 sm:left-auto sm:right-5 sm:top-20'
      : dock === 'bottom-left'
      ? 'bottom-20 left-3 right-3 sm:right-auto sm:left-5 sm:bottom-6'
      : 'bottom-20 left-3 right-3 sm:left-auto sm:right-5 sm:bottom-6';

  const cycleDock = () => {
    setDock((prev) =>
      prev === 'bottom-right' ? 'top-right' : prev === 'top-right' ? 'bottom-left' : 'bottom-right'
    );
  };

  const isMultiTrackEmbed =
    isSpotifyActive &&
    (session.kind === 'playlist' || session.kind === 'album' || session.kind === 'artist');

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = inputQuery.trim();
    if (!q) return;
    onSearch(q, 'track', activeProvider === 'spotify' ? 'spotify' : 'youtube');
  };

  const handleSwitchProvider = (target: 'youtube' | 'spotify') => {
    const q = (inputQuery || session.query).trim();
    if (!q) return;
    onSearch(q, session.kind === 'episode' || session.kind === 'show' ? 'track' : session.kind, target);
  };

  const registerYoutubeListener = () => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'listening', id: 'anbu-dj', channel: 'widget' }),
        'https://www.youtube.com'
      );
    } catch {
      // ignore cross-origin postMessage restrictions
    }
  };

  return (
    <aside
      aria-label="Floating DJ Music Player"
      className={`fixed z-50 transition-all duration-200 ${dockClass} ${
        minimized ? 'sm:w-[300px]' : 'sm:w-[388px]'
      }`}
    >
      <div
        className={`rounded-2xl border bg-[#121212] text-white shadow-2xl overflow-hidden ${
          isSpotifyActive ? 'border-[#1DB954]/40' : 'border-rose-500/40'
        }`}
      >
        {/* Header Bar */}
        <div
          className={`flex items-center justify-between gap-2 px-3 py-2.5 border-b border-white/10 ${
            isSpotifyActive
              ? 'bg-gradient-to-r from-[#181818] via-[#1a241d] to-[#181818]'
              : 'bg-gradient-to-r from-[#181818] via-[#261618] to-[#181818]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
                isSpotifyActive ? 'bg-[#1DB954] text-[#121212]' : 'bg-rose-500 text-white'
              }`}
            >
              {session.loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isSpotifyActive ? (
                <Disc3 className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider ${
                    isSpotifyActive ? 'text-[#1DB954]' : 'text-rose-400'
                  }`}
                >
                  {isSpotifyActive
                    ? 'Spotify'
                    : activeProvider === 'preview'
                    ? 'Quick Preview'
                    : 'Anbu DJ'}
                </span>
                {hasQueue ? (
                  <span className="text-[10px] text-white/60 tabular-nums">
                    {queueIndex + 1}/{queueTracks.length}
                  </span>
                ) : session.kind ? (
                  <span className="text-[10px] text-white/50 capitalize">{session.kind}</span>
                ) : null}
              </div>
              <p className="truncate text-xs font-semibold text-white">
                {session.loading ? `Building DJ mix for "${session.query}"...` : session.title || session.query}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={cycleDock}
              title="Move floating window corner"
              aria-label="Move floating window corner"
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <Move className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setMinimized((m) => !m)}
              title={minimized ? 'Expand music player' : 'Minimize music player'}
              aria-label={minimized ? 'Expand music player' : 'Minimize music player'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              {minimized ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Close music player"
              aria-label="Close music player"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/60 hover:bg-rose-500/20 hover:text-rose-300 transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Body (kept mounted when minimized so playback never drops) */}
        <div className={minimized ? 'hidden' : 'p-2.5 space-y-2.5'}>
          {/* Search / Paste Link Bar */}
          <form onSubmit={handleSubmitSearch} className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/40" />
              <input
                type="text"
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                placeholder="Song, mood mix, YouTube URL, or Spotify..."
                className="w-full min-h-[38px] rounded-xl bg-white/10 border border-white/10 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder:text-white/40 focus:outline-none focus:border-white/30"
              />
            </div>
            <button
              type="submit"
              disabled={session.loading || !inputQuery.trim()}
              className={`shrink-0 min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs font-bold disabled:opacity-50 transition cursor-pointer ${
                isSpotifyActive
                  ? 'bg-[#1DB954] text-[#121212] hover:bg-[#1ed760]'
                  : 'bg-rose-500 text-white hover:bg-rose-400'
              }`}
            >
              Play
            </button>
          </form>

          {/* Provider Switcher */}
          <div className="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              disabled={session.loading}
              onClick={() => handleSwitchProvider('youtube')}
              className={`flex-1 min-h-[34px] rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer border ${
                !isSpotifyActive
                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                  : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/10'
              }`}
            >
              YouTube DJ Queue
            </button>
            <button
              type="button"
              disabled={session.loading}
              onClick={() => handleSwitchProvider('spotify')}
              className={`flex-1 min-h-[34px] rounded-lg px-2.5 py-1 font-semibold transition cursor-pointer border ${
                isSpotifyActive
                  ? 'bg-[#1DB954]/20 border-[#1DB954]/60 text-[#1DB954]'
                  : 'bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/10'
              }`}
            >
              Spotify
            </button>
          </div>

          {/* Quick Mood Mix Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {comfortSuggestion ? (
              <button
                type="button"
                disabled={session.loading}
                onClick={() => onSearch(comfortSuggestion, 'track', 'youtube')}
                title={`Play your comfort song: ${comfortSuggestion}`}
                className="inline-flex items-center gap-1 shrink-0 min-h-[30px] rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 px-2 py-1 text-[11px] font-semibold text-rose-200 transition cursor-pointer"
              >
                <Heart className="h-3 w-3 shrink-0" />
                <span className="max-w-[125px] truncate">{comfortSuggestion}</span>
              </button>
            ) : null}
            {QUICK_MIXES.map((mix) => (
              <button
                key={mix.label}
                type="button"
                disabled={session.loading}
                onClick={() => onSearch(mix.query, 'track', 'youtube')}
                className="shrink-0 min-h-[30px] rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/75 hover:text-white transition cursor-pointer"
              >
                {mix.label}
              </button>
            ))}
          </div>

          {/* Player Surface */}
          {session.loading ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-8 px-4 text-center">
              <Loader2
                className={`h-6 w-6 animate-spin ${isSpotifyActive ? 'text-[#1DB954]' : 'text-rose-400'}`}
              />
              <p className="text-xs font-medium text-white/80">
                Curating tracks for “{session.query}”...
              </p>
            </div>
          ) : isSpotifyActive && activeSpotifyUrl ? (
            <div className="rounded-xl overflow-hidden bg-black/40 border border-white/10">
              <iframe
                key={activeSpotifyUrl}
                title={`Spotify player for ${session.title}`}
                src={activeSpotifyUrl}
                width="100%"
                height={isMultiTrackEmbed ? 320 : 152}
                className="border-0 block"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                loading="lazy"
              />
            </div>
          ) : activeYoutubeUrl ? (
            <div className="space-y-1.5">
              <div className="rounded-xl overflow-hidden bg-black border border-white/10">
                <iframe
                  ref={iframeRef}
                  key={activeYoutubeUrl}
                  title={`YouTube player for ${session.title}`}
                  src={activeYoutubeUrl}
                  onLoad={registerYoutubeListener}
                  width="100%"
                  height={196}
                  className="border-0 block"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
              {session.fallbackNote ? (
                <p className="text-[10px] text-amber-300/85 px-0.5 leading-snug">
                  {session.fallbackNote}
                </p>
              ) : null}
            </div>
          ) : session.previewAudioUrl ? (
            <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2.5">
              <div className="flex items-center gap-2.5">
                {session.thumbnailUrl ? (
                  <img
                    src={session.thumbnailUrl}
                    alt={session.title}
                    className="h-11 w-11 rounded-lg object-cover shrink-0 border border-white/10"
                  />
                ) : (
                  <div className="h-11 w-11 rounded-lg bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0">
                    <Volume2 className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-white">{session.title}</p>
                  {session.artist ? (
                    <p className="truncate text-[11px] text-white/60">{session.artist}</p>
                  ) : null}
                </div>
              </div>
              <audio
                key={session.previewAudioUrl}
                controls
                autoPlay
                src={session.previewAudioUrl}
                className="w-full h-9"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-white/5 p-3.5 text-center space-y-2.5">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-rose-500/15 text-rose-300">
                <Music className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-white">
                  Couldn’t auto-embed “{session.query}” right now
                </p>
                <p className="text-[11px] text-white/65 leading-relaxed">
                  {session.error ||
                    'Try searching with movie/artist name or paste a direct YouTube / Spotify link above.'}
                </p>
              </div>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <a
                  href={session.youtubeSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400 transition"
                >
                  <span>YouTube</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
                <a
                  href={session.spotifySearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl bg-[#1DB954] px-3 py-1.5 text-xs font-bold text-[#121212] hover:bg-[#1ed760] transition"
                >
                  <span>Spotify</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}

          {/* DJ Transport & Queue Drawer */}
          {hasQueue && !session.loading ? (
            <div className="rounded-xl border border-white/10 bg-white/5 overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={onPrevTrack}
                    disabled={queueTracks.length <= 1}
                    aria-label="Previous track in queue"
                    title="Previous track"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-35 transition cursor-pointer"
                  >
                    <SkipBack className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onNextTrack}
                    disabled={queueTracks.length <= 1}
                    aria-label="Next track in queue"
                    title="Next track"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-35 transition cursor-pointer"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setQueueOpen((prev) => !prev)}
                  aria-expanded={queueOpen}
                  className="flex-1 min-w-0 min-h-[32px] flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] font-semibold text-white/80 hover:bg-white/10 transition cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <ListMusic className="h-3.5 w-3.5 text-rose-400 shrink-0" />
                    <span className="truncate">
                      DJ Queue · Track {queueIndex + 1} of {queueTracks.length}
                    </span>
                  </span>
                  {queueOpen ? (
                    <ChevronUp className="h-3.5 w-3.5 shrink-0 text-white/60" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-white/60" />
                  )}
                </button>
              </div>

              {queueOpen && (
                <ul className="max-h-40 overflow-y-auto divide-y divide-white/10 border-t border-white/10">
                  {queueTracks.map((track, idx) => {
                    const isCurrent = idx === queueIndex;
                    return (
                      <li key={track.videoId}>
                        <button
                          type="button"
                          onClick={() => onSelectQueueIndex?.(idx)}
                          className={`w-full flex items-center gap-2 px-2.5 py-2 text-left transition cursor-pointer ${
                            isCurrent
                              ? 'bg-rose-500/20 text-white'
                              : 'hover:bg-white/10 text-white/75'
                          }`}
                        >
                          <span className="w-4 text-[10px] font-bold text-white/45 tabular-nums shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-semibold">{track.title}</p>
                            {track.artist ? (
                              <p className="truncate text-[10px] text-white/50">{track.artist}</p>
                            ) : null}
                          </div>
                          {isCurrent ? (
                            <span className="text-[10px] font-bold text-rose-300 shrink-0">
                              Playing
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}

          {/* Footer info & external links */}
          <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] text-white/50">
            <span className="truncate">
              {isSpotifyActive
                ? '30s preview · Full track with Spotify login'
                : activeProvider === 'preview'
                ? 'Instant 30s audio preview'
                : hasQueue
                ? 'Auto-advances through DJ queue'
                : 'Full song stream via YouTube'}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={session.canonicalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1 font-semibold hover:underline ${
                  isSpotifyActive ? 'text-[#1DB954]' : 'text-rose-400'
                }`}
              >
                <span>Open App</span>
                <ExternalLink className="h-2.5 w-2.5" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
