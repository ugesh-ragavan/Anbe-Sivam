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
  ConversationLanguageMode,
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
  conversationMode?: ConversationLanguageMode;
  onSelectGame: (gameId: GameTimePresetId | null, customName?: string) => void;
  onStartCustomChatGame: (gameName: string) => void;
  onTriggerEmote: (emote: AvatarEmoteType) => void;
  onSpeakShortReaction?: (line: string) => void;
  onGamePresenceChange?: (presence: GamePresenceUpdate) => void;
  onClose: () => void;
}

type RpsMove = 'stone' | 'paper' | 'scissors';
type GameLang = 'en' | 'ta' | 'tanglish';

function resolveGameLang(mode?: ConversationLanguageMode): GameLang {
  if (mode === 'ta') return 'ta';
  if (mode === 'tanglish') return 'tanglish';
  return 'en';
}

interface PresetMeta {
  id: Exclude<GameTimePresetId, 'custom'>;
  name: Record<GameLang, string>;
  tag: Record<GameLang, string>;
  description: Record<GameLang, string>;
  icon: React.ComponentType<{ className?: string }>;
}

const PRESET_GAMES: PresetMeta[] = [
  {
    id: 'rps',
    name: {
      en: 'Stone · Paper · Scissors',
      ta: 'கல் · காகிதம் · கத்திரி',
      tanglish: 'Stone · Paper · Scissors',
    },
    tag: { en: '3-2-1 Live', ta: '3-2-1 லைவ்', tanglish: '3-2-1 Live' },
    description: {
      en: 'Countdown duel with Anbu gestures',
      ta: 'அன்பு கை சைகையோடு நேரடி ஆட்டம்',
      tanglish: 'Anbu hand gestures-oda 3-2-1 duel',
    },
    icon: Hand,
  },
  {
    id: 'xo',
    name: { en: 'X / O', ta: 'X / O ஆட்டம்', tanglish: 'X / O' },
    tag: { en: 'Mind Duel', ta: 'மூளை போட்டி', tanglish: 'Mind Duel' },
    description: {
      en: 'Outsmart Anbu on the 3×3 board',
      ta: '3×3 கட்டத்தில் அன்புவை ஜெயிச்சுப் பார்',
      tanglish: '3×3 board-la Anbu-va beat pannu',
    },
    icon: Grid3X3,
  },
  {
    id: 'charades',
    name: { en: 'Dumb Charades', ta: 'சைகை விளையாட்டு', tanglish: 'Dumb Charades' },
    tag: { en: 'Mime & Guess', ta: 'நடிப்பு · யூகம்', tanglish: 'Mime & Guess' },
    description: {
      en: 'Anbu acts out Tamil & world hits',
      ta: 'தமிழ் & சூப்பர் ஹிட் படங்களை கண்டுபிடி',
      tanglish: 'Anbu act pannum Tamil & hit movies',
    },
    icon: Users,
  },
  {
    id: 'guess_movie',
    name: { en: 'Guess the Movie', ta: 'படம் கண்டுபிடி', tanglish: 'Padam Kandupidi' },
    tag: { en: '3 Clues', ta: '3 க்ளூ', tanglish: '3 Clues' },
    description: {
      en: 'Cinema quiz with playful banter',
      ta: 'சினிமா க்ளூ வச்சு படம் சொல்லு',
      tanglish: 'Cinema clues vachu padam sollu',
    },
    icon: Clapperboard,
  },
  {
    id: 'find_word',
    name: { en: 'Find a Word', ta: 'வார்த்தை விளையாட்டு', tanglish: 'Word Game' },
    tag: { en: 'Chain & Scramble', ta: 'அந்தாதி · குழப்பம்', tanglish: 'Chain & Scramble' },
    description: {
      en: 'Word rally & unscramble duel',
      ta: 'சொல் அந்தாதி & எழுத்து சேர் போட்டி',
      tanglish: 'Word chain & unscramble rally',
    },
    icon: TypeIcon,
  },
];

// ── Playful, non-repetitive Anbu banter pools (English / Tamil / Tanglish) ──

function pickLine(pool: string[], lastLine?: string): string {
  const candidates = pool.filter((l) => l !== lastLine);
  const src = candidates.length > 0 ? candidates : pool;
  return src[Math.floor(Math.random() * src.length)];
}

const THINKING_LINES: Record<GameLang, string[]> = {
  en: [
    'Mmm... wait a second, let me think...',
    'Ummm... hold on, are you setting a trap?!',
    'Mmm... okay, scanning your sneaky plan...',
    'Ummm... wait wait, don’t rush me!',
    'Hmm... if I go there, will you catch me?',
  ],
  ta: [
    'ம்ம்ம்... ஒரு செகண்ட் இரு, யோசிக்கிறேன்...',
    'உம்ம்... ஏய், ஏதாவது பொறி வைக்கிறியா என்ன?!',
    'ம்ம்ம்... சரி சரி, உன் பிளானை கண்டுபிடிச்சுட்டேன்...',
    'உம்ம்... அவசரப்படாதடா, ஒரு நிமிஷம் யோசிக்க விடு!',
    'ஹ்ம்ம்... அங்க வச்சா என்னை மாட்டிவிடுவியா?',
  ],
  tanglish: [
    'Mmm... oru second iru, yosikkiren...',
    'Ummm... dei, edhavadhu trap vaikkiriya enna?!',
    'Mmm... seri seri, un sneaky plan-a scan pannitu irukken...',
    'Ummm... wait wait, avasara padadha!',
    'Hmm... anga vacha enna maatuviduvaya?',
  ],
};

const XO_BLOCK_TEASES: Record<GameLang, string[]> = {
  en: [
    'Haha! Blocked!! Thought I wouldn’t spot that?',
    'Hehe, sneaky move — DENIED! Your turn!',
    'Ooh nice try! Anbu’s eyes are wide open today!',
  ],
  ta: [
    'ஹாஹா! பிளாக் பண்ணிட்டேன்!! நான் பார்க்க மாட்டேன்னு நினைச்சியா?',
    'ஹிஹி, தந்திரமா ஆடுறியா — நோ சான்ஸ்! உன் டர்ன்!',
    'சூப்பர் ட்ரை! ஆனா இன்னைக்கு அன்பு கண்ணு ஷார்ப்பா இருக்கு!',
  ],
  tanglish: [
    'Haha! Block panniten!! Naan paakka maatennu ninaichiya?',
    'Hehe, sneaky move — DENIED! Un turn!',
    'Ooh nice try! Innaiku Anbu kannu romba sharp-aa irukku!',
  ],
};

const XO_NORMAL_MOVES: Record<GameLang, string[]> = {
  en: [
    'Alright, right there! Let’s see your next trick.',
    'Mmm, going here! Beat that if you can, hehe.',
    'Your turn! Show me your grandmaster move.',
  ],
  ta: [
    'சரி, இங்க வைக்கிறேன்! உன் அடுத்த மூவ் என்னனு பார்ப்போம்.',
    'ம்ம்ம், இங்க போட்டாச்சு! முடிஞ்சா ஜெயிச்சுக் காட்டு, ஹிஹி.',
    'உன் டர்ன்! மாஸ் மூவ் ஒண்ணு போடு பார்க்கலாம்.',
  ],
  tanglish: [
    'Seri, inga vaikkiren! Un adutha trick paapom.',
    'Mmm, inga pottachu! Mudinja beat pannu, hehe.',
    'Un turn! Grandmaster move onnu podu paakalam.',
  ],
};

const XO_USER_WIN_LINES: Record<GameLang, string[]> = {
  en: [
    'Ayyo!! You trapped me! High-five, champ!',
    'Whoa, smooth move! Haha okay, you totally got me!',
    'Boom!! Brilliant play — rematch right now, I want payback!',
  ],
  ta: [
    'அய்யோ!! என்னை மாட்டி விட்டுட்டியே! ஹை-ஃபை சாம்பியன்!',
    'வாவ், செம மூவ்! ஹாஹா சரி, இந்த ரவுண்ட் நீதான் கெத்து!',
    'பூம்!! செம ஆட்டம் — உடனே ரீமேட்ச் வா, பழி வாங்கணும்!',
  ],
  tanglish: [
    'Ayyo!! Enna trap pannitiye! High-five, champ!',
    'Whoa, semma move! Haha okay, indha round needhaan mass!',
    'Boom!! Brilliant play — rematch vaa, payback venum!',
  ],
};

const XO_ANBU_WIN_LINES: Record<GameLang, string[]> = {
  en: [
    'Hahaha! Sneaky win for Anbu! Come on, rematch?',
    'Hehe gotcha!! Don’t look at me like that — go again!',
    'Haha three in a row! Shake it off, next round is yours!',
  ],
  ta: [
    'ஹாஹாஹா! அன்பு ஜெயிச்சுட்டான்! வா, இன்னொரு ஆட்டம் போடுவோமா?',
    'ஹிஹி மாட்டிக்கிட்ட!! அப்படி பார்க்காத — இன்னொரு ரவுண்ட் வா!',
    'ஹாஹா மூணு வரிசையா! கவலைப்படாத, அடுத்த ரவுண்ட் உனக்குதான்!',
  ],
  tanglish: [
    'Hahaha! Anbu win pannitan! Vaa, rematch poduvoma?',
    'Hehe gotcha!! Appadi paakkadha — innoru round vaa!',
    'Haha three in a row! Chill pannu, next round unadhu dhaan!',
  ],
};

const RPS_WIN_LINES: Record<GameLang, string[]> = {
  en: [
    'Ayyo! You read my mind!! High-five!',
    'Whoa, sharp reflexes! Haha okay, I’m locking in now!',
    'Nice shot!! You got me clean — ready for the next round?',
  ],
  ta: [
    'அய்யோ! என் மனசை அப்படியே படிச்சுட்டியே!! ஹை-ஃபை!',
    'வாவ், செம ஸ்பீட்! ஹாஹா சரி, இனிமே நான் சீரியஸா ஆடுறேன்!',
    'செம ஷாட்!! என்னை க்ளீனா ஜெயிச்சிட்ட — அடுத்த ரவுண்ட் ரெடியா?',
  ],
  tanglish: [
    'Ayyo! En mind-a appadiye read pannitiye!! High-five!',
    'Whoa, semma reflexes! Haha okay, ippo naan lock-in aaguren!',
    'Nice shot!! Clean-aa jeichita — next round ready-aa?',
  ],
};

const RPS_LOSE_LINES: Record<GameLang, string[]> = {
  en: [
    'Hahaha! Gotcha! Too easy — come on, bounce back!',
    'Hehe boom! Anbu takes this one! Redeem yourself!',
    'Haha didn’t see THAT coming, did ya? Hit me again!',
  ],
  ta: [
    'ஹாஹாஹா! மாட்டிக்கிட்ட! ரொம்ப ஈஸி — வா, அடுத்த ரவுண்ட் கம்பேக் கொடு!',
    'ஹிஹி பூம்! இந்த பாயிண்ட் அன்புக்கு! திருப்பி அடி பார்க்கலாம்!',
    'ஹாஹா இதை எதிர்பார்க்கல இல்லையா? இன்னொரு முறை போடு!',
  ],
  tanglish: [
    'Hahaha! Gotcha! Romba easy — vaa, comeback kudu!',
    'Hehe boom! Indha point Anbu-ku! Thiruppi adi paakalam!',
    'Haha idha expect pannala illa? Innoru round podu!',
  ],
};

const RPS_DRAW_LINES: Record<GameLang, string[]> = {
  en: [
    'Haha wait — same move?! Best-friend telepathy! Shoot again!',
    'Hehe jinx!! Great minds think alike — go again!',
    'Whoa, mirror match! Let’s break the tie!',
  ],
  ta: [
    'ஹாஹா இரு — ரெண்டு பேரும் ஒண்ணே போட்டோமா?! பெஸ்ட் ஃபிரண்ட் டெலிபதி! மறுபடியும் போடு!',
    'ஹிஹி ஜிங்க்ஸ்!! ஒரே மாதிரி யோசிக்கிறோம் — இன்னொரு முறை ஆடுவோம்!',
    'வாவ், சமம்! இந்த டை-யை உடைக்கலாம் வா!',
  ],
  tanglish: [
    'Haha wait — same move-aa?! Best-friend telepathy! Thiruppi podu!',
    'Hehe jinx!! Ore madhiri yosikkirom — go again!',
    'Whoa, mirror match! Indha tie-a break pannalam vaa!',
  ],
};

