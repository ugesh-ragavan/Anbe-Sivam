export type SongVibe = 'romantic' | 'upbeat' | 'chill' | 'nostalgic' | 'feelgood';

export interface AnbuSong {
  id: string;
  title: string;
  artist: string;
  language: 'ta' | 'en' | 'tanglish';
  vibe: SongVibe;
  bpm: number;
  isAnbuFavorite: boolean;
  isUserFavorite?: boolean;
  anbuNote: string;
  introTamil: string;
  introTanglish: string;
  introEnglish: string;
  lyricsTamil?: string;
  lyricsTanglish: string;
  lyricsEnglish?: string;
}

export interface ActiveSongSession {
  id: string;
  title: string;
  artist: string;
  language: 'ta' | 'en' | 'tanglish';
  vibe: SongVibe;
  bpm: number;
  lyrics: string;
  intro: string;
  status: 'loading' | 'playing' | 'ended';
  isAnbuFavorite: boolean;
  isUserFavorite: boolean;
}

export const ANBU_FAVORITE_SONGS: AnbuSong[] = [
  {
    id: 'munbe-vaa',
    title: 'Munbe Vaa',
    artist: 'A.R. Rahman · Sillunu Oru Kaadhal',
    language: 'ta',
    vibe: 'romantic',
    bpm: 78,
    isAnbuFavorite: true,
    anbuNote: 'My all-time favorite late-night Tamil melody — instant peace.',
    introTamil: 'ஆஹா, என் ஆல்-டைம் ஃபேவரைட் பாட்டு! மைக் ஆன் பண்ணிட்டேன், கேளு...',
    introTanglish: 'Aaha, en all-time favorite song! Mic ready machi, kelunga...',
    introEnglish: 'Oh, this is my all-time favorite Tamil melody — alright, here we go...',
    lyricsTamil:
      'முன்பே வா என் அன்பே வா...\nஊனே வா உயிரே வா...\nமுன்பே வா என் அன்பே வா...\nபூ பூவாய் பூப்போம் வா...\nநான் நானா கேட்டேன் என்னை நானே...\nநான் நீயா நெஞ்சம் சொன்னதே...',
    lyricsTanglish:
      'Munbe vaa en anbe vaa...\nOonae vaa uyirae vaa...\nMunbe vaa en anbe vaa...\nPoo poovaai pooppom vaa...\nNaan naana ketten ennai naane...\nNaan neeya nenjam sonnadhe...',
  },
  {
    id: 'kanmani-anbodu',
    title: 'Kanmani Anbodu Kadhalan',
    artist: 'Ilaiyaraaja · Guna',
    language: 'ta',
    vibe: 'nostalgic',
    bpm: 84,
    isAnbuFavorite: true,
    anbuNote: 'Pure Ilaiyaraaja magic — feels like a warm hug in song form.',
    introTamil: 'இளையராஜா சார் மேஜிக் வேணுமா? இதோ ஃபீலோட பாடுறேன்...',
    introTanglish: 'Ilaiyaraaja sir magic-aa? Full feel-oda start panren...',
    introEnglish: 'Classic Ilaiyaraaja magic — one of my absolute favorites, listen...',
    lyricsTamil:
      'கண்மணி அன்போடு காதலன் நான் எழுதும் கடிதமே...\nபொன்மணி உன் வீட்டில் சௌக்கியமா நான் இங்கு சௌக்கியமே...\nமனிதர் உணர்ந்து கொள்ள இது மனிதக் காதல் அல்ல...\nஅதையும் தாண்டி புனிதமானது...',
    lyricsTanglish:
      'Kanmani anbodu kadhalan naan ezhudhum kadidhame...\nPonmani un veettil saukhiyamaa naan ingu saukhiyame...\nManidhar unarndhu kolla idhu manidha kaadhal alla...\nAdhaiyum thaandi punidhamaanadhu...',
  },
  {
    id: 'nenjukkul-peidhidum',
    title: 'Nenjukkul Peidhidum',
    artist: 'Harris Jayaraj · Vaaranam Aayiram',
    language: 'ta',
    vibe: 'chill',
    bpm: 88,
    isAnbuFavorite: true,
    anbuNote: 'Guitar breeze + rain mood — impossible not to smile to this.',
    introTamil: 'வாரணம் ஆயிரம் வைப் ரெடி! ஜில்லுனு ஒரு மெலடி கேளு...',
    introTanglish: 'Vaaranam Aayiram vibe ready! Guitar feel-oda kelunga...',
    introEnglish: 'Pure guitar-breeze Tamil classic — one of my go-to feel-good melodies...',
    lyricsTamil:
      'நெஞ்சுக்குள் பெய்திடும் மாமழை...\nநீருக்குள் மூழ்கிடும் தாமரை...\nசட்டென்று மாறுது வானிலை...\nபெண்ணே உன் மேல் பிழை...\nநில்லாமல் வீசிடும் பேரலை...\nநெஞ்சுக்குள் நீந்திடும் தாரகை...',
    lyricsTanglish:
      'Nenjukkul peidhidum maamazhai...\nNeerukkul moozhgidum thaamarai...\nSattendru maarudhu vaanilai...\nPenne un mel pizhai...\nNillaamal veesidum peralai...\nNenjukkul neendhidum thaaragai...',
  },
  {
    id: 'vaseegara',
    title: 'Vaseegara',
    artist: 'Harris Jayaraj · Minnale',
    language: 'ta',
    vibe: 'romantic',
    bpm: 80,
    isAnbuFavorite: true,
    anbuNote: 'Rainy evening perfection — flute + soul.',
    introTamil: 'மழை ஈவினிங் வைப்! மின்னலே வசீகரா பாடுறேன் கேளு...',
    introTanglish: 'Rainy evening classic! Vaseegara start panren kelunga...',
    introEnglish: 'Rainy evening perfection — singing Vaseegara for you...',
    lyricsTamil:
      'வசீகரா என் நெஞ்சினிக்க...\nஉன் பொன் மடியில் தூங்கினால் போதும்...\nஅதே கணம் என் கண்ணுறங்கா...\nமுன் ஜென்மங்களின் ஏக்கங்கள் தீரும்...',
    lyricsTanglish:
      'Vaseegara en nenjinikka...\nUn pon madiyil thoonginaal podhum...\nAdhe kanam en kannurangaa...\nMun jenmangalin ekkangal theerum...',
  },
  {
    id: 'why-this-kolaveri',
    title: 'Why This Kolaveri Di',
    artist: 'Anirudh · 3',
    language: 'tanglish',
    vibe: 'upbeat',
    bpm: 108,
    isAnbuFavorite: true,
    anbuNote: 'Whenever we need instant Tanglish energy and laughs!',
    introTamil: 'மூட் செட் பண்ணலாமா? கொலவெறி வைப் ஸ்டார்ட்!',
    introTanglish: 'Mood set pannalama? Soup song classic, full energy-oda start!',
    introEnglish: 'Time for some legendary Tanglish energy — let’s go!',
    lyricsTamil:
      'ஒய் திஸ் கொலவெறி கொலவெறி கொலவெறி டி...\nஒய் திஸ் கொலவெறி கொலவெறி கொலவெறி டி...\nரிதம் கரெக்ட்டு... மெயின்டன் ப்ளீஸ்...\nடிஸ்டன்ஸ்-ல மூனு மூனு, மூனு கலரு ஒயிட்டு...\nஒயிட்டு பேக்கிரவுண்ட் நைட்டு நைட்டு, நைட்டு கலரு பிளாக்கு...',
    lyricsTanglish:
      'Yo boys, I am singing song... soup song, flop song...\nWhy this kolaveri kolaveri kolaveri di...\nWhy this kolaveri kolaveri kolaveri di...\nRhythm correct... maintain please...\nDistance-la moon-u moon-u, moon-u color-u white-u...\nWhite background night-u night-u, night-u color-u black-u...',
  },
  {
    id: 'kannaana-kanney',
    title: 'Kannaana Kanney',
    artist: 'D. Imman · Viswasam',
    language: 'ta',
    vibe: 'nostalgic',
    bpm: 76,
    isAnbuFavorite: true,
    anbuNote: 'Pure warmth when you just need a calm, caring song.',
    introTamil: 'ரொம்ப இதமான பாட்டு இது... ரிலாக்ஸா கேளு...',
    introTanglish: 'Romba soft and warm song idhu... relax-aa kelu...',
    introEnglish: 'A super warm Tamil melody to help you unwind...',
    lyricsTamil:
      'கண்ணான கண்ணே கண்ணான கண்ணே...\nஎன் மீது சாய வா...\nபுண்ணான நெஞ்சை பொன்னான கையால்...\nபூ போல நீவ வா...\nநீ தூங்கும் போது உன் நெற்றி மீது...\nமுத்தங்கள் வைக்கணும்...',
    lyricsTanglish:
      'Kannaana kanney kannaana kanney...\nEn meedhu saaya vaa...\nPunnaana nenjai ponnaana kaiyaal...\nPoo pola neeva vaa...\nNee thoongum podhu un netri meedhu...\nMuththangal vaikkanum...',
  },
  {
    id: 'count-on-me',
    title: 'Count on Me',
    artist: 'Bruno Mars',
    language: 'en',
    vibe: 'feelgood',
    bpm: 92,
    isAnbuFavorite: true,
    anbuNote: 'Literally our best-friend theme song.',
    introTamil: 'நம்ம ஃப்ரெண்ட்ஷிப் தீம் சாங் மாதிரி இது! இங்கிலீஷ்ல பாடுறேன் கேளு...',
    introTanglish: 'Namma friendship anthem idhu! English-la paaduren kelu...',
    introEnglish: 'Honestly, this is basically our friendship anthem — here we go...',
    lyricsTanglish:
      'You can count on me like one, two, three...\nI will be there...\nAnd I know when I need it, I can count on you like four, three, two...\nAnd you will be there...\nBecause that is what friends are supposed to do, oh yeah...',
    lyricsEnglish:
      'You can count on me like one, two, three...\nI will be there...\nAnd I know when I need it, I can count on you like four, three, two...\nAnd you will be there...\nBecause that is what friends are supposed to do, oh yeah...',
  },
  {
    id: 'stand-by-me',
    title: 'Stand By Me',
    artist: 'Ben E. King',
    language: 'en',
    vibe: 'chill',
    bpm: 88,
    isAnbuFavorite: true,
    anbuNote: 'Timeless, smooth, and always hits right.',
    introTamil: 'எவர்கிரீன் இங்கிலீஷ் கிளாசிக் இது, ஸ்மூத்தா கேளு...',
    introTanglish: 'Evergreen English classic idhu — smooth-aa kelu...',
    introEnglish: 'Timeless classic right here — warm groove, let’s sing...',
    lyricsTanglish:
      'When the night has come, and the land is dark...\nAnd the moon is the only light we will see...\nNo I will not be afraid, oh I will not be afraid...\nJust as long as you stand, stand by me...\nSo darling, darling, stand by me, oh stand by me...',
    lyricsEnglish:
      'When the night has come, and the land is dark...\nAnd the moon is the only light we will see...\nNo I will not be afraid, oh I will not be afraid...\nJust as long as you stand, stand by me...\nSo darling, darling, stand by me, oh stand by me...',
  },
  {
    id: 'perfect',
    title: 'Perfect',
    artist: 'Ed Sheeran',
    language: 'en',
    vibe: 'romantic',
    bpm: 74,
    isAnbuFavorite: true,
    anbuNote: 'Slow acoustic English vibe for late-night chilling.',
    introTamil: 'ஸ்லோ அக்கௌஸ்டிக் இங்கிலீஷ் சாங்! ரெடி...',
    introTanglish: 'Slow acoustic English vibe! Ready-aa...',
    introEnglish: 'Love this slow acoustic ballad — clearing my throat, here we go...',
    lyricsTanglish:
      'Baby, I am dancing in the dark, with you between my arms...\nBarefoot on the grass, listening to our favorite song...\nWhen you said you looked a mess, I whispered underneath my breath...\nBut you heard it, darling you look perfect tonight...',
    lyricsEnglish:
      'Baby, I am dancing in the dark, with you between my arms...\nBarefoot on the grass, listening to our favorite song...\nWhen you said you looked a mess, I whispered underneath my breath...\nBut you heard it, darling you look perfect tonight...',
  },
  {
    id: 'country-roads',
    title: 'Take Me Home, Country Roads',
    artist: 'John Denver',
    language: 'en',
    vibe: 'feelgood',
    bpm: 94,
    isAnbuFavorite: true,
    anbuNote: 'Best road-trip sing-along ever made.',
    introTamil: 'ரோட்-ட்ரிப் சிங்-அலாங் சாங்! நீயும் சேர்ந்து பாடு...',
    introTanglish: 'Best road-trip sing-along song! Neeyum join panniko...',
    introEnglish: 'Ultimate road-trip sing-along — join in on the chorus!',
    lyricsTanglish:
      'Country roads, take me home...\nTo the place I belong...\nWest Virginia, mountain mama...\nTake me home, country roads...\nAlmost heaven, West Virginia, blue ridge mountains, Shenandoah river...',
    lyricsEnglish:
      'Country roads, take me home...\nTo the place I belong...\nWest Virginia, mountain mama...\nTake me home, country roads...\nAlmost heaven, West Virginia, blue ridge mountains, Shenandoah river...',
  },
];

