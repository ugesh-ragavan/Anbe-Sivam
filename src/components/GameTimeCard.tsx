import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Clapperboard,
  Gamepad2,
  Grid3X3,
  Hand,
  Lightbulb,
  RotateCcw,
  Scissors,
  Send,
  Sparkles,
  Trophy,
  Type as TypeIcon,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AssistantState,
  AvatarEmoteType,
  AvatarEmotion,
  GameTimePresetId,
} from '../types';
import { gameSoundFx } from '../services/gameSoundFx';

export interface GamePresenceUpdate {
  emotion?: AvatarEmotion;
  assistantState?: AssistantState;
  statusDetail?: string;
}

export interface GameTimeCardProps {
  selectedGame: GameTimePresetId | null;
  customGameName?: string;
  voiceEnabled?: boolean;
  onSelectGame: (gameId: GameTimePresetId | null, customName?: string) => void;
  onStartCustomChatGame: (gameName: string) => void;
  onTriggerEmote: (emote: AvatarEmoteType) => void;
  onSpeakShortReaction?: (line: string) => void;
  onGamePresenceChange?: (presence: GamePresenceUpdate) => void;
  onClose: () => void;
}

type RpsMove = 'stone' | 'paper' | 'scissors';

const PRESET_GAMES: Array<{
  id: Exclude<GameTimePresetId, 'custom'>;
  name: string;
  tag: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'rps',
    name: 'Stone · Paper · Scissors',
    tag: '3-2-1 Live',
    description: 'Countdown duel with Anbu gestures',
    icon: Hand,
  },
  {
    id: 'xo',
    name: 'X / O',
    tag: 'Mind Duel',
    description: 'Outsmart Anbu on the 3×3 board',
    icon: Grid3X3,
  },
  {
    id: 'charades',
    name: 'Dumb Charades',
    tag: 'Mime & Guess',
    description: 'Anbu acts out Tamil & world hits',
    icon: Users,
  },
  {
    id: 'guess_movie',
    name: 'Guess the Movie',
    tag: '3 Clues',
    description: 'Cinema quiz with playful banter',
    icon: Clapperboard,
  },
  {
    id: 'find_word',
    name: 'Find a Word',
    tag: 'Chain & Scramble',
    description: 'Word rally & unscramble duel',
    icon: TypeIcon,
  },
];

// ── Playful, non-repetitive Anbu banter pools (think, laugh, tease, motivate) ──

function pickLine(pool: string[], lastLine?: string): string {
  const candidates = pool.filter((l) => l !== lastLine);
  const src = candidates.length > 0 ? candidates : pool;
  return src[Math.floor(Math.random() * src.length)];
}

const THINKING_LINES = [
  'Mmm... wait a second, let me think...',
  'Ummm... hold on, are you setting a trap?!',
  'Mmm... okay, scanning your sneaky plan...',
  'Ummm... wait wait, don’t rush me!',
  'Hmm... if I go there, will you catch me?',
];

const XO_BLOCK_TEASES = [
  'Haha! Blocked!! Thought I wouldn’t spot that?',
  'Hehe, sneaky move — DENIED! Your turn!',
  'Ooh nice try! Anbu’s eyes are wide open today!',
];

const XO_NORMAL_MOVES = [
  'Alright, right there! Let’s see your next trick.',
  'Mmm, going here! Beat that if you can, hehe.',
  'Your turn! Show me your grandmaster move.',
];

const XO_USER_WIN_LINES = [
  'Ayyo!! You trapped me! High-five, champ!',
  'Whoa, smooth move! Haha okay, you totally got me!',
  'Boom!! Brilliant play — rematch right now, I want payback!',
];

const XO_ANBU_WIN_LINES = [
  'Hahaha! Sneaky win for Anbu! Come on, rematch?',
  'Hehe gotcha!! Don’t look at me like that — go again!',
  'Haha three in a row! Shake it off, next round is yours!',
];

const RPS_WIN_LINES = [
  'Ayyo! You read my mind!! High-five!',
  'Whoa, sharp reflexes! Haha okay, I’m locking in now!',
  'Nice shot!! You got me clean — ready for the next round?',
];

const RPS_LOSE_LINES = [
  'Hahaha! Gotcha! Too easy — come on, bounce back!',
  'Hehe boom! Anbu takes this one! Redeem yourself!',
  'Haha didn’t see THAT coming, did ya? Hit me again!',
];

const RPS_DRAW_LINES = [
  'Haha wait — same move?! Best-friend telepathy! Shoot again!',
  'Hehe jinx!! Great minds think alike — go again!',
  'Whoa, mirror match! Let’s break the tie!',
];

const MOTIVATE_MISS_LINES = [
  'Haha close-ish! Trust your gut — try one more or grab a hint!',
  'Ooh almost! Don’t worry, you’ve totally got this one!',
  'Hehe not quite! Take a wild guess or peek at the next clue!',
];

const WORD_THINK_LINES = [
  'Ummm... a word starting with',
  'Mmm... wait a sec, starting with',
  'Hold on... brain loading a word for',
];

// ── 1. X / O (Tic-Tac-Toe) ──

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkXoWinner(board: Array<'X' | 'O' | null>): {
  winner: 'X' | 'O' | 'draw' | null;
  line: number[];
} {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: [] };
  }
  return { winner: null, line: [] };
}

function pickAnbuXoMove(board: Array<'X' | 'O' | null>): { idx: number; wasBlock: boolean } {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (empty.length === 0) return { idx: -1, wasBlock: false };

  // 1. Take winning move if available
  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'O';
    if (checkXoWinner(copy).winner === 'O') return { idx, wasBlock: false };
  }

  // 2. Block user's immediate win (85% of the time so Anbu is sharp yet fun to outsmart!)
  if (Math.random() < 0.85) {
    for (const idx of empty) {
      const copy = [...board];
      copy[idx] = 'X';
      if (checkXoWinner(copy).winner === 'X') return { idx, wasBlock: true };
    }
  }

  // 3. Prefer center or corners with playful variety
  if (board[4] === null && Math.random() < 0.7) return { idx: 4, wasBlock: false };
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0 && Math.random() < 0.7) {
    return { idx: corners[Math.floor(Math.random() * corners.length)], wasBlock: false };
  }
  return { idx: empty[Math.floor(Math.random() * empty.length)], wasBlock: false };
}

// ── 2. Dumb Charades & Guess the Movie Libraries (Tamil + Indian + Global) ──

interface CharadesItem {
  answer: string;
  aliases: string[];
  category: 'Tamil Movie' | 'Indian / Global Movie' | 'Action / Phrase';
  clues: [string, string, string];
}