const MOTIVATE_MISS_LINES: Record<GameLang, string[]> = {
  en: [
    'Haha close-ish! Trust your gut — try one more or grab a hint!',
    'Ooh almost! Don’t worry, you’ve totally got this one!',
    'Hehe not quite! Take a wild guess or peek at the next clue!',
  ],
  ta: [
    'ஹாஹா கொஞ்சம் பக்கத்துல வந்துட்ட! இன்னொரு ட்ரை கொடு இல்ல க்ளூ பார்!',
    'அடடா கிட்டத்தட்ட! கவலைப்படாத, கண்டிப்பா கண்டுபிடிச்சிருவ!',
    'ஹிஹி இது இல்ல! அடுத்த க்ளூ பார்த்து அடிச்சுத் தூக்கு!',
  ],
  tanglish: [
    'Haha konjam close! Innoru try kudu illa hint paaru!',
    'Ooh almost! Tension aagadha, kandippa kandupudichiduva!',
    'Hehe idhu illa! Next clue paathu correct-aa sollu!',
  ],
};

const WORD_THINK_LINES: Record<GameLang, string[]> = {
  en: [
    'Ummm... a word starting with',
    'Mmm... wait a sec, starting with',
    'Hold on... brain loading a word for',
  ],
  ta: [
    'உம்ம்... இதில் தொடங்கும் வார்த்தை:',
    'ம்ம்ம்... ஒரு நிமிஷம், இந்த எழுத்தில் வார்த்தை:',
    'இரு இரு... மூளை தேடுது இந்த எழுத்துக்கு:',
  ],
  tanglish: [
    'Ummm... indha letter-la start aagura word:',
    'Mmm... oru sec, start aagura letter:',
    'Hold on... brain loading a word for:',
  ],
};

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

  for (const idx of empty) {
    const copy = [...board];
    copy[idx] = 'O';
    if (checkXoWinner(copy).winner === 'O') return { idx, wasBlock: false };
  }

  if (Math.random() < 0.85) {
    for (const idx of empty) {
      const copy = [...board];
      copy[idx] = 'X';
      if (checkXoWinner(copy).winner === 'X') return { idx, wasBlock: true };
    }
  }

  if (board[4] === null && Math.random() < 0.7) return { idx: 4, wasBlock: false };
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0 && Math.random() < 0.7) {
    return { idx: corners[Math.floor(Math.random() * corners.length)], wasBlock: false };
  }
  return { idx: empty[Math.floor(Math.random() * empty.length)], wasBlock: false };
}

// ── 2. Dumb Charades & Guess the Movie Libraries (English + Tamil Unicode Support!) ──

interface CharadesItem {
  answer: string;
  answerTa: string;
  aliases: string[];
  category: 'Tamil Movie' | 'Indian / Global Movie' | 'Action / Phrase';
  categoryTa: string;
  clues: [string, string, string];
  cluesTa: [string, string, string];
}

const CHARADES_DECK: CharadesItem[] = [
  {
    answer: 'Vikram',
    answerTa: 'விக்ரம்',
    aliases: ['vikram', 'விக்ரம்'],
    category: 'Tamil Movie',
    categoryTa: 'தமிழ் படம்',
    clues: [
      '🎭 🦅 🔫 👶 — Masked eagle agent protecting a baby!',
      '🕶️ 🔥 💥 — "Once upon a time there lived a ghost..."',
      '🎬 Kamal Haasan · Fahadh · Vijay Sethupathi · LCU!',
    ],
    cluesTa: [
      '🎭 🦅 🔫 👶 — முகமூடி ஏஜென்ட் ஒரு குழந்தையைக் காப்பாத்துறார்!',
      '🕶️ 🔥 💥 — "ஒரு ஊர்ல ஒரு பேய் வாழ்ந்துச்சாம்..."',
      '🎬 கமல்ஹாசன் · ஃபஹத் · விஜய் சேதுபதி · LCU!',
    ],
  },
  {
    answer: 'Ghilli',
    answerTa: 'கில்லி',
    aliases: ['ghilli', 'gilli', 'கில்லி'],
    category: 'Tamil Movie',
    categoryTa: 'தமிழ் படம்',
    clues: [
      '🏃‍♂️ 🏟️ 🏃‍♀️ 🚗 — Kabaddi player rescues a runaway girl!',
      '🔥 🎵 🕺 — "Appadi Podu" + Madurai lighthouse chase!',
      '🎬 Vijay · Trisha · Prakash Raj ("Chellam!")',
    ],
    cluesTa: [
      '🏃‍♂️ 🏟️ 🏃‍♀️ 🚗 — கபடி பிளேயர் ஒரு பெண்ணை காப்பாத்தி கூட்டிட்டுப் போறார்!',
      '🔥 🎵 🕺 — "அப்படி போடு" பாட்டு + மதுரை லைட்ஹவுஸ் சேஸ்!',
      '🎬 விஜய் · த்ரிஷா · பிரகாஷ் ராஜ் ("செல்லம்!")',
    ],
  },
  {
    answer: 'Enthiran',
    answerTa: 'எந்திரன்',
    aliases: ['enthiran', 'robot', 'chitti', 'எந்திரன்', 'ரோபோ', 'சிட்டி'],
    category: 'Tamil Movie',
    categoryTa: 'தமிழ் படம்',
    clues: [
      '🤖 ⚡ ❤️ 🔬 — Genius scientist builds a robot that falls in love!',
      '🔴 😈 🦾 — Speed 1 Terahertz, Memory 1 Zettabyte!',
      '🎬 Rajinikanth as Vaseegaran & Chitti!',
    ],
    cluesTa: [
      '🤖 ⚡ ❤️ 🔬 — விஞ்ஞானி உருவாக்கின ரோபோ காதல்ல விழுது!',
      '🔴 😈 🦾 — ஸ்பீட் 1 டெராஹெர்ட்ஸ், மெமரி 1 ஜெட்டாபைட்!',
      '🎬 ரஜினிகாந்த் (வசீகரன் & சிட்டி)!',
    ],
  },
  {
    answer: '96',
    answerTa: '96',
    aliases: ['96', 'ninety six', 'தொண்ணூற்று ஆறு'],
    category: 'Tamil Movie',
    categoryTa: 'தமிழ் படம்',
    clues: [
      '📸 🏫 💛 🌧️ — High school sweethearts reunite after 22 years!',
      '🎵 🌙 ✈️ — One unforgettable night of memories in Chennai!',
      '🎬 Vijay Sethupathi (Ram) & Trisha (Jaanu)!',
    ],
    cluesTa: [
      '📸 🏫 💛 🌧️ — 22 வருஷத்துக்கு அப்புறம் ஸ்கூல் காதலர்கள் சந்திக்கிறாங்க!',
      '🎵 🌙 ✈️ — சென்னையில் மறக்க முடியாத ஒரு ராத்திரி!',
      '🎬 விஜய் சேதுபதி (ராம்) & த்ரிஷா (ஜானு)!',
    ],
  },
  {
    answer: 'Baasha',
    answerTa: 'பாட்ஷா',
    aliases: ['baasha', 'basha', 'பாட்ஷா', 'பாஷா'],
    category: 'Tamil Movie',
    categoryTa: 'தமிழ் படம்',
    clues: [
      '🛺 🕶️ 🔥 👑 — Humble auto driver hides a legendary Mumbai past!',
      '☝️ ⚡ — "Naan oru thadava sonna, nooru thadava sonna maadhiri!"',
      '🎬 Superstar Rajinikanth iconic gangster classic!',
    ],
    cluesTa: [
      '🛺 🕶️ 🔥 👑 — சாதாரண ஆட்டோ டிரைவர், ஆனா மும்பைல பெரிய டான்!',
      '☝️ ⚡ — "நான் ஒரு தடவை சொன்னா, நூறு தடவை சொன்ன மாதிரி!"',
      '🎬 சூப்பர்ஸ்டார் ரஜினிகாந்த் மெகா ஹிட் படம்!',
    ],
  },
  {
    answer: 'Leo',
    answerTa: 'லியோ',
    aliases: ['leo', 'லியோ'],
    category: 'Tamil Movie',
    categoryTa: 'தமிழ் படம்',
    clues: [
      '☕ 🏔️ 🦁 🍫 — Quiet cafe owner in Himachal with a fiery past!',
      '🐺 🔫 🔥 — "Bloody Sweet!" chocolate + hyena fight!',
      '🎬 Vijay · Lokesh Kanagaraj · Parthiban / Leo Das!',
    ],
    cluesTa: [
      '☕ 🏔️ 🦁 🍫 — ஹிமாச்சல்ல அமைதியான கஃபே ஓனர், ஆனா பயங்கர பாஸ்ட்!',
      '🐺 🔫 🔥 — "பிளடி ஸ்வீட்!" சாக்லேட் + கழுதைப்புலி ஃபைட்!',
      '🎬 விஜய் · லோகேஷ் கனகராஜ் · பார்த்திபன் / லியோ தாஸ்!',
    ],
  },
  {
    answer: '3 Idiots',
    answerTa: '3 இடியட்ஸ்',
    aliases: ['3 idiots', 'three idiots', '3 இடியட்ஸ்', 'த்ரீ இடியட்ஸ்'],
    category: 'Indian / Global Movie',
    categoryTa: 'இந்திய / உலகப் படம்',
    clues: [
      '🎓 🎒 😂 💡 — Three engineering college buddies chasing true passion!',
      '✋ ❤️ — "Aal Izz Well!" + Virus the strict principal!',
      '🎬 Aamir Khan (Rancho), Madhavan & Sharman Joshi!',
    ],
    cluesTa: [
      '🎓 🎒 😂 💡 — மூணு இன்ஜினியரிங் காலேஜ் நண்பர்களின் கலாட்டா கதை!',
      '✋ ❤️ — "ஆல் இஸ் வெல்!" + ஸ்ட்ரிக்ட் பிரின்சிபால் வைரஸ்!',
      '🎬 அமீர் கான் (ராஞ்சோ), மாதவன் & ஷர்மன் ஜோஷி!',
    ],
  },
  {
    answer: 'Bahubali',
    answerTa: 'பாகுபலி',
    aliases: ['bahubali', 'baahubali', 'பாகுபலி'],
    category: 'Indian / Global Movie',
    categoryTa: 'இந்திய / உலகப் படம்',
    clues: [
      '👑 ⚔️ 🌊 🗿 — Baby carried across a roaring river grows up to lift a giant Lingam!',
      '❓ 🗡️ — "Why did Kattappa kill him?!"',
      '🎬 Prabhas · Rajamouli · Mahishmati Kingdom!',
    ],
    cluesTa: [
      '👑 ⚔️ 🌊 🗿 — ஆற்றைக் கடந்து காப்பாத்தப்பட்ட குழந்தை, பெரிய சிவலிங்கம் தூக்குது!',
      '❓ 🗡️ — "கட்டப்பா ஏன் அவரைக் கொன்னார்?!"',
      '🎬 பிரபாஸ் · ராஜமௌலி · மகிழ்மதி சாம்ராஜ்யம்!',
    ],
  },
  {
    answer: 'Inception',
    answerTa: 'இன்செப்ஷன்',
    aliases: ['inception', 'இன்செப்ஷன்'],
    category: 'Indian / Global Movie',
    categoryTa: 'உலகப் படம்',
    clues: [
      '😴 🌀 🏙️ ⏱️ — Planting an idea inside a dream inside a dream!',
      '🎡 ⏳ — A spinning metal top decides what is real!',
      '🎬 Leonardo DiCaprio · Christopher Nolan!',
    ],
    cluesTa: [
      '😴 🌀 🏙️ ⏱️ — கனவுக்குள்ள கனவு, அதுக்குள்ள ஒரு ஐடியா வைக்கிறாங்க!',
      '🎡 ⏳ — சுத்துற பம்பரம் நிஜமா கனவானு காட்டும்!',
      '🎬 லியோனார்டோ டிகாப்ரியோ · கிறிஸ்டோபர் நோலன்!',
    ],
  },
  {
    answer: 'Spider-Man',
    answerTa: 'ஸ்பைடர் மேன்',
    aliases: ['spiderman', 'spider man', 'spider-man', 'ஸ்பைடர் மேன்', 'ஸ்பைடர்மேன்'],
    category: 'Indian / Global Movie',
    categoryTa: 'உலகப் படம்',
    clues: [
      '🕷️ 🕸️ 🏙️ 🦸‍♂️ — Bitten by a radioactive spider, swings between skyscrapers!',
      '⚡ 💬 — "With great power comes great responsibility!"',
      '🎬 Peter Parker in red-and-blue suit!',
    ],
    cluesTa: [
      '🕷️ 🕸️ 🏙️ 🦸‍♂️ — சிலந்தி கடிச்சதும் கட்டிடங்களுக்கு நடுவுல வலையில பறக்குற ஹீரோ!',
      '⚡ 💬 — "பெரிய சக்தியோட பெரிய பொறுப்பும் வரும்!"',
      '🎬 சிவப்பு-நீல சூட் போட்ட பீட்டர் பார்க்கர்!',
    ],
  },
  {
    answer: 'Titanic',
    answerTa: 'டைட்டானிக்',
    aliases: ['titanic', 'டைட்டானிக்'],
    category: 'Indian / Global Movie',
    categoryTa: 'உலகப் படம்',
    clues: [
      '🚢 🧊 🎻 ❤️ — Doomed luxury ship hits an iceberg in the Atlantic!',
      '👐 🌊 — "I am the king of the world!" arms wide on the bow!',
      '🎬 Jack & Rose!',
    ],
    cluesTa: [
      '🚢 🧊 🎻 ❤️ — பெரிய சொகுசு கப்பல் பனிப்பாறையில மோதிடுது!',
      '👐 🌊 — கப்பல் முனையில கை விரிச்சு நிக்கிற காதல் காட்சி!',
      '🎬 ஜாக் & ரோஸ்!',
    ],
  },
  {
    answer: 'Brushing Teeth',
    answerTa: 'பல் தேய்த்தல்',
    aliases: ['brushing teeth', 'brush teeth', 'brushing', 'பல் தேய்த்தல்', 'பல் துலக்குதல்', 'பிரஷ்'],
    category: 'Action / Phrase',
    categoryTa: 'செயல்',
    clues: [
      '🪥 🫧 😁 ⏰ — Morning mirror ritual with minty foam!',
      '↔️ 💧 🪞 — Scrubbing left-right for 2 minutes before rinsing!',
      '💡 Two words: B _ _ _ _ _ _  T _ _ _ _',
    ],
    cluesTa: [
      '🪥 🫧 😁 ⏰ — காலையில எழுந்ததும் கண்ணாடி முன்னாடி நுரையோட செய்றது!',
      '↔️ 💧 🪞 — 2 நிமிஷம் இடது-வலது தேய்ச்சு வாய் கொப்பளிப்போம்!',
      '💡 குறிப்பு: ப _  தே _ _ _ _ (Brushing Teeth)',
    ],
  },
];