export interface DetectedSongIntent {
  wantsSing: boolean;
  preferredLang: 'ta' | 'en' | 'tanglish' | 'any';
  wantsUserFav: boolean;
  wantsAnbuFav: boolean;
  requestedTitle: string | null;
}

/**
 * Detects explicit requests for Anbu to sing a song in English, Tamil, or Tanglish.
 */
export function detectSongRequest(rawText: string): DetectedSongIntent {
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();

  const isSingCommand =
    /\b(sing(\s+me)?(\s+a)?(\s+\w+){0,4}\s*song|sing\s+for\s+me|sing\s+something|sing\s+one|sing\s+it|can\s+you\s+sing|please\s+sing|paatu\s*paad|pattu\s*paad|song\s*paad|paadu\s*(da|di|machi|anbu|oru)?|oru\s+paatu|oru\s+pattu)\b/i.test(
      lower
    ) ||
    /(பாட்டு\s*பாடு|பாடுடா|பாடுங்க|பாடு\s*அன்பு|ஒரு\s*பாட்டு|பாடல்\s*பாடு|பாட்டு\s*ஒன்னு)/i.test(text);

  // Also catch "sing <song title>" where title doesn't literally contain the word "song"
  const directSingMatch =
    !isSingCommand &&
    /^(?:hey\s+anbu[,\s]+|anbu[,\s]+)?(?:can\s+you\s+|please\s+|pls\s+)?sing\s+(.{2,60})$/i.exec(text);

  if (!isSingCommand && !directSingMatch) {
    return {
      wantsSing: false,
      preferredLang: 'any',
      wantsUserFav: false,
      wantsAnbuFav: false,
      requestedTitle: null,
    };
  }

  const preferredLang: 'ta' | 'en' | 'tanglish' | 'any' =
    /(english|ஆங்கில|இங்கிலீஷ்)/i.test(text)
      ? 'en'
      : /(tanglish|தங்கிலிஷ்)/i.test(text)
      ? 'tanglish'
      : /(tamil|தமிழ்|kollywood|ilaiyaraaja|rahman|anirudh|harris|yuvan|spb)/i.test(text) ||
        /[\u0B80-\u0BFF]/.test(text)
      ? 'ta'
      : 'any';

  const wantsUserFav = /\b(my\s+fav(ou?rite)?|en\s+fav|என்\s*ஃபேவரைட்|எனக்கு\s*பிடிச்ச)\b/i.test(text);
  const wantsAnbuFav = /\b(your\s+fav(ou?rite)?|un\s+fav|உன்\s*ஃபேவரைட்|உனக்கு\s*பிடிச்ச)\b/i.test(text);

  // Try extracting an explicit song title
  let requestedTitle: string | null = null;
  const quoted = /["“'‘]([^"”'’]{2,55})["”'’]/.exec(text);
  if (quoted?.[1]) {
    requestedTitle = quoted[1].trim();
  } else {
    const cleanAfterSing =
      (Array.isArray(directSingMatch) ? directSingMatch[1]?.trim() : '') ||
      /(?:sing(?:\s+me)?|paadu|பாடு)\s+(?:the\s+song\s+)?(.{2,60})$/i.exec(text)?.[1]?.trim() ||
      '';
    const stripped = cleanAfterSing
      .replace(/^(a|an|one|some|any|me\s+a|for\s+me)\s+/i, '')
      .replace(/\b(song|songs|please|pls|for me|for us|right now|anbu|machi|da|di|in tamil|in english|tamil|english)\b/gi, '')
      .replace(/[?!.]+$/g, '')
      .trim();
    if (
      stripped.length >= 2 &&
      !/^(my|your|fav|favorite|favourite|something|anything|nice|good|melody|romantic|sad|happy|celebration|victory|kuthu|love|chill|oru|paatu|pattu|பாட்டு|ஒரு)$/i.test(
        stripped
      )
    ) {
      requestedTitle = stripped;
    }
  }

  return {
    wantsSing: true,
    preferredLang,
    wantsUserFav,
    wantsAnbuFav,
    requestedTitle,
  };
}