const CHARADES_DECK: CharadesItem[] = [
  {
    answer: 'Vikram',
    aliases: ['vikram'],
    category: 'Tamil Movie',
    clues: [
      '🎭 🦅 🔫 👶 — Masked eagle agent protecting a baby!',
      '🕶️ 🔥 💥 — "Once upon a time there lived a ghost..."',
      '🎬 Kamal Haasan · Fahadh · Vijay Sethupathi · LCU!',
    ],
  },
  {
    answer: 'Ghilli',
    aliases: ['ghilli', 'gilli'],
    category: 'Tamil Movie',
    clues: [
      '🏃‍♂️ 🏟️ 🏃‍♀️ 🚗 — Kabaddi player rescues a runaway girl!',
      '🔥 🎵 🕺 — "Appadi Podu" + Madurai lighthouse chase!',
      '🎬 Vijay · Trisha · Prakash Raj ("Chellam!")',
    ],
  },
  {
    answer: 'Enthiran',
    aliases: ['enthiran', 'robot', 'chitti'],
    category: 'Tamil Movie',
    clues: [
      '🤖 ⚡ ❤️ 🔬 — Genius scientist builds a robot that falls in love!',
      '🔴 😈 🦾 — Speed 1 Terahertz, Memory 1 Zettabyte!',
      '🎬 Rajinikanth as Vaseegaran & Chitti!',
    ],
  },
  {
    answer: '96',
    aliases: ['96', 'ninety six'],
    category: 'Tamil Movie',
    clues: [
      '📸 🏫 💛 🌧️ — High school sweethearts reunite after 22 years!',
      '🎵 🌙 ✈️ — One unforgettable night of memories in Chennai!',
      '🎬 Vijay Sethupathi (Ram) & Trisha (Jaanu)!',
    ],
  },
  {
    answer: 'Baasha',
    aliases: ['baasha', 'basha'],
    category: 'Tamil Movie',
    clues: [
      '🛺 🕶️ 🔥 👑 — Humble auto driver hides a legendary Mumbai past!',
      '☝️ ⚡ — "Naan oru thadava sonna, nooru thadava sonna maadhiri!"',
      '🎬 Superstar Rajinikanth iconic gangster classic!',
    ],
  },
  {
    answer: 'Leo',
    aliases: ['leo'],
    category: 'Tamil Movie',
    clues: [
      '☕ 🏔️ 🦁 🍫 — Quiet cafe owner in Himachal with a fiery past!',
      '🐺 🔫 🔥 — "Bloody Sweet!" chocolate + hyena fight!',
      '🎬 Vijay · Lokesh Kanagaraj · Parthiban / Leo Das!',
    ],
  },
  {
    answer: '3 Idiots',
    aliases: ['3 idiots', 'three idiots'],
    category: 'Indian / Global Movie',
    clues: [
      '🎓 🎒 😂 💡 — Three engineering college buddies chasing true passion!',
      '✋ ❤️ — "Aal Izz Well!" + Virus the strict principal!',
      '🎬 Aamir Khan (Rancho), Madhavan & Sharman Joshi!',
    ],
  },
  {
    answer: 'Bahubali',
    aliases: ['bahubali', 'baahubali'],
    category: 'Indian / Global Movie',
    clues: [
      '👑 ⚔️ 🌊 🗿 — Baby carried across a roaring river grows up to lift a giant Lingam!',
      '❓ 🗡️ — "Why did Kattappa kill him?!"',
      '🎬 Prabhas · Rajamouli · Mahishmati Kingdom!',
    ],
  },
  {
    answer: 'Inception',
    aliases: ['inception'],
    category: 'Indian / Global Movie',
    clues: [
      '😴 🌀 🏙️ ⏱️ — Planting an idea inside a dream inside a dream!',
      '🎡 ⏳ — A spinning metal top decides what is real!',
      '🎬 Leonardo DiCaprio · Christopher Nolan!',
    ],
  },
  {
    answer: 'Spider-Man',
    aliases: ['spiderman', 'spider man', 'spider-man'],
    category: 'Indian / Global Movie',
    clues: [
      '🕷️ 🕸️ 🏙️ 🦸‍♂️ — Bitten by a radioactive spider, swings between skyscrapers!',
      '⚡ 💬 — "With great power comes great responsibility!"',
      '🎬 Peter Parker in red-and-blue suit!',
    ],
  },
  {
    answer: 'Titanic',
    aliases: ['titanic'],
    category: 'Indian / Global Movie',
    clues: [
      '🚢 🧊 🎻 ❤️ — Doomed luxury ship hits an iceberg in the Atlantic!',
      '👐 🌊 — "I am the king of the world!" arms wide on the bow!',
      '🎬 Jack & Rose!',
    ],
  },
  {
    answer: 'Brushing Teeth',
    aliases: ['brushing teeth', 'brush teeth', 'brushing'],
    category: 'Action / Phrase',
    clues: [
      '🪥 🫧 😁 ⏰ — Morning mirror ritual with minty foam!',
      '↔️ 💧 🪞 — Scrubbing left-right for 2 minutes before rinsing!',
      '💡 Two words: B _ _ _ _ _ _  T _ _ _ _',
    ],
  },
];

interface MovieQuizItem {
  answer: string;
  aliases: string[];
  industry: string;
  clues: [string, string, string];
}

const MOVIE_QUIZ_DECK: MovieQuizItem[] = [
  {
    answer: 'Kaithi',
    aliases: ['kaithi'],
    industry: 'Tamil',
    clues: [
      'One single night, a giant truck, and a bucket of biryani.',
      'An ex-convict just wants to meet his daughter for the first time, but gets roped into saving poisoned cops.',
      'Karthi plays Dilli, directed by Lokesh Kanagaraj with zero songs!',
    ],
  },
  {
    answer: 'Sivaji',
    aliases: ['sivaji', 'sivaji the boss'],
    industry: 'Tamil',
    clues: [
      'An NRI software architect returns to India to build free hospitals and colleges.',
      'Corrupt politicians wipe him out to a single 1-rupee coin — then he flips the game as MGR-style Boss.',
      'Rajinikanth & Shriya, music by A.R. Rahman ("Balleilakka" / "Athiradee").',
    ],
  },
  {
    answer: 'Master',
    aliases: ['master'],
    industry: 'Tamil',
    clues: [
      'A rebellious, laid-back college professor gets sent to teach at a juvenile detention home.',
      'He clashes head-on with a ruthless gangster named Bhavani.',
      'Vijay plays JD and Vijay Sethupathi plays Bhavani ("Vaathi Coming"!).',
    ],
  },
  {
    answer: 'Ponniyin Selvan',
    aliases: ['ponniyin selvan', 'ps1', 'ps2', 'ps'],
    industry: 'Tamil',
    clues: [
      'A grand Chola empire political thriller filled with spies, ships, and royal secrets.',
      'A charming messenger named Vandiyathevan rides across the kingdom delivering secret scrolls.',
      'Directed by Mani Ratnam, based on Kalki’s epic novel with Vikram, Karthi & Aishwarya Rai.',
    ],
  },
  {
    answer: 'RRR',
    aliases: ['rrr'],
    industry: 'Indian',
    clues: [
      'Fire meets Water in 1920s British India — two legendary revolutionaries become best friends without knowing each other’s mission.',
      'Features a wild bridge rescue, a tiger leap, and an Oscar-winning dance face-off.',
      'Ram Charan & Jr NTR dancing to "Naatu Naatu"!',
    ],
  },
  {
    answer: 'Interstellar',
    aliases: ['interstellar'],
    industry: 'Hollywood',
    clues: [
      'Dust storms are ruining Earth’s crops, and a former pilot discovers secret NASA coordinates in his daughter’s bookshelf.',
      'One hour on a giant wave planet costs seven years back on Earth.',
      'Matthew McConaughey, Hans Zimmer’s iconic organ score, directed by Christopher Nolan.',
    ],
  },
  {
    answer: 'Dangal',
    aliases: ['dangal'],
    industry: 'Indian',
    clues: [
      'A former wrestler trains his daughters at 5 AM in a Haryana village to win gold for India.',
      '"Mhaari chhoriyaan chhoron se kam hain ke?"',
      'Aamir Khan plays Mahavir Singh Phogat.',
    ],
  },
  {
    answer: 'Vikram Vedha',
    aliases: ['vikram vedha'],
    industry: 'Tamil',
    clues: [
      'A righteous encounter cop keeps hunting a clever gangster who voluntarily surrenders and tells him moral riddles.',
      '"Oru kadha sollattuma sir?" — every story flips who is truly good or evil.',
      'Madhavan plays Vikram and Vijay Sethupathi plays Vedha.',
    ],
  },
];

// ── 3. Find a Word (Word Chain Dictionary & Word Scramble Deck) ──