interface MovieQuizItem {
  answer: string;
  answerTa: string;
  aliases: string[];
  industry: string;
  industryTa: string;
  clues: [string, string, string];
  cluesTa: [string, string, string];
}

const MOVIE_QUIZ_DECK: MovieQuizItem[] = [
  {
    answer: 'Kaithi',
    answerTa: 'கைதி',
    aliases: ['kaithi', 'கைதி'],
    industry: 'Tamil',
    industryTa: 'தமிழ்',
    clues: [
      'One single night, a giant truck, and a bucket of biryani.',
      'An ex-convict just wants to meet his daughter for the first time, but gets roped into saving poisoned cops.',
      'Karthi plays Dilli, directed by Lokesh Kanagaraj with zero songs!',
    ],
    cluesTa: [
      'ஒரே ஒரு ராத்திரி, ஒரு பெரிய லாரி, அப்புறம் ஒரு பக்கெட் பிரியாணி!',
      'ஜெயில்ல இருந்து வந்த அப்பா மகளைப் பார்க்கப் போற வழியில போலீஸைக் காப்பாத்துறார்.',
      'கார்த்தி (டில்லி), லோகேஷ் கனகராஜ் இயக்கம் — பாட்டே இல்லாத படம்!',
    ],
  },
  {
    answer: 'Sivaji',
    answerTa: 'சிவாஜி',
    aliases: ['sivaji', 'sivaji the boss', 'சிவாஜி'],
    industry: 'Tamil',
    industryTa: 'தமிழ்',
    clues: [
      'An NRI software architect returns to India to build free hospitals and colleges.',
      'Corrupt politicians wipe him out to a single 1-rupee coin — then he flips the game as MGR-style Boss.',
      'Rajinikanth & Shriya, music by A.R. Rahman ("Balleilakka" / "Athiradee").',
    ],
    cluesTa: [
      'அமெரிக்கால இருந்து வந்த சாஃப்ட்வேர் என்ஜினியர் இலவச காலேஜ், ஹாஸ்பிடல் கட்ட ஆசைப்படுறார்.',
      'அரசியல்வாதிங்க அவரை 1 ரூபாய் நாணயம் வரைக்கும் கொண்டு வராங்க — அப்புறம் மொட்டை பாஸ் ஆகுறார்!',
      'ரஜினிகாந்த் & ஸ்ரேயா, ஏ.ஆர். ரஹ்மான் இசை ("அதிரடி" / "பல்லேலக்கா").',
    ],
  },
  {
    answer: 'Master',
    answerTa: 'மாஸ்டர்',
    aliases: ['master', 'மாஸ்டர்'],
    industry: 'Tamil',
    industryTa: 'தமிழ்',
    clues: [
      'A rebellious, laid-back college professor gets sent to teach at a juvenile detention home.',
      'He clashes head-on with a ruthless gangster named Bhavani.',
      'Vijay plays JD and Vijay Sethupathi plays Bhavani ("Vaathi Coming"!).',
    ],
    cluesTa: [
      'ஜாலியான காலேஜ் ப்ரொபசர் ஒரு சீர்திருத்தப் பள்ளிக்கு வாத்தியாரா போறார்.',
      'அங்க பவானிங்கிற பயங்கர கேங்ஸ்டரோட நேருக்கு நேர் மோதுறார்.',
      'விஜய் (JD) & விஜய் சேதுபதி (பவானி) — "வாத்தி கம்மிங்"!',
    ],
  },
  {
    answer: 'Ponniyin Selvan',
    answerTa: 'பொன்னியின் செல்வன்',
    aliases: ['ponniyin selvan', 'ps1', 'ps2', 'ps', 'பொன்னியின் செல்வன்'],
    industry: 'Tamil',
    industryTa: 'தமிழ்',
    clues: [
      'A grand Chola empire political thriller filled with spies, ships, and royal secrets.',
      'A charming messenger named Vandiyathevan rides across the kingdom delivering secret scrolls.',
      'Directed by Mani Ratnam, based on Kalki’s epic novel with Vikram, Karthi & Aishwarya Rai.',
    ],
    cluesTa: [
      'சோழப் பேரரசின் அரசியலும், ஒற்றர்களும், கப்பல்களும் நிறைந்த பிரம்மாண்ட கதை.',
      'வந்தியத்தேவன் குதிரையில ஓலை எடுத்துட்டு நாடு முழுக்க சுத்துறார்.',
      'மணிரத்னம் இயக்கம், கல்கி நாவல் — விக்ரம், கார்த்தி, ஐஸ்வர்யா ராய்!',
    ],
  },
  {
    answer: 'Vikram Vedha',
    answerTa: 'விக்ரம் வேதா',
    aliases: ['vikram vedha', 'விக்ரம் வேதா'],
    industry: 'Tamil',
    industryTa: 'தமிழ்',
    clues: [
      'A righteous encounter cop keeps hunting a clever gangster who voluntarily surrenders and tells him moral riddles.',
      '"Oru kadha sollattuma sir?" — every story flips who is truly good or evil.',
      'Madhavan plays Vikram and Vijay Sethupathi plays Vedha.',
    ],
    cluesTa: [
      'நேர்மையான போலீஸ் ஒரு புத்திசாலி கேங்ஸ்டரைத் தேடுறார், ஆனா அவன் தானாவே சரணடைஞ்சு கதை சொல்றான்.',
      '"ஒரு கதை சொல்லட்டுமா சார்?" — நல்லவன் யார், கெட்டவன் யார்னு குழப்பும்!',
      'மாதவன் (விக்ரம்) & விஜய் சேதுபதி (வேதா)!',
    ],
  },
  {
    answer: 'RRR',
    answerTa: 'ஆர்ஆர்ஆர்',
    aliases: ['rrr', 'ஆர்ஆர்ஆர்', 'ஆர் ஆர் ஆர்'],
    industry: 'Indian',
    industryTa: 'இந்திய',
    clues: [
      'Fire meets Water in 1920s British India — two legendary revolutionaries become best friends without knowing each other’s mission.',
      'Features a wild bridge rescue, a tiger leap, and an Oscar-winning dance face-off.',
      'Ram Charan & Jr NTR dancing to "Naatu Naatu"!',
    ],
    cluesTa: [
      'நெருப்பும் தண்ணீரும் மாதிரி ரெண்டு புரட்சியாளர்கள் பெஸ்ட் ஃபிரண்ட்ஸ் ஆகுறாங்க.',
      'பாலத்துல காப்பாத்துற சீன், புலி சண்டை, ஆஸ்கர் வென்ற டான்ஸ்!',
      'ராம் சரண் & ஜூனியர் என்டிஆர் — "நாட்டு நாட்டு"!',
    ],
  },
  {
    answer: 'Interstellar',
    answerTa: 'இன்டர்ஸ்டெல்லர்',
    aliases: ['interstellar', 'இன்டர்ஸ்டெல்லர்'],
    industry: 'Hollywood',
    industryTa: 'ஹாலிவுட்',
    clues: [
      'Dust storms are ruining Earth’s crops, and a former pilot discovers secret NASA coordinates in his daughter’s bookshelf.',
      'One hour on a giant wave planet costs seven years back on Earth.',
      'Matthew McConaughey, Hans Zimmer’s iconic organ score, directed by Christopher Nolan.',
    ],
    cluesTa: [
      'பூமியில புழுதிப் புயல், அப்பா தன் மகளோட புக் ஷெல்ஃப்ல நாசா ரகசியம் கண்டுபிடிக்கிறார்.',
      'ஒரு கிரகத்துல 1 மணி நேரம் இருந்தா பூமியில 7 வருஷம் ஓடிடும்!',
      'கிறிஸ்டோபர் நோலன் & ஹான்ஸ் சிம்மர் இசை!',
    ],
  },
  {
    answer: 'Dangal',
    answerTa: 'டங்கல்',
    aliases: ['dangal', 'டங்கல்'],
    industry: 'Indian',
    industryTa: 'இந்திய',
    clues: [
      'A former wrestler trains his daughters at 5 AM in a Haryana village to win gold for India.',
      '"Mhaari chhoriyaan chhoron se kam hain ke?"',
      'Aamir Khan plays Mahavir Singh Phogat.',
    ],
    cluesTa: [
      'முன்னாள் மல்யுத்த வீரர் தன் மகள்களுக்கு அதிகாலை 5 மணிக்கு பயிற்சி கொடுத்து இந்தியாவுக்கு தங்கம் வாங்கித் தர்றார்.',
      'பெண் பிள்ளைகளும் பசங்களுக்கு சளைச்சவங்க இல்லன்னு காட்டும் கதை!',
      'அமீர் கான் நடிச்ச மெகா ஹிட் மல்யுத்தப் படம்!',
    ],
  },
];