export function findBuiltInSongByTitle(query: string): AnbuSong | null {
  const q = query.toLowerCase().replace(/[^a-z0-9\u0B80-\u0BFF\s]/g, '').trim();
  if (!q) return null;
  return (
    ANBU_FAVORITE_SONGS.find((s) => {
      const t = s.title.toLowerCase();
      const a = s.artist.toLowerCase();
      return t.includes(q) || q.includes(t) || (q.length >= 4 && a.includes(q));
    }) || null
  );
}

export function pickBuiltInFavoriteSong(opts: {
  preferredLang?: 'ta' | 'en' | 'tanglish' | 'any';
  excludeId?: string | null;
  moodHint?: string;
}): AnbuSong {
  const { preferredLang = 'any', excludeId = null, moodHint = '' } = opts;
  let pool = ANBU_FAVORITE_SONGS.filter((s) => s.id !== excludeId);
  if (preferredLang === 'en') {
    pool = pool.filter((s) => s.language === 'en');
  } else if (preferredLang === 'ta' || preferredLang === 'tanglish') {
    pool = pool.filter((s) => s.language === 'ta' || s.language === 'tanglish');
  }
  if (pool.length === 0) pool = ANBU_FAVORITE_SONGS;

  const hint = moodHint.toLowerCase();
  if (/(celebrat|victory|happy|party|kuthu|fun|dance|upbeat|hype)/.test(hint)) {
    const upbeat = pool.filter((s) => s.vibe === 'upbeat' || s.vibe === 'feelgood');
    if (upbeat.length > 0) pool = upbeat;
  } else if (/(love|romantic|kadhal|kaathal|melody|rain|night)/.test(hint)) {
    const rom = pool.filter((s) => s.vibe === 'romantic' || s.vibe === 'chill');
    if (rom.length > 0) pool = rom;
  } else if (/(sad|tired|calm|sleep|lullaby|miss|nostalg)/.test(hint)) {
    const soft = pool.filter((s) => s.vibe === 'nostalgic' || s.vibe === 'chill');
    if (soft.length > 0) pool = soft;
  }

  return pool[Math.floor(Math.random() * pool.length)] || ANBU_FAVORITE_SONGS[0];
}