const WORD_CHAIN_BANK: Record<string, string[]> = {
  a: ['apple', 'anchor', 'aurora', 'atlas', 'adventure', 'almond'],
  b: ['breeze', 'bridge', 'beacon', 'bamboo', 'blossom', 'banana'],
  c: ['candle', 'compass', 'cloud', 'citrus', 'courage', 'cinema'],
  d: ['dolphin', 'dream', 'diamond', 'desert', 'dawn', 'dance'],
  e: ['ember', 'echo', 'elephant', 'emerald', 'energy', 'eagle'],
  f: ['forest', 'flame', 'feather', 'falcon', 'friend', 'fountain'],
  g: ['garden', 'galaxy', 'guitar', 'glacier', 'golden', 'grace'],
  h: ['harbor', 'horizon', 'honey', 'harmony', 'heart', 'hero'],
  i: ['island', 'indigo', 'ignite', 'ivory', 'idea', 'icon'],
  j: ['jasmine', 'journey', 'jungle', 'jewel', 'joyful', 'jazz'],
  k: ['kindle', 'kingdom', 'kite', 'koala', 'kayak', 'karma'],
  l: ['lantern', 'lotus', 'legend', 'lagoon', 'lemon', 'lyric'],
  m: ['mango', 'melody', 'meadow', 'mirror', 'mountain', 'magic'],
  n: ['nebula', 'nectar', 'nature', 'north', 'noble', 'noodle'],
  o: ['ocean', 'orchid', 'orbit', 'olive', 'oasis', 'oracle'],
  p: ['pebble', 'planet', 'phoenix', 'petal', 'puzzle', 'pearl'],
  q: ['quartz', 'quest', 'quiet', 'quiver', 'queen', 'quasar'],
  r: ['river', 'rhythm', 'rainbow', 'ripple', 'rocket', 'ruby'],
  s: ['sunrise', 'spark', 'silver', 'summit', 'story', 'star'],
  t: ['temple', 'thunder', 'tiger', 'tulip', 'treasure', 'tempo'],
  u: ['umbrella', 'universe', 'uplift', 'urban', 'unity', 'utopia'],
  v: ['valley', 'velvet', 'voyage', 'vibrant', 'violin', 'victory'],
  w: ['whisper', 'wave', 'wonder', 'willow', 'warmth', 'wizard'],
  x: ['xylophone', 'xenon', 'xylem'],
  y: ['yellow', 'yonder', 'yogurt', 'youth', 'yacht'],
  z: ['zephyr', 'zenith', 'zebra', 'zest', 'zodiac'],
};

const SCRAMBLE_DECK: Array<{ word: string; hint: string }> = [
  { word: 'SUNRISE', hint: 'Golden light that starts every morning' },
  { word: 'COMPASS', hint: 'Tool that always points north' },
  { word: 'MELODY', hint: 'A sweet tune you hum all day' },
  { word: 'COURAGE', hint: 'Doing it even when your knees shake' },
  { word: 'BIRYANI', hint: 'South India’s undisputed royal comfort feast' },
  { word: 'LANTERN', hint: 'Warm glowing lamp you carry in the dark' },
  { word: 'JOURNEY', hint: 'The adventure between start and finish' },
  { word: 'WHISPER', hint: 'Speaking super softly into a friend’s ear' },
  { word: 'HARMONY', hint: 'When everything clicks together smoothly' },
  { word: 'PHOENIX', hint: 'Mythical bird that rises stronger from ashes' },
  { word: 'JASMINE', hint: 'Fragrant white flower iconic in Tamil homes' },
  { word: 'VICTORY', hint: 'That sweet feeling when you pull it off' },
];

function scrambleWord(word: string): string {
  const arr = word.split('');
  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (arr.join('') !== word) return arr.join(' ');
  }
  return arr.reverse().join(' ');
}