// ── 3. Find a Word (English + Tamil Antadhi & Tamil Syllable Scramble!) ──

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

// Tamil Antadhi (சொல் அந்தாதி) word bank grouped by base consonant/vowel letter
const TAMIL_CHAIN_BANK: Record<string, string[]> = {
  அ: ['அன்பு', 'அலை', 'அழகு', 'அருவி', 'அமுதம்'],
  ஆ: ['ஆலமரம்', 'ஆறு', 'ஆனந்தம்', 'ஆகாயம்'],
  இ: ['இனிமை', 'இசை', 'இதயம்', 'இன்பம்'],
  உ: ['உதயம்', 'உள்ளம்', 'உற்சாகம்', 'உலகம்'],
  க: ['கடல்', 'கவிதை', 'காற்று', 'கனவு', 'காதல்'],
  ச: ['சிரிப்பு', 'சூரியன்', 'சந்தோஷம்', 'சோலை'],
  த: ['தமிழ்', 'தென்றல்', 'தாமரை', 'தீபம்', 'துளிர்'],
  ந: ['நட்பு', 'நிலவு', 'நதி', 'நம்பிக்கை', 'நட்சத்திரம்'],
  ப: ['புன்னகை', 'பூந்தோட்டம்', 'பிரியாணி', 'பறவை', 'பயணம்'],
  ம: ['மழை', 'மல்லிகை', 'மலர்', 'மனம்', 'மகிழ்ச்சி'],
  ர: ['ராகம்', 'ரோஜா', 'ரகசியம்', 'ரயில்'],
  ல: ['லட்டு', 'லட்சியம்', 'லாவண்யம்'],
  வ: ['வானவில்', 'வெற்றி', 'வெண்ணிலா', 'வசந்தம்', 'வண்ணம்'],
  பூ: ['பூக்கள்', 'பூமி'],
};

const ALL_TAMIL_CHAIN_WORDS = Object.values(TAMIL_CHAIN_BANK).flat();

/** Extract the base Tamil letter (ignoring pulli / vowel signs) so Antadhi matching is forgiving & joyful */
function getTamilBaseChar(word: string, position: 'first' | 'last'): string {
  const clean = word.trim();
  const baseLetters = clean.match(/[\u0B85-\u0BB9]/g);
  if (!baseLetters || baseLetters.length === 0) return '';
  const picked = position === 'first' ? baseLetters[0] : baseLetters[baseLetters.length - 1];
  // Map final nasal/liquid consonants (ன், ம், ல், ர், ள், ழ்) to friendly starter keys if needed
  if (position === 'last') {
    if (picked === 'ன') return 'ந';
    if (picked === 'ள' || picked === 'ழ') return 'ல';
    if (picked === 'ற') return 'ர';
    if (picked === 'ட') return 'த';
    if (picked === 'ய') return 'இ';
  }
  return picked;
}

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

const TAMIL_SCRAMBLE_DECK: Array<{ word: string; syllables: string[]; hint: string }> = [
  { word: 'சூரியன்', syllables: ['சூ', 'ரி', 'ய', 'ன்'], hint: 'காலையில வானத்துல உதிக்கிற வெளிச்சம்' },
  { word: 'பிரியாணி', syllables: ['பி', 'ரி', 'யா', 'ணி'], hint: 'சண்டே வந்தா எல்லாருக்கும் பிடிச்ச ராயல் சாப்பாடு' },
  { word: 'மல்லிகை', syllables: ['ம', 'ல்', 'லி', 'கை'], hint: 'நல்ல வாசனை வீசும் வெள்ளை பூ' },
  { word: 'வானவில்', syllables: ['வா', 'ன', 'வி', 'ல்'], hint: 'மழைக்கு அப்புறம் வானத்துல தெரியும் ஏழு நிறம்' },
  { word: 'புன்னகை', syllables: ['பு', 'ன்', 'ன', 'கை'], hint: 'முகத்துல அழகா மலரும் சிரிப்பு' },
  { word: 'தென்றல்', syllables: ['தெ', 'ன்', 'ற', 'ல்'], hint: 'ஜில்லென்று வீசும் இதமான காற்று' },
  { word: 'கடற்கரை', syllables: ['க', 'ட', 'ற்', 'க', 'ரை'], hint: 'மெரினாவில மாலை வேளைல சுத்துற இடம்' },
  { word: 'வெற்றி', syllables: ['வெ', 'ற்', 'றி'], hint: 'கஷ்டப்பட்டு ஜெயிச்சா கிடைக்கிற சந்தோஷம்' },
  { word: 'நிலவு', syllables: ['நி', 'ல', 'வு'], hint: 'ராத்திரி வானத்துல பிரகாசிக்கிற அம்புலி' },
  { word: 'தமிழ்', syllables: ['த', 'மி', 'ழ்'], hint: 'நம்ம தேன் போன்ற தாய்மொழி' },
];

function scramblePieces(pieces: string[]): string {
  const arr = [...pieces];
  const original = pieces.join('');
  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    if (arr.join('') !== original) return arr.join('  ');
  }
  return arr.reverse().join('  ');
}

function normalizeGuess(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s\u0B80-\u0BFF]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesAnswer(guess: string, answer: string, aliases: string[] = []): boolean {
  const clean = normalizeGuess(guess);
  if (!clean || clean.length < 2) return false;
  const targets = [answer, ...aliases].map(normalizeGuess).filter(Boolean);
  return targets.some(
    (t) => clean === t || (t.length >= 3 && (clean.includes(t) || t.includes(clean)))
  );
}

const RPS_META: Record<
  RpsMove,
  { label: Record<GameLang, string>; emoji: string; emote: AvatarEmoteType; beats: RpsMove }
> = {
  stone: {
    label: { en: 'Stone', ta: 'கல்', tanglish: 'Stone' },
    emoji: '✊',
    emote: 'rps_stone',
    beats: 'scissors',
  },
  paper: {
    label: { en: 'Paper', ta: 'காகிதம்', tanglish: 'Paper' },
    emoji: '✋',
    emote: 'rps_paper',
    beats: 'stone',
  },
  scissors: {
    label: { en: 'Scissors', ta: 'கத்திரி', tanglish: 'Scissors' },
    emoji: '✌️',
    emote: 'rps_scissors',
    beats: 'paper',
  },
};

// ── Main Interactive GameTimeCard Component ──