export function formatSongLyricsForLanguage(
  song: AnbuSong,
  convMode: 'auto' | 'en' | 'ta' | 'tanglish'
): { intro: string; lyrics: string; ttsLang: string } {
  if (song.language === 'en') {
    return {
      intro:
        convMode === 'ta'
          ? song.introTamil
          : convMode === 'tanglish'
          ? song.introTanglish
          : song.introEnglish,
      lyrics: song.lyricsEnglish || song.lyricsTanglish,
      ttsLang: 'en-IN',
    };
  }
  if (convMode === 'ta' && song.lyricsTamil) {
    return {
      intro: song.introTamil,
      lyrics: song.lyricsTamil,
      ttsLang: 'ta-IN',
    };
  }
  if (convMode === 'tanglish') {
    return {
      intro: song.introTanglish,
      lyrics: song.lyricsTanglish,
      ttsLang: 'tanglish',
    };
  }
  // Auto / English mode asking for a Tamil song: use Tamil script if available so TTS nails Tamil pronunciation cleanly
  return {
    intro: convMode === 'en' ? song.introEnglish : song.introTanglish,
    lyrics: song.lyricsTamil || song.lyricsTanglish,
    ttsLang: song.lyricsTamil ? 'ta-IN' : 'tanglish',
  };
}