function normalizeGuess(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesAnswer(guess: string, answer: string, aliases: string[] = []): boolean {
  const clean = normalizeGuess(guess);
  if (!clean || clean.length < 2) return false;
  const targets = [answer, ...aliases].map(normalizeGuess);
  return targets.some(
    (t) => clean === t || (t.length >= 4 && (clean.includes(t) || t.includes(clean)))
  );
}

const RPS_META: Record<
  RpsMove,
  { label: string; emoji: string; emote: AvatarEmoteType; beats: RpsMove }
> = {
  stone: { label: 'Stone', emoji: '✊', emote: 'rps_stone', beats: 'scissors' },
  paper: { label: 'Paper', emoji: '✋', emote: 'rps_paper', beats: 'stone' },
  scissors: { label: 'Scissors', emoji: '✌️', emote: 'rps_scissors', beats: 'paper' },
};

// ── Main Interactive GameTimeCard Component ──

export const GameTimeCard: React.FC<GameTimeCardProps> = ({
  selectedGame,
  customGameName,
  voiceEnabled = true,
  onSelectGame,
  onStartCustomChatGame,
  onTriggerEmote,
  onSpeakShortReaction,
  onGamePresenceChange,
  onClose,
}) => {
  const [customInput, setCustomInput] = useState(customGameName || '');
  const [banterSoundOn, setBanterSoundOn] = useState<boolean>(voiceEnabled);
  const [anbuBanter, setAnbuBanter] = useState<string>(
    'Ooh Game Time! Pick one and let’s see who really rules today, hehe!'
  );
  const [anbuMoodTag, setAnbuMoodTag] = useState<'ready' | 'thinking' | 'countdown' | 'playful'>(
    'ready'
  );

  // Track all active timeouts so switching games/resetting/closing NEVER leaks timers
  const timersRef = useRef<number[]>([]);
  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      clearAllTimers();
      onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: '' });
    };
  }, [clearAllTimers, onGamePresenceChange]);

  const speakBanter = useCallback(
    (line: string, opts?: { speakAloud?: boolean; moodTag?: 'ready' | 'thinking' | 'countdown' | 'playful' }) => {
      setAnbuBanter(line);
      if (opts?.moodTag) setAnbuMoodTag(opts.moodTag);
      if (opts?.speakAloud && banterSoundOn) {
        onSpeakShortReaction?.(line);
      }
    },
    [banterSoundOn, onSpeakShortReaction]
  );

  // X/O state
  const [xoBoard, setXoBoard] = useState<Array<'X' | 'O' | null>>(Array(9).fill(null));
  const [xoScore, setXoScore] = useState({ you: 0, draws: 0, anbu: 0 });
  const [xoThinking, setXoThinking] = useState(false);
  const [xoLastAnbuCell, setXoLastAnbuCell] = useState<number | null>(null);

  // Charades state
  const [charadesIdx, setCharadesIdx] = useState<number>(() =>
    Math.floor(Math.random() * CHARADES_DECK.length)
  );
  const [charadesHintLevel, setCharadesHintLevel] = useState<number>(0);
  const [charadesGuess, setCharadesGuess] = useState('');
  const [charadesScore, setCharadesScore] = useState(0);
  const [charadesStatus, setCharadesStatus] = useState<'playing' | 'won' | 'revealed'>('playing');
  const [charadesActing, setCharadesActing] = useState(false);

  // Guess the Movie state
  const [movieIdx, setMovieIdx] = useState<number>(() =>
    Math.floor(Math.random() * MOVIE_QUIZ_DECK.length)
  );
  const [movieClueIdx, setMovieClueIdx] = useState<number>(0);
  const [movieGuess, setMovieGuess] = useState('');
  const [movieScore, setMovieScore] = useState(0);
  const [movieStatus, setMovieStatus] = useState<'playing' | 'won' | 'revealed'>('playing');

  // Find a Word state (Chain vs Scramble)
  const [wordMode, setWordMode] = useState<'chain' | 'scramble'>('chain');
  const [chainHistory, setChainHistory] = useState<Array<{ by: 'anbu' | 'you'; word: string }>>([
    { by: 'anbu', word: 'SPARK' },
  ]);
  const [chainInput, setChainInput] = useState('');
  const [chainThinking, setChainThinking] = useState(false);
  const [scrambleIdx, setScrambleIdx] = useState<number>(() =>
    Math.floor(Math.random() * SCRAMBLE_DECK.length)
  );
  const [scrambleInput, setScrambleInput] = useState('');
  const [scrambleScore, setScrambleScore] = useState(0);
  const [scrambleRevealed, setScrambleRevealed] = useState(false);

  // Stone · Paper · Scissors state (with 3-2-1 countdown & avatar gestures!)
  const [rpsScore, setRpsScore] = useState({ you: 0, anbu: 0, draws: 0 });
  const [rpsPhase, setRpsPhase] = useState<'ready' | 'countdown' | 'reveal'>('ready');
  const [rpsCountNum, setRpsCountNum] = useState<3 | 2 | 1 | 'SHOOT!' | null>(null);
  const [rpsPendingUserMove, setRpsPendingUserMove] = useState<RpsMove | null>(null);
  const [rpsLast, setRpsLast] = useState<{
    you: RpsMove;
    anbu: RpsMove;
    result: 'win' | 'lose' | 'draw';
  } | null>(null);

  const scrambledLetters = useMemo(() => {
    const item = SCRAMBLE_DECK[scrambleIdx % SCRAMBLE_DECK.length];
    return scrambleWord(item.word);
  }, [scrambleIdx]);

  const xoCheck = useMemo(() => checkXoWinner(xoBoard), [xoBoard]);

  // Greet & reset timers cleanly whenever the selected game changes
  useEffect(() => {
    clearAllTimers();
    setXoThinking(false);
    setChainThinking(false);
    setCharadesActing(false);
    setRpsPhase('ready');
    setRpsCountNum(null);
    setRpsPendingUserMove(null);

    if (!selectedGame) {
      speakBanter('Game Time!! Pick a quick duel or tell me ANY game you want to play!', {
        moodTag: 'ready',
      });
      onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Game Time' });
      return;
    }

    if (selectedGame === 'rps') {
      speakBanter('Stone, Paper, Scissors! Watch my hand on 3... 2... 1... Pick your move!', {
        speakAloud: true,
        moodTag: 'ready',
      });
      onTriggerEmote('thumbs_up');
      onGamePresenceChange?.({ emotion: 'excited', assistantState: 'idle', statusDetail: 'Stone · Paper · Scissors' });
    } else if (selectedGame === 'xo') {
      speakBanter('Ooh X and O! You go first as X — fair warning, I’m watching for traps, hehe!', {
        speakAloud: true,
        moodTag: 'ready',
      });
      onTriggerEmote('thumbs_up');
      onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Playing X / O' });
    } else if (selectedGame === 'charades') {
      speakBanter('Lights, camera, mime! Look at my clues and guess this one!', {
        speakAloud: true,
        moodTag: 'playful',
      });
      onTriggerEmote('cheer');
      onGamePresenceChange?.({ emotion: 'excited', assistantState: 'idle', statusDetail: 'Dumb Charades' });
    } else if (selectedGame === 'guess_movie') {
      speakBanter('Cinema buff test! Let’s see if you crack Clue 1 without peeking!', {
        speakAloud: true,
        moodTag: 'playful',
      });
      onTriggerEmote('thumbs_up');
      onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Guess the Movie' });
    } else if (selectedGame === 'find_word') {
      speakBanter('Word rally! I started with SPARK — hit me with a word starting with K!', {
        speakAloud: true,
        moodTag: 'ready',
      });
      onTriggerEmote('thumbs_up');
      onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Find a Word' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGame]);

  // ── GAME 1: STONE · PAPER · SCISSORS (3-2-1 Countdown + Avatar Gestures!) ──

  const handleRpsThrow = (userMove: RpsMove) => {
    if (rpsPhase === 'countdown') return;
    clearAllTimers();

    const moves: RpsMove[] = ['stone', 'paper', 'scissors'];
    const anbuMove = moves[Math.floor(Math.random() * 3)];

    setRpsPendingUserMove(userMove);
    setRpsLast(null);
    setRpsPhase('countdown');
    setRpsCountNum(3);

    // Beat 3 (0ms): Start Anbu's 3-pump fist countdown emote + audio beat + spoken countdown
    if (banterSoundOn) {
      gameSoundFx.countdown(3);
      onSpeakShortReaction?.('Three... two... one... shoot!');
    }
    onTriggerEmote('rps_countdown');
    onGamePresenceChange?.({ emotion: 'excited', assistantState: 'idle', statusDetail: '3... 2... 1...' });
    speakBanter('3... Stone... ready?!', { moodTag: 'countdown' });

    // Beat 2 (620ms)
    schedule(() => {
      if (banterSoundOn) gameSoundFx.countdown(2);
      setRpsCountNum(2);
      speakBanter('2... Paper... don’t blink!', { moodTag: 'countdown' });
    }, 620);

    // Beat 1 (1240ms)
    schedule(() => {
      if (banterSoundOn) gameSoundFx.countdown(1);
      setRpsCountNum(1);
      speakBanter('1... Scissors... here it comes!!', { moodTag: 'countdown' });
    }, 1240);

    // SHOOT! (1860ms): Anbu throws Stone / Paper / Scissors directly on his avatar!
    schedule(() => {
      if (banterSoundOn) gameSoundFx.shoot();
      setRpsCountNum('SHOOT!');
      setRpsPhase('reveal');

      let result: 'win' | 'lose' | 'draw' = 'draw';
      if (RPS_META[userMove].beats === anbuMove) {
        result = 'win';
        setRpsScore((s) => ({ ...s, you: s.you + 1 }));
      } else if (userMove !== anbuMove) {
        result = 'lose';
        setRpsScore((s) => ({ ...s, anbu: s.anbu + 1 }));
      } else {
        setRpsScore((s) => ({ ...s, draws: s.draws + 1 }));
      }

      setRpsLast({ you: userMove, anbu: anbuMove, result });

      // Fire Anbu's actual Stone / Paper / Scissors hand gesture on his avatar!
      onTriggerEmote(RPS_META[anbuMove].emote);
      onGamePresenceChange?.({
        emotion: result === 'lose' ? 'excited' : result === 'win' ? 'happy' : 'thinking',
        assistantState: 'idle',
        statusDetail: `Anbu threw ${RPS_META[anbuMove].label}!`,
      });

      const anbuLabel = RPS_META[anbuMove].label;
      if (result === 'win') {
        speakBanter(`I threw ${anbuLabel} — ${pickLine(RPS_WIN_LINES, anbuBanter)}`, {
          moodTag: 'playful',
        });
      } else if (result === 'lose') {
        speakBanter(`I threw ${anbuLabel} — ${pickLine(RPS_LOSE_LINES, anbuBanter)}`, {
          moodTag: 'playful',
        });
      } else {
        speakBanter(`Both ${anbuLabel}!! ${pickLine(RPS_DRAW_LINES, anbuBanter)}`, {
          moodTag: 'playful',
        });
      }

      // Follow-up laugh / cheer / tease beat after hand gesture lands (~1150ms later)
      schedule(() => {
        if (result === 'win') {
          if (banterSoundOn) gameSoundFx.win();
          onTriggerEmote('high_five');
          if (banterSoundOn) {
            onSpeakShortReaction?.(pickLine(RPS_WIN_LINES));
          }
        } else if (result === 'lose') {
          if (banterSoundOn) gameSoundFx.tease();
          onTriggerEmote('laugh');
          if (banterSoundOn) {
            onSpeakShortReaction?.(pickLine(RPS_LOSE_LINES));
          }
        } else {
          if (banterSoundOn) gameSoundFx.nudge();
          onTriggerEmote('laugh');
          if (banterSoundOn) {
            onSpeakShortReaction?.(pickLine(RPS_DRAW_LINES));
          }
        }
      }, 1150);
    }, 1860);
  };

  const resetRpsMatch = () => {
    clearAllTimers();
    setRpsScore({ you: 0, anbu: 0, draws: 0 });
    setRpsLast(null);
    setRpsPhase('ready');
    setRpsCountNum(null);
    setRpsPendingUserMove(null);
    speakBanter('Fresh Best-of-5! Ready when you are — pick Stone, Paper, or Scissors!', {
      moodTag: 'ready',
    });
    onTriggerEmote('thumbs_up');
  };

  // ── GAME 2: X / O (With Authentic "Mmm / Ummm" Thinking Pause & Mind Games) ──

  const handleXoTap = (idx: number) => {
    if (xoBoard[idx] !== null || xoCheck.winner !== null || xoThinking) return;
    if (banterSoundOn) gameSoundFx.tap();

    const next = [...xoBoard];
    next[idx] = 'X';
    setXoBoard(next);
    setXoLastAnbuCell(null);

    const afterUser = checkXoWinner(next);
    if (afterUser.winner === 'X') {
      setXoScore((s) => ({ ...s, you: s.you + 1 }));
      const line = pickLine(XO_USER_WIN_LINES, anbuBanter);
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.win();
      onTriggerEmote('high_five');
      onGamePresenceChange?.({ emotion: 'excited', assistantState: 'idle', statusDetail: 'You won!' });
      return;
    }
    if (afterUser.winner === 'draw') {
      setXoScore((s) => ({ ...s, draws: s.draws + 1 }));
      const line = 'Haha deadlock! Neither of us blinked — rematch?';
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.nudge();
      onTriggerEmote('laugh');
      onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Draw!' });
      return;
    }

    // Authentic Anbu thinking beat ("Mmm... Ummm... wait a sec!")
    setXoThinking(true);
    const thinkLine = pickLine(THINKING_LINES, anbuBanter);
    speakBanter(thinkLine, { moodTag: 'thinking' });
    if (banterSoundOn) gameSoundFx.think();
    onTriggerEmote('thinking');
    onGamePresenceChange?.({ emotion: 'thinking', assistantState: 'thinking', statusDetail: 'Mmm... thinking' });

    const thinkDelayMs = 850 + Math.floor(Math.random() * 420);
    schedule(() => {
      const { idx: anbuIdx, wasBlock } = pickAnbuXoMove(next);
      const boardAfterAnbu = [...next];
      if (anbuIdx >= 0) {
        boardAfterAnbu[anbuIdx] = 'O';
        setXoLastAnbuCell(anbuIdx);
      }
      setXoBoard(boardAfterAnbu);
      setXoThinking(false);

      const afterAnbu = checkXoWinner(boardAfterAnbu);
      if (afterAnbu.winner === 'O') {
        setXoScore((s) => ({ ...s, anbu: s.anbu + 1 }));
        const line = pickLine(XO_ANBU_WIN_LINES, anbuBanter);
        speakBanter(line, { speakAloud: true, moodTag: 'playful' });
        if (banterSoundOn) gameSoundFx.tease();
        onTriggerEmote('laugh');
        onGamePresenceChange?.({ emotion: 'dance', assistantState: 'idle', statusDetail: 'Anbu wins!' });
      } else if (afterAnbu.winner === 'draw') {
        setXoScore((s) => ({ ...s, draws: s.draws + 1 }));
        const line = 'Haha tie game! Two geniuses on one board — go again?';
        speakBanter(line, { speakAloud: true, moodTag: 'playful' });
        if (banterSoundOn) gameSoundFx.nudge();
        onTriggerEmote('laugh');
        onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Draw!' });
      } else if (wasBlock) {
        if (banterSoundOn) gameSoundFx.tease();
        const line = pickLine(XO_BLOCK_TEASES, anbuBanter);
        speakBanter(line, { speakAloud: true, moodTag: 'playful' });
        onTriggerEmote('laugh');
        onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Blocked! Hehe' });
      } else {
        if (banterSoundOn) gameSoundFx.tap();
        const line = pickLine(XO_NORMAL_MOVES, anbuBanter);
        speakBanter(line, { moodTag: 'ready' });
        onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Your move!' });
      }
    }, thinkDelayMs);
  };

  const resetXo = () => {
    clearAllTimers();
    setXoThinking(false);
    setXoLastAnbuCell(null);
    setXoBoard(Array(9).fill(null));
    speakBanter('Fresh board! Go ahead, show me your sneaky opening move!', { moodTag: 'ready' });
    onTriggerEmote('thumbs_up');
    onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Playing X / O' });
  };

  // ── GAME 3: DUMB CHARADES ──

  const handleCharadesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const item = CHARADES_DECK[charadesIdx % CHARADES_DECK.length];
    if (!charadesGuess.trim() || charadesStatus !== 'playing' || charadesActing) return;

    if (matchesAnswer(charadesGuess, item.answer, item.aliases)) {
      setCharadesScore((s) => s + 1);
      setCharadesStatus('won');
      const line = `YESSS!! "${item.answer}"! Haha you nailed my acting in style!`;
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.win();
      onTriggerEmote('cheer');
      onGamePresenceChange?.({ emotion: 'excited', assistantState: 'idle', statusDetail: 'Nailed it!' });
    } else {
      const line = pickLine(MOTIVATE_MISS_LINES, anbuBanter);
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.nudge();
      onTriggerEmote('laugh');
      onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'So close!' });
    }
    setCharadesGuess('');
  };

  const handleCharadesHint = () => {
    const nextLevel = Math.min(2, charadesHintLevel + 1);
    setCharadesHintLevel(nextLevel);
    if (banterSoundOn) gameSoundFx.tap();
    speakBanter(
      nextLevel === 1
        ? 'Hehe okay, acting it out louder now! Look closely at Clue 2!'
        : 'Alright, big giveaway clue! I know you’ve got this one!',
      { moodTag: 'playful' }
    );
    onTriggerEmote('thumbs_up');
  };

  const nextCharades = () => {
    clearAllTimers();
    setCharadesActing(true);
    speakBanter('Mmm... picking a super fun one to act out...', { moodTag: 'thinking' });
    if (banterSoundOn) gameSoundFx.think();
    onTriggerEmote('thinking');
    onGamePresenceChange?.({ emotion: 'thinking', assistantState: 'thinking', statusDetail: 'Picking next...' });

    schedule(() => {
      setCharadesIdx((i) => (i + 1) % CHARADES_DECK.length);
      setCharadesHintLevel(0);
      setCharadesGuess('');
      setCharadesStatus('playing');
      setCharadesActing(false);
      speakBanter('Aha! Got one! Watch the emojis closely — what am I acting?', { moodTag: 'playful' });
      onTriggerEmote('cheer');
      onGamePresenceChange?.({ emotion: 'excited', assistantState: 'idle', statusDetail: 'Dumb Charades' });
    }, 680);
  };

  // ── GAME 4: GUESS THE MOVIE ──

  const handleMovieSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const item = MOVIE_QUIZ_DECK[movieIdx % MOVIE_QUIZ_DECK.length];
    if (!movieGuess.trim() || movieStatus !== 'playing') return;

    if (matchesAnswer(movieGuess, item.answer, item.aliases)) {
      setMovieScore((s) => s + 1);
      setMovieStatus('won');
      const line = `Boom!! "${item.answer}"! Haha true cinema legend right here — high-five!`;
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.win();
      onTriggerEmote('high_five');
      onGamePresenceChange?.({ emotion: 'excited', assistantState: 'idle', statusDetail: 'Cinema buff!' });
    } else {
      const line = pickLine(MOTIVATE_MISS_LINES, anbuBanter);
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.nudge();
      onTriggerEmote('laugh');
    }
    setMovieGuess('');
  };

  const handleMovieNextClue = () => {
    const nextClue = Math.min(2, movieClueIdx + 1);
    setMovieClueIdx(nextClue);
    if (banterSoundOn) gameSoundFx.tap();
    speakBanter(
      nextClue === 1
        ? 'Hehe needing Clue 2 already? Okay, here’s a spicy one!'
        : 'Last clue — easy mode unlocked! You definitely know this!',
      { moodTag: 'playful' }
    );
    onTriggerEmote('laugh');
  };

  const nextMovie = () => {
    clearAllTimers();
    speakBanter('Mmm... scrolling my cinema vault for a classic...', { moodTag: 'thinking' });
    if (banterSoundOn) gameSoundFx.think();
    onTriggerEmote('thinking');

    schedule(() => {
      setMovieIdx((i) => (i + 1) % MOVIE_QUIZ_DECK.length);
      setMovieClueIdx(0);
      setMovieGuess('');
      setMovieStatus('playing');
      speakBanter('Ooh this one’s a gem! Bet you can’t get it on Clue 1, hehe!', {
        moodTag: 'playful',
      });
      onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Guess the Movie' });
    }, 650);
  };

  // ── GAME 5: FIND A WORD (Word Chain with Thinking Pause + Unscramble) ──

  const handleWordChainSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (chainThinking) return;
    const cleaned = chainInput.trim().toLowerCase().replace(/[^a-z]/g, '');
    if (cleaned.length < 2) {
      speakBanter('Haha that’s too tiny — give me a real word with at least 2 letters!', {
        moodTag: 'playful',
      });
      return;
    }
    const lastWord = chainHistory[chainHistory.length - 1]?.word || 'SPARK';
    const requiredChar = lastWord.slice(-1).toLowerCase();
    if (cleaned[0] !== requiredChar) {
      if (banterSoundOn) gameSoundFx.nudge();
      speakBanter(`Ooh catch! Start with "${requiredChar.toUpperCase()}" (the end of ${lastWord})!`, {
        moodTag: 'playful',
      });
      onTriggerEmote('laugh');
      return;
    }
    const used = new Set(chainHistory.map((h) => h.word.toLowerCase()));
    if (used.has(cleaned)) {
      if (banterSoundOn) gameSoundFx.nudge();
      speakBanter(`Hehe we already used "${cleaned.toUpperCase()}"! Hit me with a fresh one!`, {
        moodTag: 'playful',
      });
      onTriggerEmote('laugh');
      return;
    }

    if (banterSoundOn) gameSoundFx.tap();
    const userUpper = cleaned.toUpperCase();
    const nextLetter = cleaned.slice(-1);
    const withUser = [...chainHistory, { by: 'you' as const, word: userUpper }];
    setChainHistory(withUser);
    setChainInput('');

    // Authentic Anbu "Ummm..." thinking pause before replying!
    setChainThinking(true);
    speakBanter(`${pickLine(WORD_THINK_LINES)} "${nextLetter.toUpperCase()}"... mmm...`, {
      moodTag: 'thinking',
    });
    if (banterSoundOn) gameSoundFx.think();
    onTriggerEmote('thinking');
    onGamePresenceChange?.({ emotion: 'thinking', assistantState: 'thinking', statusDetail: 'Mmm... thinking' });

    schedule(() => {
      const pool = (WORD_CHAIN_BANK[nextLetter] || WORD_CHAIN_BANK.s).filter(
        (w) => !used.has(w) && w !== cleaned
      );
      const anbuWord = (pool[Math.floor(Math.random() * pool.length)] || 'STAR').toUpperCase();
      const nextHistory = [...withUser, { by: 'anbu' as const, word: anbuWord }];
      setChainHistory(nextHistory);
      setChainThinking(false);
      if (banterSoundOn) gameSoundFx.tap();

      const userTurns = nextHistory.filter((h) => h.by === 'you').length;
      const rallyMsg =
        userTurns % 3 === 0
          ? `Got it — ${anbuWord}! Whoa ${userTurns} in a row, you’re unstoppable! Your turn with "${anbuWord.slice(-1)}"!`
          : `Aha! ${anbuWord}! Now hit me with "${anbuWord.slice(-1)}"!`;
      speakBanter(rallyMsg, { speakAloud: userTurns % 2 === 1, moodTag: 'playful' });
      onTriggerEmote(userTurns % 3 === 0 ? 'cheer' : 'thumbs_up');
      onGamePresenceChange?.({ emotion: 'happy', assistantState: 'idle', statusDetail: 'Your word!' });
    }, 820);
  };

  const handleScrambleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const item = SCRAMBLE_DECK[scrambleIdx % SCRAMBLE_DECK.length];
    const clean = scrambleInput.trim().toUpperCase().replace(/[^A-Z]/g, '');
    if (!clean) return;
    if (clean === item.word) {
      setScrambleScore((s) => s + 1);
      setScrambleRevealed(true);
      const line = `YESSS!! "${item.word}"! Sharp brain energy right there!`;
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.win();
      onTriggerEmote('cheer');
    } else {
      const line = 'Haha almost! Shuffle those middle letters in your head — you’ve got this!';
      speakBanter(line, { moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.nudge();
      onTriggerEmote('laugh');
    }
    setScrambleInput('');
  };

  const nextScramble = () => {
    setScrambleIdx((i) => (i + 1) % SCRAMBLE_DECK.length);
    setScrambleInput('');
    setScrambleRevealed(false);
    speakBanter('Fresh scramble! Let’s see how fast you untangle this one!', { moodTag: 'ready' });
  };

  const handleLaunchCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customInput.trim();
    if (!name) return;
    onStartCustomChatGame(name);
  };

  // ── 1. GAME HUB LAUNCHER ──
  if (!selectedGame || selectedGame === 'custom') {
    return (
      <div className="pointer-events-auto max-w-xl w-full rounded-2xl bg-[#132C35]/95 backdrop-blur-md border border-sanctuary-mist/25 px-4 py-3.5 text-sanctuary-light shadow-2xl space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-8 w-8 rounded-xl bg-sanctuary-dew/15 text-sanctuary-dew flex items-center justify-center shrink-0">
              <Gamepad2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-sanctuary-light">
                {selectedGame === 'custom' && customGameName
                  ? `Game Time · ${customGameName}`
                  : 'Play with Anbu'}
              </p>
              <p className="text-[11px] text-sanctuary-mist/85 truncate">
                {selectedGame === 'custom' && customGameName
                  ? 'Playing live in chat & voice — teach Anbu the rules anytime!'
                  : 'Live banter, 3-2-1 gestures & 2-player games together'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Game Time"
            className="p-1.5 rounded-lg text-sanctuary-mist/75 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Preset 2-Player Game Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {PRESET_GAMES.map((g) => {
            const Icon = g.icon;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onSelectGame(g.id)}
                className="min-h-[68px] rounded-xl bg-white/8 hover:bg-white/15 active:scale-[0.98] border border-sanctuary-mist/20 px-3 py-2 text-left transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <Icon className="w-3.5 h-3.5 text-sanctuary-dew shrink-0" />
                  <span className="text-[10px] font-medium text-sanctuary-mist/75 whitespace-nowrap">
                    {g.tag}
                  </span>
                </div>
                <p className="text-xs font-bold text-sanctuary-light mt-1 truncate">{g.name}</p>
                <p className="text-[10px] text-sanctuary-mist/75 truncate">{g.description}</p>
              </button>
            );
          })}
        </div>

        {/* Play ANY Other / Custom Game */}
        <form onSubmit={handleLaunchCustom} className="flex items-center gap-1.5">
          <input
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="Or name any game (Hand Cricket, Atlas, 20 Questions...)"
            className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
          />
          <button
            type="submit"
            disabled={!customInput.trim()}
            className="inline-flex items-center gap-1 rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 py-2 text-xs font-bold hover:opacity-95 transition disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Play</span>
          </button>
        </form>
      </div>
    );
  }

  // ── 2. ACTIVE PRESET GAME SHELL ──
  const activeMeta = PRESET_GAMES.find((g) => g.id === selectedGame);
  const rpsMatchWinner =
    rpsScore.you >= 3 ? 'you' : rpsScore.anbu >= 3 ? 'anbu' : null;

  return (
    <div className="pointer-events-auto max-w-xl w-full rounded-2xl bg-[#132C35]/95 backdrop-blur-md border border-sanctuary-mist/25 px-4 py-3 text-sanctuary-light shadow-2xl space-y-2.5">
      {/* Shared Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onSelectGame(null)}
            title="Switch game"
            aria-label="Back to games"
            className="p-1.5 rounded-lg bg-white/8 hover:bg-white/16 text-sanctuary-mist hover:text-sanctuary-light transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <div className="min-w-0 flex items-center gap-1.5 text-xs">
            <span className="font-bold text-sanctuary-light truncate">
              {activeMeta?.name || 'Game Time'}
            </span>
            <span className="text-sanctuary-mist/55" aria-hidden="true">·</span>
            <span className="text-[11px] text-sanctuary-dew/90 whitespace-nowrap shrink-0">
              You vs Anbu
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setBanterSoundOn((v) => !v)}
            title={banterSoundOn ? 'Mute Anbu game banter & FX' : 'Unmute Anbu game banter & FX'}
            aria-label={banterSoundOn ? 'Mute Anbu game sound' : 'Unmute Anbu game sound'}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              banterSoundOn
                ? 'bg-sanctuary-dew/15 text-sanctuary-dew hover:bg-sanctuary-dew/25'
                : 'bg-white/6 text-sanctuary-mist/60 hover:text-sanctuary-light'
            }`}
          >
            {banterSoundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Game Time"
            className="p-1.5 rounded-lg text-sanctuary-mist/75 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Anbu Companion Banter Strip (Thinking / Countdown / Laugh / Tease / Motivation) */}
      <div className="rounded-xl bg-black/28 border border-sanctuary-mist/18 px-3 py-2 flex items-start gap-2">
        <span className="text-[11px] font-bold text-sanctuary-dew whitespace-nowrap shrink-0 pt-0.5">
          {anbuMoodTag === 'thinking'
            ? 'Anbu · Mmm...'
            : anbuMoodTag === 'countdown'
            ? 'Anbu · Live'
            : 'Anbu:'}
        </span>
        <p className="text-xs text-sanctuary-light/95 leading-snug flex-1 min-w-0">
          {anbuBanter}
        </p>
      </div>

      {/* GAME 1: STONE · PAPER · SCISSORS (3-2-1 Live Countdown + Avatar Gestures!) */}
      {selectedGame === 'rps' && (
        <div className="space-y-2.5">
          {/* Clean tabular scoreboard (no pill clusters) */}
          <div className="flex items-center justify-between text-xs text-sanctuary-mist px-0.5">
            <div className="flex items-center gap-2 tabular-nums">
              <span>
                You <strong className="text-emerald-200">{rpsScore.you}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Ties <strong className="text-sanctuary-light">{rpsScore.draws}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Anbu <strong className="text-sanctuary-dew">{rpsScore.anbu}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={resetRpsMatch}
              className="text-[11px] font-semibold text-sanctuary-mist/80 hover:text-sanctuary-dew transition cursor-pointer whitespace-nowrap"
            >
              Reset
            </button>
          </div>

          {/* Live Stage Area: Countdown Beat OR Reveal Face-Off */}
          {rpsPhase === 'countdown' && rpsCountNum !== null ? (
            <div className="rounded-xl bg-black/30 border border-sanctuary-dew/35 px-4 py-3 flex items-center justify-between gap-3">
              <div className="text-left">
                <p className="text-[11px] text-sanctuary-mist/80">Your hand locked</p>
                <p className="text-sm font-bold text-emerald-200">
                  {rpsPendingUserMove ? `${RPS_META[rpsPendingUserMove].emoji} ${RPS_META[rpsPendingUserMove].label}` : 'Ready'}
                </p>
              </div>
              <div className="text-center">
                <p className="text-3xl font-black tracking-tight text-sanctuary-dew tabular-nums transition-transform duration-150 scale-105">
                  {rpsCountNum}
                </p>
                <p className="text-[10px] text-sanctuary-mist/80">Watch Anbu above!</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-sanctuary-mist/80">Anbu</p>
                <p className="text-sm font-bold text-sanctuary-dew">✊ Pumping...</p>
              </div>
            </div>
          ) : rpsLast ? (
            <div className="rounded-xl bg-black/28 border border-sanctuary-mist/20 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="text-left">
                <p className="text-[10px] text-sanctuary-mist/75">You threw</p>
                <p className="text-sm font-bold text-emerald-200">
                  {RPS_META[rpsLast.you].emoji} {RPS_META[rpsLast.you].label}
                </p>
              </div>
              <div className="text-center">
                <p
                  className={`text-xs font-extrabold ${
                    rpsLast.result === 'win'
                      ? 'text-emerald-300'
                      : rpsLast.result === 'lose'
                      ? 'text-sanctuary-dew'
                      : 'text-sanctuary-light'
                  }`}
                >
                  {rpsLast.result === 'win'
                    ? 'You Win!'
                    : rpsLast.result === 'lose'
                    ? 'Anbu Wins!'
                    : 'Tie!'}
                </p>
                {rpsMatchWinner && (
                  <p className="text-[10px] font-semibold text-sanctuary-dew flex items-center justify-center gap-1 mt-0.5">
                    <Trophy className="w-3 h-3" />
                    <span>{rpsMatchWinner === 'you' ? 'Match Champ!' : 'Anbu takes the cup!'}</span>
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-[10px] text-sanctuary-mist/75">Anbu threw</p>
                <p className="text-sm font-bold text-sanctuary-dew">
                  {RPS_META[rpsLast.anbu].emoji} {RPS_META[rpsLast.anbu].label}
                </p>
              </div>
            </div>
          ) : null}

          {/* Stone / Paper / Scissors Action Buttons (>= 46px touch targets) */}
          <div className="grid grid-cols-3 gap-2">
            {(['stone', 'paper', 'scissors'] as RpsMove[]).map((move) => {
              const meta = RPS_META[move];
              const isSelected = rpsPhase === 'countdown' && rpsPendingUserMove === move;
              return (
                <button
                  key={move}
                  type="button"
                  disabled={rpsPhase === 'countdown'}
                  onClick={() => handleRpsThrow(move)}
                  className={`min-h-[54px] rounded-xl border px-2 py-2 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer active:scale-95 disabled:cursor-not-allowed ${
                    isSelected
                      ? 'bg-sanctuary-dew text-sanctuary-deep border-sanctuary-dew font-extrabold'
                      : 'bg-white/10 hover:bg-white/18 border-sanctuary-mist/25 text-sanctuary-light disabled:opacity-50'
                  }`}
                >
                  {move === 'scissors' ? (
                    <Scissors className="w-4 h-4 mb-0.5" />
                  ) : (
                    <span className="text-base leading-none">{meta.emoji}</span>
                  )}
                  <span className="text-xs font-bold whitespace-nowrap">{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* GAME 2: X / O (With Thinking Delay & Highlighted Last Move) */}
      {selectedGame === 'xo' && (
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="grid grid-cols-3 gap-1.5 shrink-0">
            {xoBoard.map((cell, idx) => {
              const isWinCell = xoCheck.line.includes(idx);
              const isAnbuLatest = xoLastAnbuCell === idx && cell === 'O' && !isWinCell;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleXoTap(idx)}
                  disabled={cell !== null || xoCheck.winner !== null || xoThinking}
                  aria-label={`Square ${idx + 1}${cell ? ` ${cell}` : ''}`}
                  className={`h-14 w-14 sm:h-15 sm:w-15 rounded-xl border text-xl font-extrabold flex items-center justify-center transition active:scale-95 cursor-pointer disabled:cursor-default ${
                    isWinCell
                      ? 'bg-sanctuary-dew text-sanctuary-deep border-sanctuary-dew scale-105'
                      : isAnbuLatest
                      ? 'bg-sanctuary-amber/30 border-sanctuary-dew text-sanctuary-dew'
                      : cell === 'X'
                      ? 'bg-emerald-400/18 border-emerald-300/45 text-emerald-100'
                      : cell === 'O'
                      ? 'bg-sanctuary-amber/18 border-sanctuary-amber/45 text-sanctuary-dew'
                      : 'bg-black/25 hover:bg-white/14 border-sanctuary-mist/22 text-sanctuary-light'
                  }`}
                >
                  {cell || ''}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-w-0 w-full space-y-2.5">
            <div className="flex items-center justify-between text-xs text-sanctuary-mist px-1 tabular-nums">
              <span>
                You (X) <strong className="text-emerald-200">{xoScore.you}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Draws <strong className="text-sanctuary-light">{xoScore.draws}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Anbu (O) <strong className="text-sanctuary-dew">{xoScore.anbu}</strong>
              </span>
            </div>

            <p className="text-[11px] text-sanctuary-mist/85 px-1">
              {xoThinking
                ? 'Anbu is studying the board...'
                : xoCheck.winner
                ? 'Round finished — ready for a rematch?'
                : 'Your move — tap any open square.'}
            </p>

            <button
              type="button"
              onClick={resetXo}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 border border-sanctuary-mist/25 px-3.5 py-2 text-xs font-semibold text-sanctuary-light transition cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{xoCheck.winner ? 'Play Again' : 'Reset Board'}</span>
            </button>
          </div>
        </div>
      )}

      {/* GAME 3: DUMB CHARADES */}
      {selectedGame === 'charades' && (() => {
        const item = CHARADES_DECK[charadesIdx % CHARADES_DECK.length];
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-sanctuary-mist">
              <span className="font-semibold text-sanctuary-dew">{item.category}</span>
              <span className="tabular-nums">
                Score <strong className="text-sanctuary-light">{charadesScore}</strong>
              </span>
            </div>

            <div className="rounded-xl bg-black/25 border border-sanctuary-mist/20 px-3 py-2.5 space-y-1.5">
              {charadesActing ? (
                <p className="text-xs text-sanctuary-mist italic">Anbu is getting into character...</p>
              ) : (
                item.clues.slice(0, charadesHintLevel + 1).map((clue, idx) => (
                  <p
                    key={idx}
                    className={
                      idx === 0
                        ? 'text-sm font-semibold text-sanctuary-light'
                        : 'text-xs text-sanctuary-mist/90'
                    }
                  >
                    {clue}
                  </p>
                ))
              )}
            </div>

            {charadesStatus === 'playing' ? (
              <form onSubmit={handleCharadesSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={charadesGuess}
                  onChange={(e) => setCharadesGuess(e.target.value)}
                  disabled={charadesActing}
                  placeholder="Type your guess..."
                  className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
                />
                <button
                  type="submit"
                  disabled={charadesActing}
                  aria-label="Submit guess"
                  className="inline-flex items-center justify-center rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 py-2 text-xs font-bold cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
                {charadesHintLevel < 2 ? (
                  <button
                    type="button"
                    onClick={handleCharadesHint}
                    className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2.5 py-2 text-[11px] font-semibold text-sanctuary-dew cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Lightbulb className="w-3 h-3" />
                    <span>Hint</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCharadesStatus('revealed');
                      speakBanter(`Haha it was "${item.answer}"! No worries — next one is all yours!`, {
                        speakAloud: true,
                        moodTag: 'playful',
                      });
                      onTriggerEmote('laugh');
                    }}
                    className="rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2.5 py-2 text-[11px] font-semibold text-sanctuary-mist cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    Reveal
                  </button>
                )}
              </form>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={nextCharades}
                  className="inline-flex items-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Next Charades</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartCustomChatGame('Dumb Charades (I will act & give clues, Anbu guesses!)')
                  }
                  className="rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-3 py-2 text-[11px] font-semibold text-sanctuary-light cursor-pointer whitespace-nowrap"
                >
                  My turn to act!
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* GAME 4: GUESS THE MOVIE */}
      {selectedGame === 'guess_movie' && (() => {
        const item = MOVIE_QUIZ_DECK[movieIdx % MOVIE_QUIZ_DECK.length];
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] text-sanctuary-mist">
              <span className="font-semibold text-sanctuary-dew">{item.industry} Cinema</span>
              <span className="tabular-nums">
                Score <strong className="text-sanctuary-light">{movieScore}</strong>
              </span>
            </div>

            <div className="rounded-xl bg-black/25 border border-sanctuary-mist/20 px-3 py-2.5 space-y-1.5">
              {item.clues.slice(0, movieClueIdx + 1).map((clue, idx) => (
                <p key={idx} className="text-xs text-sanctuary-light/95 leading-snug">
                  <span className="font-bold text-sanctuary-dew">Clue {idx + 1}:</span> {clue}
                </p>
              ))}
            </div>

            {movieStatus === 'playing' ? (
              <form onSubmit={handleMovieSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={movieGuess}
                  onChange={(e) => setMovieGuess(e.target.value)}
                  placeholder="Guess the movie name..."
                  className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
                />
                <button
                  type="submit"
                  aria-label="Submit movie guess"
                  className="inline-flex items-center justify-center rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 py-2 text-xs font-bold cursor-pointer shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                {movieClueIdx < 2 ? (
                  <button
                    type="button"
                    onClick={handleMovieNextClue}
                    className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2.5 py-2 text-[11px] font-semibold text-sanctuary-dew cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Lightbulb className="w-3 h-3" />
                    <span>Next Clue</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMovieStatus('revealed');
                      speakBanter(`Hehe it was "${item.answer}"! Bet you knew it as soon as I said it!`, {
                        speakAloud: true,
                        moodTag: 'playful',
                      });
                      onTriggerEmote('laugh');
                    }}
                    className="rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2.5 py-2 text-[11px] font-semibold text-sanctuary-mist cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    Reveal
                  </button>
                )}
              </form>
            ) : (
              <button
                type="button"
                onClick={nextMovie}
                className="inline-flex items-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                <Clapperboard className="w-3.5 h-3.5" />
                <span>Next Movie</span>
              </button>
            )}
          </div>
        );
      })()}

      {/* GAME 5: FIND A WORD (Word Chain with Thinking + Unscramble) */}
      {selectedGame === 'find_word' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-black/25 border border-sanctuary-mist/20 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setWordMode('chain');
                  const last = chainHistory[chainHistory.length - 1]?.word || 'SPARK';
                  speakBanter(`Word Chain! Give me a word starting with "${last.slice(-1)}"!`, {
                    moodTag: 'ready',
                  });
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                  wordMode === 'chain'
                    ? 'bg-sanctuary-dew text-sanctuary-deep'
                    : 'text-sanctuary-mist hover:text-sanctuary-light'
                }`}
              >
                Word Chain
              </button>
              <button
                type="button"
                onClick={() => {
                  setWordMode('scramble');
                  speakBanter('Unscramble time! Bet you crack this in 10 seconds!', {
                    moodTag: 'playful',
                  });
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                  wordMode === 'scramble'
                    ? 'bg-sanctuary-dew text-sanctuary-deep'
                    : 'text-sanctuary-mist hover:text-sanctuary-light'
                }`}
              >
                Unscramble
              </button>
            </div>
            <span className="text-[11px] text-sanctuary-mist tabular-nums">
              {wordMode === 'chain'
                ? `Rally ${chainHistory.length}`
                : `Solved ${scrambleScore}`}
            </span>
          </div>

          {wordMode === 'chain' ? (
            <>
              <div className="flex items-center gap-1.5 flex-wrap text-xs text-sanctuary-light/95 rounded-xl bg-black/25 border border-sanctuary-mist/20 px-3 py-2">
                {chainHistory.slice(-5).map((h, i, arr) => (
                  <React.Fragment key={`${h.word}-${i}`}>
                    <span
                      className={`font-bold ${
                        h.by === 'you' ? 'text-emerald-200' : 'text-sanctuary-dew'
                      }`}
                    >
                      {h.word}
                    </span>
                    {i < arr.length - 1 && (
                      <span className="text-sanctuary-mist/45" aria-hidden="true">→</span>
                    )}
                  </React.Fragment>
                ))}
                {chainThinking && (
                  <>
                    <span className="text-sanctuary-mist/45" aria-hidden="true">→</span>
                    <span className="text-sanctuary-dew/80 italic">mmm...</span>
                  </>
                )}
              </div>
              <form onSubmit={handleWordChainSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={chainInput}
                  disabled={chainThinking}
                  onChange={(e) => setChainInput(e.target.value)}
                  placeholder={`Word starting with "${chainHistory[chainHistory.length - 1]?.word.slice(-1)}"...`}
                  className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
                />
                <button
                  type="submit"
                  disabled={chainThinking}
                  aria-label="Submit word"
                  className="inline-flex items-center justify-center rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 py-2 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </>
          ) : (() => {
            const item = SCRAMBLE_DECK[scrambleIdx % SCRAMBLE_DECK.length];
            return (
              <>
                <div className="rounded-xl bg-black/25 border border-sanctuary-mist/20 px-3 py-2.5 text-center space-y-1">
                  <p className="text-base font-extrabold tracking-[0.25em] text-sanctuary-dew">
                    {scrambledLetters}
                  </p>
                  <p className="text-[11px] text-sanctuary-mist/85">Hint: {item.hint}</p>
                </div>
                {!scrambleRevealed ? (
                  <form onSubmit={handleScrambleSubmit} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={scrambleInput}
                      onChange={(e) => setScrambleInput(e.target.value)}
                      placeholder="Unscramble the word..."
                      className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
                    />
                    <button
                      type="submit"
                      aria-label="Check word"
                      className="inline-flex items-center justify-center rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 py-2 text-xs font-bold cursor-pointer shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScrambleRevealed(true);
                        speakBanter(`Haha it was "${item.word}"! Ready for an easier or tougher one?`, {
                          moodTag: 'playful',
                        });
                        onTriggerEmote('laugh');
                      }}
                      className="rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2.5 py-2 text-[11px] font-semibold text-sanctuary-mist cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      Reveal
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={nextScramble}
                    className="inline-flex items-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Next Word</span>
                  </button>
                )}
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
};