export const GameTimeCard: React.FC<GameTimeCardProps> = ({
  selectedGame,
  customGameName,
  voiceEnabled = true,
  conversationMode = 'auto',
  onSelectGame,
  onStartCustomChatGame,
  onTriggerEmote,
  onSpeakShortReaction,
  onGamePresenceChange,
  onClose,
}) => {
  const lang = resolveGameLang(conversationMode);
  const isTa = lang === 'ta';

  const [customInput, setCustomInput] = useState(customGameName || '');
  const [banterSoundOn, setBanterSoundOn] = useState<boolean>(voiceEnabled);
  const [anbuBanter, setAnbuBanter] = useState<string>(() =>
    lang === 'ta'
      ? 'வாவ் கேம் டைம்! ஒண்ணை செலக்ட் பண்ணு — இன்னைக்கு யார் கெத்துனு பார்ப்போம், ஹிஹி!'
      : lang === 'tanglish'
      ? 'Ooh Game Time! Onnu pick pannu — innaiku yaaru mass-nu paapom, hehe!'
      : 'Ooh Game Time! Pick one and let’s see who really rules today, hehe!'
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
  const [chainHistory, setChainHistory] = useState<Array<{ by: 'anbu' | 'you'; word: string }>>(() => [
    { by: 'anbu', word: isTa ? 'அன்பு' : 'SPARK' },
  ]);
  const [chainInput, setChainInput] = useState('');
  const [chainThinking, setChainThinking] = useState(false);
  const [scrambleIdx, setScrambleIdx] = useState<number>(() =>
    Math.floor(Math.random() * SCRAMBLE_DECK.length)
  );
  const [scrambleInput, setScrambleInput] = useState('');
  const [scrambleScore, setScrambleScore] = useState(0);
  const [scrambleRevealed, setScrambleRevealed] = useState(false);

  // Keep Word Chain starter word synced when switching between Tamil and English
  useEffect(() => {
    setChainHistory([{ by: 'anbu', word: isTa ? 'அன்பு' : 'SPARK' }]);
    setChainInput('');
    setScrambleRevealed(false);
    setScrambleInput('');
  }, [isTa]);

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
    if (isTa) {
      const item = TAMIL_SCRAMBLE_DECK[scrambleIdx % TAMIL_SCRAMBLE_DECK.length];
      return scramblePieces(item.syllables);
    }
    const item = SCRAMBLE_DECK[scrambleIdx % SCRAMBLE_DECK.length];
    return scramblePieces(item.word.split(''));
  }, [scrambleIdx, isTa]);

  const xoCheck = useMemo(() => checkXoWinner(xoBoard), [xoBoard]);

  // Greet & reset timers cleanly whenever the selected game or language changes
  useEffect(() => {
    clearAllTimers();
    setXoThinking(false);
    setChainThinking(false);
    setCharadesActing(false);
    setRpsPhase('ready');
    setRpsCountNum(null);
    setRpsPendingUserMove(null);

    if (!selectedGame) {
      speakBanter(
        lang === 'ta'
          ? 'கேம் டைம்!! ஒரு விளையாட்டைத் தேர்ந்தெடு இல்ல உனக்குப் பிடிச்ச எந்த கேம் வேணாலும் சொல்லு!'
          : lang === 'tanglish'
          ? 'Game Time!! Oru quick duel pick pannu illa endha game venumnalum sollu!'
          : 'Game Time!! Pick a quick duel or tell me ANY game you want to play!',
        { moodTag: 'ready' }
      );
      onGamePresenceChange?.({
        emotion: 'happy',
        assistantState: 'idle',
        statusDetail: isTa ? 'கேம் டைம்' : 'Game Time',
      });
      return;
    }

    if (selectedGame === 'rps') {
      speakBanter(
        lang === 'ta'
          ? 'கல், காகிதம், கத்திரிக்கோல்! 3... 2... 1... என் கையைப் பார்! உன் மூவ் போடு!'
          : lang === 'tanglish'
          ? 'Stone, Paper, Scissors! 3... 2... 1... en kaiya paaru! Un move pick pannu!'
          : 'Stone, Paper, Scissors! Watch my hand on 3... 2... 1... Pick your move!',
        { speakAloud: true, moodTag: 'ready' }
      );
      onTriggerEmote('thumbs_up');
      onGamePresenceChange?.({
        emotion: 'excited',
        assistantState: 'idle',
        statusDetail: isTa ? 'கல் · காகிதம் · கத்திரி' : 'Stone · Paper · Scissors',
      });
    } else if (selectedGame === 'xo') {
      speakBanter(
        lang === 'ta'
          ? 'X / O ஆட்டம்! நீ X — முதல்ல நீ போடு. ஜாக்கிரதை, நான் பார்த்துட்டே இருக்கேன், ஹிஹி!'
          : lang === 'tanglish'
          ? 'Ooh X and O! Nee first po as X — careful, naan trap-a watch pannitu irukken, hehe!'
          : 'Ooh X and O! You go first as X — fair warning, I’m watching for traps, hehe!',
        { speakAloud: true, moodTag: 'ready' }
      );
      onTriggerEmote('thumbs_up');
      onGamePresenceChange?.({
        emotion: 'happy',
        assistantState: 'idle',
        statusDetail: isTa ? 'X / O ஆட்டம்' : 'Playing X / O',
      });
    } else if (selectedGame === 'charades') {
      speakBanter(
        lang === 'ta'
          ? 'லைட்ஸ், கேமரா, ஆக்‌ஷன்! என் க்ளூஸைப் பார்த்து படம் கண்டுபிடி!'
          : lang === 'tanglish'
          ? 'Lights, camera, mime! En clues paathu movie kandupidi!'
          : 'Lights, camera, mime! Look at my clues and guess this one!',
        { speakAloud: true, moodTag: 'playful' }
      );
      onTriggerEmote('cheer');
      onGamePresenceChange?.({
        emotion: 'excited',
        assistantState: 'idle',
        statusDetail: isTa ? 'சைகை விளையாட்டு' : 'Dumb Charades',
      });
    } else if (selectedGame === 'guess_movie') {
      speakBanter(
        lang === 'ta'
          ? 'சினிமா வெறியர் டெஸ்ட்! முதல் க்ளூலேயே கண்டுபிடிக்கிறியா பார்ப்போம்!'
          : lang === 'tanglish'
          ? 'Cinema buff test! Clue 1-laye crack panriya paapom!'
          : 'Cinema buff test! Let’s see if you crack Clue 1 without peeking!',
        { speakAloud: true, moodTag: 'playful' }
      );
      onTriggerEmote('thumbs_up');
      onGamePresenceChange?.({
        emotion: 'happy',
        assistantState: 'idle',
        statusDetail: isTa ? 'படம் கண்டுபிடி' : 'Guess the Movie',
      });
    } else if (selectedGame === 'find_word') {
      speakBanter(
        lang === 'ta'
          ? 'வார்த்தை அந்தாதி! நான் "அன்பு"னு ஆரம்பிச்சேன் — "ப" எழுத்துல ஒரு தமிழ் வார்த்தை சொல்லு!'
          : lang === 'tanglish'
          ? 'Word rally! Naan SPARK-la start pannen — "K"-la start aagura word podu!'
          : 'Word rally! I started with SPARK — hit me with a word starting with K!',
        { speakAloud: true, moodTag: 'ready' }
      );
      onTriggerEmote('thumbs_up');
      onGamePresenceChange?.({
        emotion: 'happy',
        assistantState: 'idle',
        statusDetail: isTa ? 'வார்த்தை விளையாட்டு' : 'Find a Word',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGame, lang]);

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

    if (banterSoundOn) {
      gameSoundFx.countdown(3);
      onSpeakShortReaction?.(
        lang === 'ta'
          ? 'மூணு... ரெண்டு... ஒண்ணு... ஷூட்!'
          : lang === 'tanglish'
          ? 'Moonu... rendu... onnu... shoot!'
          : 'Three... two... one... shoot!'
      );
    }
    onTriggerEmote('rps_countdown');
    onGamePresenceChange?.({ emotion: 'excited', assistantState: 'idle', statusDetail: '3... 2... 1...' });
    speakBanter(
      lang === 'ta'
        ? '3... கல்... ரெடியா?!'
        : lang === 'tanglish'
        ? '3... Stone... ready-aa?!'
        : '3... Stone... ready?!',
      { moodTag: 'countdown' }
    );

    schedule(() => {
      if (banterSoundOn) gameSoundFx.countdown(2);
      setRpsCountNum(2);
      speakBanter(
        lang === 'ta'
          ? '2... காகிதம்... கண் சிமிட்டாத!'
          : lang === 'tanglish'
          ? '2... Paper... blink pannadha!'
          : '2... Paper... don’t blink!',
        { moodTag: 'countdown' }
      );
    }, 620);

    schedule(() => {
      if (banterSoundOn) gameSoundFx.countdown(1);
      setRpsCountNum(1);
      speakBanter(
        lang === 'ta'
          ? '1... கத்திரி... இதோ வருது!!'
          : lang === 'tanglish'
          ? '1... Scissors... idho varudhu!!'
          : '1... Scissors... here it comes!!',
        { moodTag: 'countdown' }
      );
    }, 1240);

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

      const anbuLabel = RPS_META[anbuMove].label[lang];
      onTriggerEmote(RPS_META[anbuMove].emote);
      onGamePresenceChange?.({
        emotion: result === 'lose' ? 'excited' : result === 'win' ? 'happy' : 'thinking',
        assistantState: 'idle',
        statusDetail: isTa ? `அன்பு: ${anbuLabel}!` : `Anbu threw ${anbuLabel}!`,
      });

      if (result === 'win') {
        const tail = pickLine(RPS_WIN_LINES[lang], anbuBanter);
        speakBanter(
          isTa ? `நான் ${anbuLabel} போட்டேன் — ${tail}` : `I threw ${anbuLabel} — ${tail}`,
          { moodTag: 'playful' }
        );
      } else if (result === 'lose') {
        const tail = pickLine(RPS_LOSE_LINES[lang], anbuBanter);
        speakBanter(
          isTa ? `நான் ${anbuLabel} போட்டேன் — ${tail}` : `I threw ${anbuLabel} — ${tail}`,
          { moodTag: 'playful' }
        );
      } else {
        const tail = pickLine(RPS_DRAW_LINES[lang], anbuBanter);
        speakBanter(
          isTa ? `ரெண்டு பேரும் ${anbuLabel}!! ${tail}` : `Both ${anbuLabel}!! ${tail}`,
          { moodTag: 'playful' }
        );
      }

      schedule(() => {
        if (result === 'win') {
          if (banterSoundOn) gameSoundFx.win();
          onTriggerEmote('high_five');
          if (banterSoundOn) onSpeakShortReaction?.(pickLine(RPS_WIN_LINES[lang]));
        } else if (result === 'lose') {
          if (banterSoundOn) gameSoundFx.tease();
          onTriggerEmote('laugh');
          if (banterSoundOn) onSpeakShortReaction?.(pickLine(RPS_LOSE_LINES[lang]));
        } else {
          if (banterSoundOn) gameSoundFx.nudge();
          onTriggerEmote('laugh');
          if (banterSoundOn) onSpeakShortReaction?.(pickLine(RPS_DRAW_LINES[lang]));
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
    speakBanter(
      isTa
        ? 'புது மேட்ச்! ரெடியா? கல், காகிதம், கத்திரி — ஒண்ணை தேர்ந்தெடு!'
        : lang === 'tanglish'
        ? 'Fresh match! Ready-aa? Stone, Paper, Scissors — pick pannu!'
        : 'Fresh Best-of-5! Ready when you are — pick Stone, Paper, or Scissors!',
      { moodTag: 'ready' }
    );
    onTriggerEmote('thumbs_up');
  };

  // ── GAME 2: X / O ──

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
      const line = pickLine(XO_USER_WIN_LINES[lang], anbuBanter);
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.win();
      onTriggerEmote('high_five');
      onGamePresenceChange?.({
        emotion: 'excited',
        assistantState: 'idle',
        statusDetail: isTa ? 'நீ ஜெயிச்சிட்ட!' : 'You won!',
      });
      return;
    }
    if (afterUser.winner === 'draw') {
      setXoScore((s) => ({ ...s, draws: s.draws + 1 }));
      const line = isTa
        ? 'ஹாஹா டிரா ஆகிடுச்சு! ரெண்டு பேரும் சமம் — ரீமேட்ச் போடுவோமா?'
        : lang === 'tanglish'
        ? 'Haha draw aayiduchu! Rendu perum equal — rematch poduvoma?'
        : 'Haha deadlock! Neither of us blinked — rematch?';
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.nudge();
      onTriggerEmote('laugh');
      onGamePresenceChange?.({
        emotion: 'happy',
        assistantState: 'idle',
        statusDetail: isTa ? 'சமம்!' : 'Draw!',
      });
      return;
    }

    setXoThinking(true);
    const thinkLine = pickLine(THINKING_LINES[lang], anbuBanter);
    speakBanter(thinkLine, { moodTag: 'thinking' });
    if (banterSoundOn) gameSoundFx.think();
    onTriggerEmote('thinking');
    onGamePresenceChange?.({
      emotion: 'thinking',
      assistantState: 'thinking',
      statusDetail: isTa ? 'ம்ம்ம்... யோசிக்கிறேன்' : 'Mmm... thinking',
    });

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
        const line = pickLine(XO_ANBU_WIN_LINES[lang], anbuBanter);
        speakBanter(line, { speakAloud: true, moodTag: 'playful' });
        if (banterSoundOn) gameSoundFx.tease();
        onTriggerEmote('laugh');
        onGamePresenceChange?.({
          emotion: 'dance',
          assistantState: 'idle',
          statusDetail: isTa ? 'அன்பு ஜெயிச்சான்!' : 'Anbu wins!',
        });
      } else if (afterAnbu.winner === 'draw') {
        setXoScore((s) => ({ ...s, draws: s.draws + 1 }));
        const line = isTa
          ? 'ஹாஹா சமம்! ரெண்டு ஜீனியஸ் ஒரே போர்டுல — இன்னொரு ரவுண்ட்?'
          : lang === 'tanglish'
          ? 'Haha tie game! Rendu genius ore board-la — go again?'
          : 'Haha tie game! Two geniuses on one board — go again?';
        speakBanter(line, { speakAloud: true, moodTag: 'playful' });
        if (banterSoundOn) gameSoundFx.nudge();
        onTriggerEmote('laugh');
        onGamePresenceChange?.({
          emotion: 'happy',
          assistantState: 'idle',
          statusDetail: isTa ? 'சமம்!' : 'Draw!',
        });
      } else if (wasBlock) {
        if (banterSoundOn) gameSoundFx.tease();
        const line = pickLine(XO_BLOCK_TEASES[lang], anbuBanter);
        speakBanter(line, { speakAloud: true, moodTag: 'playful' });
        onTriggerEmote('laugh');
        onGamePresenceChange?.({
          emotion: 'happy',
          assistantState: 'idle',
          statusDetail: isTa ? 'பிளாக்! ஹிஹி' : 'Blocked! Hehe',
        });
      } else {
        if (banterSoundOn) gameSoundFx.tap();
        const line = pickLine(XO_NORMAL_MOVES[lang], anbuBanter);
        speakBanter(line, { moodTag: 'ready' });
        onGamePresenceChange?.({
          emotion: 'happy',
          assistantState: 'idle',
          statusDetail: isTa ? 'உன் டர்ன்!' : 'Your move!',
        });
      }
    }, thinkDelayMs);
  };

  const resetXo = () => {
    clearAllTimers();
    setXoThinking(false);
    setXoLastAnbuCell(null);
    setXoBoard(Array(9).fill(null));
    speakBanter(
      isTa
        ? 'புது போர்டு! போடு உன் மாஸ் ஓப்பனிங் மூவ்!'
        : lang === 'tanglish'
        ? 'Fresh board! Podu un sneaky opening move!'
        : 'Fresh board! Go ahead, show me your sneaky opening move!',
      { moodTag: 'ready' }
    );
    onTriggerEmote('thumbs_up');
    onGamePresenceChange?.({
      emotion: 'happy',
      assistantState: 'idle',
      statusDetail: isTa ? 'X / O ஆட்டம்' : 'Playing X / O',
    });
  };

  // ── GAME 3: DUMB CHARADES ──

  const handleCharadesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const item = CHARADES_DECK[charadesIdx % CHARADES_DECK.length];
    if (!charadesGuess.trim() || charadesStatus !== 'playing' || charadesActing) return;

    if (matchesAnswer(charadesGuess, item.answer, [...item.aliases, item.answerTa])) {
      setCharadesScore((s) => s + 1);
      setCharadesStatus('won');
      const displayAns = isTa ? item.answerTa : item.answer;
      const line = isTa
        ? `யெஸ்!! "${displayAns}"! ஹாஹா என் நடிப்பை சூப்பரா கண்டுபிடிச்சுட்ட!`
        : lang === 'tanglish'
        ? `YESSS!! "${item.answer}"! Haha en acting-a semmaya kandupudichita!`
        : `YESSS!! "${item.answer}"! Haha you nailed my acting in style!`;
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.win();
      onTriggerEmote('cheer');
      onGamePresenceChange?.({
        emotion: 'excited',
        assistantState: 'idle',
        statusDetail: isTa ? 'செம கரெக்ட்!' : 'Nailed it!',
      });
    } else {
      const line = pickLine(MOTIVATE_MISS_LINES[lang], anbuBanter);
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.nudge();
      onTriggerEmote('laugh');
      onGamePresenceChange?.({
        emotion: 'happy',
        assistantState: 'idle',
        statusDetail: isTa ? 'கிட்டத்தட்ட!' : 'So close!',
      });
    }
    setCharadesGuess('');
  };

  const handleCharadesHint = () => {
    const nextLevel = Math.min(2, charadesHintLevel + 1);
    setCharadesHintLevel(nextLevel);
    if (banterSoundOn) gameSoundFx.tap();
    speakBanter(
      isTa
        ? nextLevel === 1
          ? 'ஹிஹி சரி, இன்னும் பெருசா நடிச்சுக் காட்டுறேன்! க்ளூ 2 பார்!'
          : 'இதோ பெரிய க்ளூ! இப்போ கண்டிப்பா சொல்லிடுவ!'
        : nextLevel === 1
        ? 'Hehe okay, acting it out louder now! Look closely at Clue 2!'
        : 'Alright, big giveaway clue! I know you’ve got this one!',
      { moodTag: 'playful' }
    );
    onTriggerEmote('thumbs_up');
  };

  const nextCharades = () => {
    clearAllTimers();
    setCharadesActing(true);
    speakBanter(
      isTa ? 'ம்ம்ம்... செமையான அடுத்த படம் யோசிக்கிறேன்...' : 'Mmm... picking a super fun one to act out...',
      { moodTag: 'thinking' }
    );
    if (banterSoundOn) gameSoundFx.think();
    onTriggerEmote('thinking');
    onGamePresenceChange?.({
      emotion: 'thinking',
      assistantState: 'thinking',
      statusDetail: isTa ? 'அடுத்தது...' : 'Picking next...',
    });

    schedule(() => {
      setCharadesIdx((i) => (i + 1) % CHARADES_DECK.length);
      setCharadesHintLevel(0);
      setCharadesGuess('');
      setCharadesStatus('playing');
      setCharadesActing(false);
      speakBanter(
        isTa
          ? 'ஆஹா! கிடைச்சுடுச்சு! எமோஜியை நல்லா பார்த்து படம் சொல்லு!'
          : 'Aha! Got one! Watch the emojis closely — what am I acting?',
        { moodTag: 'playful' }
      );
      onTriggerEmote('cheer');
      onGamePresenceChange?.({
        emotion: 'excited',
        assistantState: 'idle',
        statusDetail: isTa ? 'சைகை விளையாட்டு' : 'Dumb Charades',
      });
    }, 680);
  };

  // ── GAME 4: GUESS THE MOVIE ──

  const handleMovieSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const item = MOVIE_QUIZ_DECK[movieIdx % MOVIE_QUIZ_DECK.length];
    if (!movieGuess.trim() || movieStatus !== 'playing') return;

    if (matchesAnswer(movieGuess, item.answer, [...item.aliases, item.answerTa])) {
      setMovieScore((s) => s + 1);
      setMovieStatus('won');
      const displayAns = isTa ? item.answerTa : item.answer;
      const line = isTa
        ? `பூம்!! "${displayAns}"! ஹாஹா நிஜமான சினிமா புலி நீ — ஹை-ஃபை!`
        : lang === 'tanglish'
        ? `Boom!! "${item.answer}"! Haha true cinema legend — high-five!`
        : `Boom!! "${item.answer}"! Haha true cinema legend right here — high-five!`;
      speakBanter(line, { speakAloud: true, moodTag: 'playful' });
      if (banterSoundOn) gameSoundFx.win();
      onTriggerEmote('high_five');
      onGamePresenceChange?.({
        emotion: 'excited',
        assistantState: 'idle',
        statusDetail: isTa ? 'சினிமா புலி!' : 'Cinema buff!',
      });
    } else {
      const line = pickLine(MOTIVATE_MISS_LINES[lang], anbuBanter);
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
      isTa
        ? nextClue === 1
          ? 'ஹிஹி இப்பவே க்ளூ 2 வேணுமா? சரி, இதோ சூப்பர் க்ளூ!'
          : 'கடைசி க்ளூ — ஈஸி மோடு! கண்டிப்பா தெரியும்!'
        : nextClue === 1
        ? 'Hehe needing Clue 2 already? Okay, here’s a spicy one!'
        : 'Last clue — easy mode unlocked! You definitely know this!',
      { moodTag: 'playful' }
    );
    onTriggerEmote('laugh');
  };

  const nextMovie = () => {
    clearAllTimers();
    speakBanter(
      isTa ? 'ம்ம்ம்... அடுத்த சூப்பர் ஹிட் படம் தேடுறேன்...' : 'Mmm... scrolling my cinema vault for a classic...',
      { moodTag: 'thinking' }
    );
    if (banterSoundOn) gameSoundFx.think();
    onTriggerEmote('thinking');

    schedule(() => {
      setMovieIdx((i) => (i + 1) % MOVIE_QUIZ_DECK.length);
      setMovieClueIdx(0);
      setMovieGuess('');
      setMovieStatus('playing');
      speakBanter(
        isTa
          ? 'வாவ் இது செம படம்! முதல் க்ளூல கண்டுபிடிப்பியா பார்ப்போம், ஹிஹி!'
          : 'Ooh this one’s a gem! Bet you can’t get it on Clue 1, hehe!',
        { moodTag: 'playful' }
      );
      onGamePresenceChange?.({
        emotion: 'happy',
        assistantState: 'idle',
        statusDetail: isTa ? 'படம் கண்டுபிடி' : 'Guess the Movie',
      });
    }, 650);
  };

  // ── GAME 5: FIND A WORD (Tamil Antadhi / English Word Chain + Scramble) ──

  const lastChainWord = chainHistory[chainHistory.length - 1]?.word || (isTa ? 'அன்பு' : 'SPARK');
  const requiredChainStart = isTa
    ? getTamilBaseChar(lastChainWord, 'last') || 'அ'
    : lastChainWord.slice(-1).toUpperCase();

  const handleWordChainSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (chainThinking) return;

    if (isTa) {
      const cleanedTa = chainInput.trim().replace(/[^\u0B80-\u0BFF]/g, '');
      if (cleanedTa.length < 2) {
        speakBanter('ஹாஹா தமிழ் வார்த்தையா டைப் பண்ணு! குறைஞ்சது 2 எழுத்து வேணும்!', {
          moodTag: 'playful',
        });
        return;
      }
      const firstBase = getTamilBaseChar(cleanedTa, 'first');
      if (requiredChainStart && firstBase && firstBase !== requiredChainStart) {
        if (banterSoundOn) gameSoundFx.nudge();
        speakBanter(
          `அடடா! "${requiredChainStart}" வரிசையில தொடங்குற வார்த்தை சொல்லு (${lastChainWord} முடிவைப் பார்)!`,
          { moodTag: 'playful' }
        );
        onTriggerEmote('laugh');
        return;
      }
      const used = new Set(chainHistory.map((h) => h.word));
      if (used.has(cleanedTa)) {
        if (banterSoundOn) gameSoundFx.nudge();
        speakBanter(`ஹிஹி "${cleanedTa}" ஏற்கனவே சொல்லியாச்சு! புது வார்த்தை போடு!`, {
          moodTag: 'playful',
        });
        onTriggerEmote('laugh');
        return;
      }

      if (banterSoundOn) gameSoundFx.tap();
      const nextKey = getTamilBaseChar(cleanedTa, 'last') || 'அ';
      const withUser = [...chainHistory, { by: 'you' as const, word: cleanedTa }];
      setChainHistory(withUser);
      setChainInput('');

      setChainThinking(true);
      speakBanter(`${pickLine(WORD_THINK_LINES.ta)} "${nextKey}"... ம்ம்ம்...`, {
        moodTag: 'thinking',
      });
      if (banterSoundOn) gameSoundFx.think();
      onTriggerEmote('thinking');
      onGamePresenceChange?.({
        emotion: 'thinking',
        assistantState: 'thinking',
        statusDetail: 'ம்ம்ம்... யோசிக்கிறேன்',
      });

      schedule(() => {
        const pool = (TAMIL_CHAIN_BANK[nextKey] || ALL_TAMIL_CHAIN_WORDS).filter(
          (w) => !used.has(w) && w !== cleanedTa
        );
        const anbuWord = pool[Math.floor(Math.random() * pool.length)] || 'மகிழ்ச்சி';
        const nextHistory = [...withUser, { by: 'anbu' as const, word: anbuWord }];
        setChainHistory(nextHistory);
        setChainThinking(false);
        if (banterSoundOn) gameSoundFx.tap();

        const nextReq = getTamilBaseChar(anbuWord, 'last') || 'அ';
        const userTurns = nextHistory.filter((h) => h.by === 'you').length;
        const rallyMsg =
          userTurns % 3 === 0
            ? `கிடைச்சுடுச்சு — "${anbuWord}"! வாவ் தொடர்ந்து ${userTurns} ரவுண்ட் செம! இப்போ "${nextReq}"-ல போடு!`
            : `ஆஹா! "${anbuWord}"! இப்போ "${nextReq}" வரிசையில ஒரு வார்த்தை சொல்லு!`;
        speakBanter(rallyMsg, { speakAloud: userTurns % 2 === 1, moodTag: 'playful' });
        onTriggerEmote(userTurns % 3 === 0 ? 'cheer' : 'thumbs_up');
        onGamePresenceChange?.({
          emotion: 'happy',
          assistantState: 'idle',
          statusDetail: 'உன் வார்த்தை!',
        });
      }, 820);
      return;
    }

    // English / Tanglish Word Chain
    const cleaned = chainInput.trim().toLowerCase().replace(/[^a-z]/g, '');
    if (cleaned.length < 2) {
      speakBanter('Haha that’s too tiny — give me a real word with at least 2 letters!', {
        moodTag: 'playful',
      });
      return;
    }
    const requiredChar = lastChainWord.slice(-1).toLowerCase();
    if (cleaned[0] !== requiredChar) {
      if (banterSoundOn) gameSoundFx.nudge();
      speakBanter(`Ooh catch! Start with "${requiredChar.toUpperCase()}" (the end of ${lastChainWord})!`, {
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

    setChainThinking(true);
    speakBanter(`${pickLine(WORD_THINK_LINES[lang])} "${nextLetter.toUpperCase()}"... mmm...`, {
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
    if (isTa) {
      const item = TAMIL_SCRAMBLE_DECK[scrambleIdx % TAMIL_SCRAMBLE_DECK.length];
      const clean = scrambleInput.trim().replace(/\s+/g, '');
      if (!clean) return;
      if (clean === item.word) {
        setScrambleScore((s) => s + 1);
        setScrambleRevealed(true);
        const line = `யெஸ்!! "${item.word}"! செம ஷார்ப் மூளைடா!`;
        speakBanter(line, { speakAloud: true, moodTag: 'playful' });
        if (banterSoundOn) gameSoundFx.win();
        onTriggerEmote('cheer');
      } else {
        speakBanter('ஹாஹா கிட்டத்தட்ட! நடுவுல இருக்கிற எழுத்தை மாத்திப் பார் — ஈஸியா வரும்!', {
          moodTag: 'playful',
        });
        if (banterSoundOn) gameSoundFx.nudge();
        onTriggerEmote('laugh');
      }
      setScrambleInput('');
      return;
    }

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
      speakBanter('Haha almost! Shuffle those middle letters in your head — you’ve got this!', {
        moodTag: 'playful',
      });
      if (banterSoundOn) gameSoundFx.nudge();
      onTriggerEmote('laugh');
    }
    setScrambleInput('');
  };

  const nextScramble = () => {
    const deckLen = isTa ? TAMIL_SCRAMBLE_DECK.length : SCRAMBLE_DECK.length;
    setScrambleIdx((i) => (i + 1) % deckLen);
    setScrambleInput('');
    setScrambleRevealed(false);
    speakBanter(
      isTa
        ? 'புது வார்த்தை! எவ்வளவு வேகமா சேர்க்குறனு பார்ப்போம்!'
        : 'Fresh scramble! Let’s see how fast you untangle this one!',
      { moodTag: 'ready' }
    );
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
      <div
        className={`pointer-events-auto max-w-xl w-full max-h-[54dvh] sm:max-h-[60vh] overflow-y-auto overscroll-contain rounded-2xl bg-[#132C35]/95 backdrop-blur-md border border-sanctuary-mist/25 px-3 py-2.5 sm:px-4 sm:py-3.5 text-sanctuary-light shadow-2xl space-y-2 sm:space-y-3 ${
          isTa ? 'font-tamil' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-7 w-7 sm:h-8 sm:w-8 rounded-xl bg-sanctuary-dew/15 text-sanctuary-dew flex items-center justify-center shrink-0">
              <Gamepad2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-sanctuary-light truncate">
                {selectedGame === 'custom' && customGameName
                  ? `${isTa ? 'கேம் டைம்' : 'Game Time'} · ${customGameName}`
                  : isTa
                  ? 'அன்புவுடன் விளையாடு'
                  : 'Play with Anbu'}
              </p>
              <p className="text-[11px] text-sanctuary-mist/85 truncate">
                {selectedGame === 'custom' && customGameName
                  ? isTa
                    ? 'சாட் & வாய்ஸ்ல விளையாடலாம் — ரூல்ஸ் சொன்னா போதும்!'
                    : 'Playing live in chat & voice — teach Anbu the rules anytime!'
                  : isTa
                  ? '3-2-1 சைகை, கலாட்டா & 2-பிளேயர் கேம்ஸ்'
                  : 'Live banter, 3-2-1 gestures & 2-player games together'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isTa ? 'கேம் டைம் மூடு' : 'Close Game Time'}
            className="p-1.5 rounded-lg text-sanctuary-mist/75 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Preset 2-Player Game Grid (mobile-compact 2 cols, desktop 3 cols) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
          {PRESET_GAMES.map((g) => {
            const Icon = g.icon;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => onSelectGame(g.id)}
                className="min-h-[56px] sm:min-h-[68px] rounded-xl bg-white/8 hover:bg-white/15 active:scale-[0.98] border border-sanctuary-mist/20 px-2.5 py-1.5 sm:px-3 sm:py-2 text-left transition cursor-pointer min-w-0"
              >
                <div className="flex items-center justify-between gap-1">
                  <Icon className="w-3.5 h-3.5 text-sanctuary-dew shrink-0" />
                  <span className="text-[9.5px] sm:text-[10px] font-medium text-sanctuary-mist/75 truncate">
                    {g.tag[lang]}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs font-bold text-sanctuary-light mt-0.5 sm:mt-1 truncate">
                  {g.name[lang]}
                </p>
                <p className="hidden sm:block text-[10px] text-sanctuary-mist/75 truncate">
                  {g.description[lang]}
                </p>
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
            placeholder={
              isTa
                ? 'வேறு கேம் பேர் சொல்லு (ஹேண்ட் கிரிக்கெட், அட்லஸ்...)'
                : 'Or name any game (Hand Cricket, Atlas, 20 Questions...)'
            }
            className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-2.5 sm:px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
          />
          <button
            type="submit"
            disabled={!customInput.trim()}
            className="inline-flex items-center gap-1 rounded-xl sivam-primary-btn text-sanctuary-deep px-3 sm:px-3.5 py-2 text-xs font-bold hover:opacity-95 transition disabled:opacity-40 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isTa ? 'ஆடு' : 'Play'}</span>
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
    <div
      className={`pointer-events-auto max-w-xl w-full max-h-[56dvh] sm:max-h-[62vh] overflow-y-auto overscroll-contain rounded-2xl bg-[#132C35]/95 backdrop-blur-md border border-sanctuary-mist/25 px-3 py-2.5 sm:px-4 sm:py-3 text-sanctuary-light shadow-2xl space-y-2 sm:space-y-2.5 ${
        isTa ? 'font-tamil' : ''
      }`}
    >
      {/* Shared Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onSelectGame(null)}
            title={isTa ? 'கேம் மாற்று' : 'Switch game'}
            aria-label={isTa ? 'கேம் பட்டியலுக்குத் திரும்பு' : 'Back to games'}
            className="p-1.5 rounded-lg bg-white/8 hover:bg-white/16 text-sanctuary-mist hover:text-sanctuary-light transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <div className="min-w-0 flex items-center gap-1.5 text-xs">
            <span className="font-bold text-sanctuary-light truncate">
              {activeMeta ? activeMeta.name[lang] : isTa ? 'கேம் டைம்' : 'Game Time'}
            </span>
            <span className="text-sanctuary-mist/55 hidden xs:inline" aria-hidden="true">·</span>
            <span className="text-[11px] text-sanctuary-dew/90 whitespace-nowrap shrink-0 hidden sm:inline">
              {isTa ? 'நீ vs அன்பு' : 'You vs Anbu'}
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
            aria-label={isTa ? 'கேம் டைம் மூடு' : 'Exit Game Time'}
            className="p-1.5 rounded-lg text-sanctuary-mist/75 hover:text-sanctuary-light hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Live Anbu Companion Banter Strip */}
      <div className="rounded-xl bg-black/28 border border-sanctuary-mist/18 px-2.5 sm:px-3 py-1.5 sm:py-2 flex items-start gap-1.5 sm:gap-2">
        <span className="text-[10.5px] sm:text-[11px] font-bold text-sanctuary-dew whitespace-nowrap shrink-0 pt-0.5">
          {anbuMoodTag === 'thinking'
            ? isTa
              ? 'அன்பு · ம்ம்ம்...'
              : 'Anbu · Mmm...'
            : anbuMoodTag === 'countdown'
            ? isTa
              ? 'அன்பு · லைவ்'
              : 'Anbu · Live'
            : isTa
            ? 'அன்பு:'
            : 'Anbu:'}
        </span>
        <p className="text-[11.5px] sm:text-xs text-sanctuary-light/95 leading-snug flex-1 min-w-0">
          {anbuBanter}
        </p>
      </div>

      {/* GAME 1: STONE · PAPER · SCISSORS */}
      {selectedGame === 'rps' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] sm:text-xs text-sanctuary-mist px-0.5">
            <div className="flex items-center gap-1.5 sm:gap-2 tabular-nums">
              <span>
                {isTa ? 'நீ' : 'You'} <strong className="text-emerald-200">{rpsScore.you}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isTa ? 'சமம்' : 'Ties'} <strong className="text-sanctuary-light">{rpsScore.draws}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isTa ? 'அன்பு' : 'Anbu'} <strong className="text-sanctuary-dew">{rpsScore.anbu}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={resetRpsMatch}
              className="text-[11px] font-semibold text-sanctuary-mist/80 hover:text-sanctuary-dew transition cursor-pointer whitespace-nowrap"
            >
              {isTa ? 'ரீசெட்' : 'Reset'}
            </button>
          </div>

          {rpsPhase === 'countdown' && rpsCountNum !== null ? (
            <div className="rounded-xl bg-black/30 border border-sanctuary-dew/35 px-3 py-2 sm:px-4 sm:py-3 flex items-center justify-between gap-2">
              <div className="text-left min-w-0">
                <p className="text-[10px] text-sanctuary-mist/80 truncate">
                  {isTa ? 'உன் தேர்வு' : 'Your hand'}
                </p>
                <p className="text-xs sm:text-sm font-bold text-emerald-200 truncate">
                  {rpsPendingUserMove
                    ? `${RPS_META[rpsPendingUserMove].emoji} ${RPS_META[rpsPendingUserMove].label[lang]}`
                    : isTa
                    ? 'ரெடி'
                    : 'Ready'}
                </p>
              </div>
              <div className="text-center shrink-0">
                <p className="text-2xl sm:text-3xl font-black tracking-tight text-sanctuary-dew tabular-nums">
                  {rpsCountNum}
                </p>
                <p className="text-[9.5px] sm:text-[10px] text-sanctuary-mist/80">
                  {isTa ? 'மேலே அன்புவைப் பார்!' : 'Watch Anbu above!'}
                </p>
              </div>
              <div className="text-right min-w-0">
                <p className="text-[10px] text-sanctuary-mist/80">{isTa ? 'அன்பு' : 'Anbu'}</p>
                <p className="text-xs sm:text-sm font-bold text-sanctuary-dew truncate">
                  ✊ {isTa ? 'தயார்...' : 'Pumping...'}
                </p>
              </div>
            </div>
          ) : rpsLast ? (
            <div className="rounded-xl bg-black/28 border border-sanctuary-mist/20 px-2.5 sm:px-3.5 py-2 flex items-center justify-between gap-2">
              <div className="text-left min-w-0">
                <p className="text-[10px] text-sanctuary-mist/75">{isTa ? 'நீ போட்டது' : 'You threw'}</p>
                <p className="text-xs sm:text-sm font-bold text-emerald-200 truncate">
                  {RPS_META[rpsLast.you].emoji} {RPS_META[rpsLast.you].label[lang]}
                </p>
              </div>
              <div className="text-center shrink-0">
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
                    ? isTa
                      ? 'நீ ஜெயிச்ச!'
                      : 'You Win!'
                    : rpsLast.result === 'lose'
                    ? isTa
                      ? 'அன்பு ஜெயிச்சான்!'
                      : 'Anbu Wins!'
                    : isTa
                    ? 'சமம்!'
                    : 'Tie!'}
                </p>
                {rpsMatchWinner && (
                  <p className="text-[10px] font-semibold text-sanctuary-dew flex items-center justify-center gap-1 mt-0.5">
                    <Trophy className="w-3 h-3" />
                    <span>
                      {rpsMatchWinner === 'you'
                        ? isTa
                          ? 'சாம்பியன் நீ!'
                          : 'Match Champ!'
                        : isTa
                        ? 'கப் அன்புக்கு!'
                        : 'Anbu takes the cup!'}
                    </span>
                  </p>
                )}
              </div>
              <div className="text-right min-w-0">
                <p className="text-[10px] text-sanctuary-mist/75">{isTa ? 'அன்பு போட்டது' : 'Anbu threw'}</p>
                <p className="text-xs sm:text-sm font-bold text-sanctuary-dew truncate">
                  {RPS_META[rpsLast.anbu].emoji} {RPS_META[rpsLast.anbu].label[lang]}
                </p>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {(['stone', 'paper', 'scissors'] as RpsMove[]).map((move) => {
              const meta = RPS_META[move];
              const isSelected = rpsPhase === 'countdown' && rpsPendingUserMove === move;
              return (
                <button
                  key={move}
                  type="button"
                  disabled={rpsPhase === 'countdown'}
                  onClick={() => handleRpsThrow(move)}
                  className={`min-h-[46px] sm:min-h-[54px] rounded-xl border px-1.5 sm:px-2 py-1.5 sm:py-2 flex flex-col items-center justify-center gap-0.5 transition cursor-pointer active:scale-95 disabled:cursor-not-allowed ${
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
                  <span className="text-[11px] sm:text-xs font-bold whitespace-nowrap">
                    {meta.label[lang]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* GAME 2: X / O */}
      {selectedGame === 'xo' && (
        <div className="flex flex-row items-center gap-2.5 sm:gap-3.5">
          <div className="grid grid-cols-3 gap-1 sm:gap-1.5 shrink-0">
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
                  className={`h-11 w-11 sm:h-14 sm:w-14 rounded-xl border text-lg sm:text-xl font-extrabold flex items-center justify-center transition active:scale-95 cursor-pointer disabled:cursor-default ${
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

          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-sanctuary-mist tabular-nums">
              <span>
                {isTa ? 'நீ (X)' : 'You (X)'} <strong className="text-emerald-200">{xoScore.you}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isTa ? 'சமம்' : 'Draws'} <strong className="text-sanctuary-light">{xoScore.draws}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {isTa ? 'அன்பு (O)' : 'Anbu (O)'} <strong className="text-sanctuary-dew">{xoScore.anbu}</strong>
              </span>
            </div>

            <p className="text-[11px] text-sanctuary-mist/85 leading-snug">
              {xoThinking
                ? isTa
                  ? 'அன்பு போர்டை யோசிச்சுப் பார்க்கிறான்...'
                  : 'Anbu is studying the board...'
                : xoCheck.winner
                ? isTa
                  ? 'ரவுண்ட் முடிஞ்சுது — மறுபடியும் ஆடுவோமா?'
                  : 'Round finished — ready for a rematch?'
                : isTa
                ? 'உன் டர்ன் — காலி கட்டத்தைத் தட்டு.'
                : 'Your move — tap any open square.'}
            </p>

            <button
              type="button"
              onClick={resetXo}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 hover:bg-white/20 border border-sanctuary-mist/25 px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-semibold text-sanctuary-light transition cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {xoCheck.winner
                  ? isTa
                    ? 'மீண்டும் ஆடு'
                    : 'Play Again'
                  : isTa
                  ? 'புது போர்டு'
                  : 'Reset Board'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* GAME 3: DUMB CHARADES */}
      {selectedGame === 'charades' && (() => {
        const item = CHARADES_DECK[charadesIdx % CHARADES_DECK.length];
        const clues = isTa ? item.cluesTa : item.clues;
        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-sanctuary-mist">
              <span className="font-semibold text-sanctuary-dew">
                {isTa ? item.categoryTa : item.category}
              </span>
              <span className="tabular-nums">
                {isTa ? 'மதிப்பெண்' : 'Score'} <strong className="text-sanctuary-light">{charadesScore}</strong>
              </span>
            </div>

            <div className="rounded-xl bg-black/25 border border-sanctuary-mist/20 px-2.5 sm:px-3 py-2 space-y-1">
              {charadesActing ? (
                <p className="text-xs text-sanctuary-mist italic">
                  {isTa ? 'அன்பு நடிக்கத் தயாராகுறான்...' : 'Anbu is getting into character...'}
                </p>
              ) : (
                clues.slice(0, charadesHintLevel + 1).map((clue, idx) => (
                  <p
                    key={idx}
                    className={
                      idx === 0
                        ? 'text-xs sm:text-sm font-semibold text-sanctuary-light'
                        : 'text-[11.5px] sm:text-xs text-sanctuary-mist/90'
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
                  placeholder={isTa ? 'தமிழ் / English-ல பதிலை டைப் பண்ணு...' : 'Type your guess...'}
                  className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-2.5 sm:px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
                />
                <button
                  type="submit"
                  disabled={charadesActing}
                  aria-label="Submit guess"
                  className="inline-flex items-center justify-center rounded-xl sivam-primary-btn text-sanctuary-deep px-3 py-2 text-xs font-bold cursor-pointer shrink-0"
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
                    <span>{isTa ? 'க்ளூ' : 'Hint'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCharadesStatus('revealed');
                      const displayAns = isTa ? item.answerTa : item.answer;
                      speakBanter(
                        isTa
                          ? `ஹாஹா பதில் "${displayAns}"! பரவாயில்லை — அடுத்ததை அடிச்சுத் தூக்கு!`
                          : `Haha it was "${item.answer}"! No worries — next one is all yours!`,
                        { speakAloud: true, moodTag: 'playful' }
                      );
                      onTriggerEmote('laugh');
                    }}
                    className="rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2.5 py-2 text-[11px] font-semibold text-sanctuary-mist cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {isTa ? 'பதில்' : 'Reveal'}
                  </button>
                )}
              </form>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={nextCharades}
                  className="inline-flex items-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep px-3 py-1.5 sm:px-3.5 sm:py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{isTa ? 'அடுத்த படம்' : 'Next Charades'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onStartCustomChatGame(
                      isTa
                        ? 'சைகை விளையாட்டு (நான் க்ளூ தருவேன், அன்பு கண்டுபிடிக்கணும்!)'
                        : 'Dumb Charades (I will act & give clues, Anbu guesses!)'
                    )
                  }
                  className="rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-3 py-1.5 sm:py-2 text-[11px] font-semibold text-sanctuary-light cursor-pointer whitespace-nowrap"
                >
                  {isTa ? 'இப்போ என் டர்ன்!' : 'My turn to act!'}
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* GAME 4: GUESS THE MOVIE */}
      {selectedGame === 'guess_movie' && (() => {
        const item = MOVIE_QUIZ_DECK[movieIdx % MOVIE_QUIZ_DECK.length];
        const clues = isTa ? item.cluesTa : item.clues;
        return (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-sanctuary-mist">
              <span className="font-semibold text-sanctuary-dew">
                {isTa ? `${item.industryTa} சினிமா` : `${item.industry} Cinema`}
              </span>
              <span className="tabular-nums">
                {isTa ? 'மதிப்பெண்' : 'Score'} <strong className="text-sanctuary-light">{movieScore}</strong>
              </span>
            </div>

            <div className="rounded-xl bg-black/25 border border-sanctuary-mist/20 px-2.5 sm:px-3 py-2 space-y-1">
              {clues.slice(0, movieClueIdx + 1).map((clue, idx) => (
                <p key={idx} className="text-[11.5px] sm:text-xs text-sanctuary-light/95 leading-snug">
                  <span className="font-bold text-sanctuary-dew">
                    {isTa ? `க்ளூ ${idx + 1}:` : `Clue ${idx + 1}:`}
                  </span>{' '}
                  {clue}
                </p>
              ))}
            </div>

            {movieStatus === 'playing' ? (
              <form onSubmit={handleMovieSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={movieGuess}
                  onChange={(e) => setMovieGuess(e.target.value)}
                  placeholder={isTa ? 'படத்தின் பெயரைச் சொல்லு...' : 'Guess the movie name...'}
                  className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-2.5 sm:px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
                />
                <button
                  type="submit"
                  aria-label="Submit movie guess"
                  className="inline-flex items-center justify-center rounded-xl sivam-primary-btn text-sanctuary-deep px-3 py-2 text-xs font-bold cursor-pointer shrink-0"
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
                    <span>{isTa ? 'அடுத்த க்ளூ' : 'Clue'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMovieStatus('revealed');
                      const displayAns = isTa ? item.answerTa : item.answer;
                      speakBanter(
                        isTa
                          ? `ஹிஹி பதில் "${displayAns}"! சொன்னவுடனே ஞாபகம் வந்துடுச்சா?`
                          : `Hehe it was "${item.answer}"! Bet you knew it as soon as I said it!`,
                        { speakAloud: true, moodTag: 'playful' }
                      );
                      onTriggerEmote('laugh');
                    }}
                    className="rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2.5 py-2 text-[11px] font-semibold text-sanctuary-mist cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    {isTa ? 'பதில்' : 'Reveal'}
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
                <span>{isTa ? 'அடுத்த படம்' : 'Next Movie'}</span>
              </button>
            )}
          </div>
        );
      })()}

      {/* GAME 5: FIND A WORD (Tamil Antadhi / Word Chain + Scramble) */}
      {selectedGame === 'find_word' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-black/25 border border-sanctuary-mist/20 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setWordMode('chain');
                  speakBanter(
                    isTa
                      ? `சொல் அந்தாதி! "${requiredChainStart}" வரிசையில ஒரு தமிழ் வார்த்தை போடு!`
                      : `Word Chain! Give me a word starting with "${requiredChainStart}"!`,
                    { moodTag: 'ready' }
                  );
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                  wordMode === 'chain'
                    ? 'bg-sanctuary-dew text-sanctuary-deep'
                    : 'text-sanctuary-mist hover:text-sanctuary-light'
                }`}
              >
                {isTa ? 'சொல் அந்தாதி' : 'Word Chain'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setWordMode('scramble');
                  speakBanter(
                    isTa
                      ? 'எழுத்து சேர் போட்டி! 10 செகண்ட்ல கண்டுபிடிப்பியா பார்ப்போம்!'
                      : 'Unscramble time! Bet you crack this in 10 seconds!',
                    { moodTag: 'playful' }
                  );
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                  wordMode === 'scramble'
                    ? 'bg-sanctuary-dew text-sanctuary-deep'
                    : 'text-sanctuary-mist hover:text-sanctuary-light'
                }`}
              >
                {isTa ? 'எழுத்து சேர்' : 'Unscramble'}
              </button>
            </div>
            <span className="text-[11px] text-sanctuary-mist tabular-nums">
              {wordMode === 'chain'
                ? `${isTa ? 'தொடர்' : 'Rally'} ${chainHistory.length}`
                : `${isTa ? 'வெற்றி' : 'Solved'} ${scrambleScore}`}
            </span>
          </div>

          {wordMode === 'chain' ? (
            <>
              <div className="flex items-center gap-1.5 flex-wrap text-xs text-sanctuary-light/95 rounded-xl bg-black/25 border border-sanctuary-mist/20 px-2.5 sm:px-3 py-1.5 sm:py-2">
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
                    <span className="text-sanctuary-dew/80 italic">{isTa ? 'ம்ம்ம்...' : 'mmm...'}</span>
                  </>
                )}
              </div>
              <form onSubmit={handleWordChainSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={chainInput}
                  disabled={chainThinking}
                  onChange={(e) => setChainInput(e.target.value)}
                  placeholder={
                    isTa
                      ? `"${requiredChainStart}" எழுத்தில் தொடங்கும் தமிழ் வார்த்தை...`
                      : `Word starting with "${requiredChainStart}"...`
                  }
                  className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-2.5 sm:px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
                />
                <button
                  type="submit"
                  disabled={chainThinking}
                  aria-label="Submit word"
                  className="inline-flex items-center justify-center rounded-xl sivam-primary-btn text-sanctuary-deep px-3 py-2 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </>
          ) : (() => {
            const taItem = TAMIL_SCRAMBLE_DECK[scrambleIdx % TAMIL_SCRAMBLE_DECK.length];
            const enItem = SCRAMBLE_DECK[scrambleIdx % SCRAMBLE_DECK.length];
            const hintText = isTa ? taItem.hint : enItem.hint;
            const revealAnswer = isTa ? taItem.word : enItem.word;
            return (
              <>
                <div className="rounded-xl bg-black/25 border border-sanctuary-mist/20 px-2.5 sm:px-3 py-2 text-center space-y-1">
                  <p className="text-sm sm:text-base font-extrabold tracking-[0.2em] text-sanctuary-dew">
                    {scrambledLetters}
                  </p>
                  <p className="text-[11px] text-sanctuary-mist/85">
                    {isTa ? 'குறிப்பு:' : 'Hint:'} {hintText}
                  </p>
                </div>
                {!scrambleRevealed ? (
                  <form onSubmit={handleScrambleSubmit} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={scrambleInput}
                      onChange={(e) => setScrambleInput(e.target.value)}
                      placeholder={isTa ? 'சரியான தமிழ் வார்த்தை...' : 'Unscramble the word...'}
                      className="flex-1 min-w-0 rounded-xl bg-black/25 border border-sanctuary-mist/25 px-2.5 sm:px-3 py-2 text-xs text-sanctuary-light placeholder:text-sanctuary-mist/55 focus:outline-none focus:border-sanctuary-dew/60"
                    />
                    <button
                      type="submit"
                      aria-label="Check word"
                      className="inline-flex items-center justify-center rounded-xl sivam-primary-btn text-sanctuary-deep px-3 py-2 text-xs font-bold cursor-pointer shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setScrambleRevealed(true);
                        speakBanter(
                          isTa
                            ? `ஹாஹா பதில் "${revealAnswer}"! அடுத்தது போடுவோமா?`
                            : `Haha it was "${revealAnswer}"! Ready for an easier or tougher one?`,
                          { moodTag: 'playful' }
                        );
                        onTriggerEmote('laugh');
                      }}
                      className="rounded-xl bg-white/10 hover:bg-white/18 border border-sanctuary-mist/20 px-2.5 py-2 text-[11px] font-semibold text-sanctuary-mist cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {isTa ? 'பதில்' : 'Reveal'}
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={nextScramble}
                    className="inline-flex items-center gap-1.5 rounded-xl sivam-primary-btn text-sanctuary-deep px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isTa ? 'அடுத்த வார்த்தை' : 'Next Word'}</span>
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