/**
 * Warm acoustic Web Audio accompaniment synthesizer (soft electric piano chords + gentle melody arpeggio)
 * that plays softly beneath Anbu's singing voice so every song genuinely has musical tune & atmosphere.
 */
interface VibeMusicSpec {
  chords: number[][]; // Hz frequencies per bar
  melody: number[]; // Gentle counter-melody notes (Hz)
  defaultBpm: number;
  wave: OscillatorType;
  addBeat: boolean;
}

const VIBE_MUSIC_SPECS: Record<SongVibe, VibeMusicSpec> = {
  romantic: {
    // Warm Dmaj7 -> Bm7 -> Gmaj7 -> A7 (soulful Kollywood/ballad progression)
    chords: [
      [146.83, 220.0, 277.18, 369.99],
      [123.47, 185.0, 220.0, 293.66],
      [196.0, 246.94, 293.66, 369.99],
      [110.0, 164.81, 220.0, 277.18],
    ],
    melody: [587.33, 554.37, 493.88, 440.0, 369.99, 440.0, 493.88, 554.37],
    defaultBpm: 78,
    wave: 'sine',
    addBeat: false,
  },
  nostalgic: {
    // Cmaj7 -> Am7 -> Fmaj7 -> G6 (warm Ilaiyaraaja/acoustic feel)
    chords: [
      [130.81, 196.0, 246.94, 329.63],
      [110.0, 164.81, 220.0, 261.63],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 329.63],
    ],
    melody: [523.25, 493.88, 440.0, 392.0, 329.63, 392.0, 440.0, 493.88],
    defaultBpm: 82,
    wave: 'triangle',
    addBeat: false,
  },
  chill: {
    // Em7 -> Cmaj7 -> Gmaj7 -> Dsus2 (guitar breeze vibe)
    chords: [
      [164.81, 246.94, 293.66, 392.0],
      [130.81, 196.0, 246.94, 329.63],
      [196.0, 246.94, 293.66, 369.99],
      [146.83, 220.0, 293.66, 329.63],
    ],
    melody: [392.0, 440.0, 493.88, 587.33, 493.88, 440.0, 392.0, 329.63],
    defaultBpm: 88,
    wave: 'triangle',
    addBeat: true,
  },
  feelgood: {
    // G -> D -> Em -> C (warm best-friend sing-along chords)
    chords: [
      [196.0, 246.94, 293.66, 392.0],
      [146.83, 220.0, 293.66, 369.99],
      [164.81, 246.94, 329.63, 392.0],
      [130.81, 196.0, 261.63, 329.63],
    ],
    melody: [392.0, 493.88, 587.33, 659.25, 587.33, 493.88, 440.0, 392.0],
    defaultBpm: 94,
    wave: 'triangle',
    addBeat: true,
  },
  upbeat: {
    // Am -> F -> C -> G (bouncy kuthu/fun rhythm)
    chords: [
      [110.0, 164.81, 220.0, 261.63],
      [174.61, 220.0, 261.63, 349.23],
      [130.81, 196.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ],
    melody: [440.0, 523.25, 587.33, 659.25, 587.33, 523.25, 493.88, 440.0],
    defaultBpm: 108,
    wave: 'triangle',
    addBeat: true,
  },
};

export class AnbuSongAccompaniment {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private running = false;

  public start(vibe: SongVibe = 'romantic', bpm?: number): void {
    this.stop(true);
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const master = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1850;
      filter.Q.value = 0.7;

      // Soft, warm level so Anbu's singing voice is always crystal clear in front
      master.gain.setValueAtTime(0.001, ctx.currentTime);
      master.gain.linearRampToValueAtTime(0.16, ctx.currentTime + 0.55);

      filter.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.running = true;

      const spec = VIBE_MUSIC_SPECS[vibe] || VIBE_MUSIC_SPECS.romantic;
      const effectiveBpm = Math.max(66, Math.min(126, bpm || spec.defaultBpm));
      const beatSec = 60 / effectiveBpm;
      const stepMs = Math.round((beatSec / 2) * 1000); // Eighth-note musical grid
      let step = 0;

      const playTone = (
        freq: number,
        startOffset: number,
        duration: number,
        gainPeak: number,
        type: OscillatorType
      ) => {
        if (!this.ctx || !this.running) return;
        const now = this.ctx.currentTime + startOffset;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(gainPeak, now + 0.045);
        g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        osc.stop(now + duration + 0.04);
      };

      const playSoftPerc = () => {
        if (!this.ctx || !this.running) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(118, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.18, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        osc.stop(now + 0.16);
      };

      const tick = () => {
        if (!this.running || !this.ctx) return;
        const barIdx = Math.floor(step / 8) % spec.chords.length;
        const stepInBar = step % 8;
        const chord = spec.chords[barIdx];

        // On beat 1 of each bar, play warm sustained chord pad
        if (stepInBar === 0) {
          chord.forEach((hz, idx) => {
            playTone(hz, idx * 0.035, beatSec * 3.8, 0.14 / Math.sqrt(chord.length), 'sine');
          });
        }

        // Gentle acoustic arpeggio pluck on every 2nd eighth-note
        if (stepInBar % 2 === 0) {
          const arpNote = chord[(stepInBar / 2) % chord.length] * 2;
          playTone(arpNote, 0, beatSec * 1.15, 0.085, spec.wave);
        }

        // Soft flute/bell counter-melody note on beats 1 and 3
        if (stepInBar === 0 || stepInBar === 4) {
          const melIdx = (barIdx * 2 + (stepInBar === 4 ? 1 : 0)) % spec.melody.length;
          playTone(spec.melody[melIdx], 0.02, beatSec * 1.65, 0.065, 'sine');
        }

        // Subtle warm pulse on upbeat/chill tracks
        if (spec.addBeat && (stepInBar === 0 || stepInBar === 4)) {
          playSoftPerc();
        }

        step++;
      };

      tick();
      this.timer = window.setInterval(tick, stepMs);
    } catch {
      this.stop(true);
    }
  }

  public stop(immediate = false): void {
    this.running = false;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const ctx = this.ctx;
    const master = this.masterGain;
    this.ctx = null;
    this.masterGain = null;
    if (!ctx) return;

    if (immediate || !master) {
      try {
        void ctx.close();
      } catch {
        // ignore
      }
      return;
    }

    try {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(0.001, master.gain.value), now);
      master.gain.linearRampToValueAtTime(0.0001, now + 0.55);
      window.setTimeout(() => {
        try {
          void ctx.close();
        } catch {
          // ignore
        }
      }, 620);
    } catch {
      try {
        void ctx.close();
      } catch {
        // ignore
      }
    }
  }
}
