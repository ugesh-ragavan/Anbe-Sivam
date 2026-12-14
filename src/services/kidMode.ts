import type {
  ConversationLanguageMode,
  KidModeConfig,
  SivamDatabase,
  TranscriptEntry,
} from '../types';
import type { AnbuSong } from './anbuSongs';

export const DEFAULT_KID_MODE_CONFIG: KidModeConfig = {
  enabled: false,
  childName: '',
  parentMission: '',
  missionRefusalCount: 0,
  missionStatus: 'idle',
  parentExitPin: '',
  requireParentExitGate: true,
};

export function normalizeKidModeConfig(raw?: Partial<KidModeConfig> | null): KidModeConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_KID_MODE_CONFIG };
  const parentMission = typeof raw.parentMission === 'string' ? raw.parentMission.trim().slice(0, 180) : '';
  const rawStatus = raw.missionStatus;
  const missionStatus: KidModeConfig['missionStatus'] =
    rawStatus === 'active' || rawStatus === 'resolved' || rawStatus === 'deferred'
      ? rawStatus
      : parentMission
      ? 'active'
      : 'idle';
  return {
    enabled: Boolean(raw.enabled),
    childName: typeof raw.childName === 'string' ? raw.childName.trim().slice(0, 40) : '',
    parentMission,
    missionRefusalCount: Math.max(
      0,
      Math.min(5, Number.isFinite(Number(raw.missionRefusalCount)) ? Number(raw.missionRefusalCount) : 0)
    ),
    missionStatus: parentMission ? (missionStatus === 'idle' ? 'active' : missionStatus) : missionStatus === 'active' ? 'idle' : missionStatus,
    parentExitPin:
      typeof raw.parentExitPin === 'string'
        ? raw.parentExitPin.replace(/[^0-9]/g, '').slice(0, 4)
        : '',
    requireParentExitGate:
      typeof raw.requireParentExitGate === 'boolean' ? raw.requireParentExitGate : true,
  };
}

export interface ParentMissionPreset {
  id: string;
  shortLabel: string;
  template: (childName: string) => string;
}

export const PARENT_MISSION_PRESETS: ParentMissionPreset[] = [
  {
    id: 'haircut',
    shortLabel: 'Haircut',
    template: (name) => `Convince ${name || 'kiddo'} to get a super cool haircut`,
  },
  {
    id: 'brush',
    shortLabel: 'Brush teeth',
    template: (name) => `Encourage ${name || 'kiddo'} to brush teeth with sparkly bubbles`,
  },
  {
    id: 'dinner',
    shortLabel: 'Eat dinner',
    template: (name) => `Help ${name || 'kiddo'} finish a yummy dinner for superhero energy`,
  },
  {
    id: 'bedtime',
    shortLabel: 'Bedtime',
    template: (name) => `Help ${name || 'kiddo'} get cozy and ready for bedtime sleep`,
  },
  {
    id: 'medicine',
    shortLabel: 'Take medicine',
    template: (name) => `Cheer ${name || 'kiddo'} on to take medicine bravely`,
  },
  {
    id: 'tidy',
    shortLabel: 'Tidy toys',
    template: (name) => `Make tidying up toys a fun race for ${name || 'kiddo'}`,
  },
];

export interface KidQuickPulse {
  label: string;
  prompt: string;
  rhymeId?: string;
}

export const KID_QUICK_PULSES: KidQuickPulse[] = [
  { label: 'Nila Nila Odi Vaa', prompt: 'Sing Nila Nila Odi Vaa', rhymeId: 'nila-nila-odi-vaa' },
  { label: 'Twinkle Twinkle', prompt: 'Sing Twinkle Twinkle Little Star', rhymeId: 'twinkle-twinkle' },
  { label: 'Tell me a story', prompt: 'Tell me a fun short interactive story!' },
  { label: 'Dosai Amma Dosai', prompt: 'Sing Dosai Amma Dosai', rhymeId: 'dosai-amma-dosai' },
  { label: 'Wheels on the Bus', prompt: 'Sing Wheels on the Bus', rhymeId: 'wheels-on-the-bus' },
  { label: 'Baby Shark', prompt: 'Sing Baby Shark', rhymeId: 'baby-shark' },
  { label: 'Kai Veesamma', prompt: 'Sing Kai Veesamma Kai Veesu', rhymeId: 'kai-veesamma' },
  { label: 'Yaanai Yaanai', prompt: 'Sing Yaanai Yaanai', rhymeId: 'yaanai-yaanai' },
];

export const KID_RHYMES: AnbuSong[] = [
  // ── Classic Tamil Rhymes ──
  {
    id: 'nila-nila-odi-vaa',
    title: 'Nila Nila Odi Vaa',
    artist: 'Classic Tamil Rhyme',
    language: 'ta',
    vibe: 'feelgood',
    bpm: 96,
    isAnbuFavorite: true,
    anbuNote: 'Happy moonbeam rhyme for clapping and waving at the sky!',
    introTamil: 'வாவ்! நிலாவைக் கூப்பிடலாமா? கை தட்டி சேர்ந்து பாடு... ஒன், டூ, த்ரீ!',
    introTanglish: 'Yay! Nila-va koopidalama? Kai thatti serndhu paadu... one, two, three!',
    introEnglish: 'Yay! Let us call the shiny moon together — clap your hands, one, two, three!',
    lyricsTamil:
      'நிலா நிலா ஓடி வா...\nநில்லாமல் ஓடி வா...\nமலை மீது ஏறி வா...\nமல்லிகைப் பூ கொண்டு வா...\nவட்ட வட்ட நிலாவே...\nவண்ண வண்ண நிலாவே...\nபட்டுப் போல ஒளி வீசி...\nபக்கத்திலே ஓடி வா!',
    lyricsTanglish:
      'Nila nila odi vaa...\nNillaamal odi vaa...\nMalai meedhu yeri vaa...\nMalligai poo kondu vaa...\nVatta vatta nilaave...\nVanna vanna nilaave...\nPattu pola oli veesi...\nPakkathile odi vaa!',
  },
  {
    id: 'kai-veesamma-kai-veesu',
    title: 'Kai Veesamma Kai Veesu',
    artist: 'Classic Tamil Rhyme',
    language: 'ta',
    vibe: 'upbeat',
    bpm: 104,
    isAnbuFavorite: true,
    anbuNote: 'Swing your arms and march happily together!',
    introTamil: 'சூப்பர்! கையை வீசி ஜாலியா பாடலாமா? ரெடி ஸ்டெடி கோ!',
    introTanglish: 'Super! Kai-ya veesi jolly-aa paadalama? Ready steady go!',
    introEnglish: 'Woohoo! Swing your arms side to side with me — ready, steady, go!',
    lyricsTamil:
      'கை வீசம்மா கை வீசு...\nபள்ளிக்குப் போகலாம் கை வீசு...\nபாடம் படிக்கலாம் கை வீசு...\nகனிவுடன் பழகலாம் கை வீசு...\nகடைக்குப் போகலாம் கை வீசு...\nமிட்டாய் வாங்கலாம் கை வீசு...\nமெதுவாய்த் தின்னலாம் கை வீசு...\nகை வீசம்மா கை வீசு!',
    lyricsTanglish:
      'Kai veesamma kai veesu...\nPallikku pogalaam kai veesu...\nPaadam padikkalaam kai veesu...\nKanivudan pazhagalaam kai veesu...\nKadaikku pogalaam kai veesu...\nMittaai vaangalaam kai veesu...\nMedhuvaai thinnalaam kai veesu...\nKai veesamma kai veesu!',
  },
  {
    id: 'chinna-chinna-aasai',
    title: 'Chinna Chinna Aasai',
    artist: 'A.R. Rahman · Joyful Tamil Classic',
    language: 'ta',
    vibe: 'feelgood',
    bpm: 98,
    isAnbuFavorite: true,
    anbuNote: 'Magical butterflies, stars, and little happy wishes!',
    introTamil: 'ஆஹா, பட்டாம்பூச்சி மாதிரி பறக்கலாமா? சின்ன சின்ன ஆசை பாடுறேன் கேளு!',
    introTanglish: 'Aaha, butterfly maadhiri parakkalama? Chinna chinna aasai paaduren kelu!',
    introEnglish: 'Ooh, let us flutter like happy little butterflies — here comes Chinna Chinna Aasai!',
    lyricsTamil:
      'சின்ன சின்ன ஆசை... சிறகடிக்கும் ஆசை...\nமுத்து முத்து ஆசை... முடிந்து வைத்த ஆசை...\nவெண்ணிலவு தொட்டு... முத்தமிட ஆசை...\nஎன்னை இந்த பூமி... சுற்றி வர ஆசை!\nசின்ன சின்ன ஆசை... சிறகடிக்கும் ஆசை!',
    lyricsTanglish:
      'Chinna chinna aasai... siragadikkum aasai...\nMuththu muththu aasai... mudindhu vaiththa aasai...\nVennilavu thottu... muththamida aasai...\nEnnai indha bhoomi... sutri vara aasai!\nChinna chinna aasai... siragadikkum aasai!',
  },
  {
    id: 'dosai-amma-dosai',
    title: 'Dosai Amma Dosai',
    artist: 'Classic Tamil Rhyme',
    language: 'ta',
    vibe: 'upbeat',
    bpm: 106,
    isAnbuFavorite: true,
    anbuNote: 'Yummy sizzling dosas for the whole family — shhh-shhh!',
    introTamil: 'ம்ம்ம் சுடச்சுட தோசை! ச்ச்-ச்ச்னு தோசை ஊத்திப் பாடலாமா?',
    introTanglish: 'Mmm suda suda dosai! Shhh-shhh nu dosai oothi paadalama?',
    introEnglish: 'Yum! Sizzling hot dosa time — shhh-shhh on the pan, sing with me!',
    lyricsTamil:
      'தோசையம்மா தோசை...\nஅம்மா சுட்ட தோசை...\nஅரிசி மாவு உளுந்து மாவு...\nகலந்து சுட்ட தோசை!\nஅப்பாவுக்கு நான்கு...\nஅம்மாவுக்கு மூன்று...\nஅண்ணனுக்கு இரண்டு...\nபாப்பாவுக்கு ஒன்று!\nதின்னத் தின்ன ஆசை...\nதிருப்பிப் போட தோசை!',
    lyricsTanglish:
      'Dosai amma dosai...\nAmma sutta dosai...\nArisi maavu ulundhu maavu...\nKalandhu sutta dosai!\nAppaavukku naangu...\nAmmaavukku moondru...\nAnnanukku irandu...\nPaappaavukku ondru!\nThinnath thinna aasai...\nThiruppi poda dosai!',
  },
  {
    id: 'yaanai-yaanai',
    title: 'Yaanai Yaanai',
    artist: 'Classic Tamil Rhyme',
    language: 'ta',
    vibe: 'upbeat',
    bpm: 102,
    isAnbuFavorite: true,
    anbuNote: 'Stomp stomp like a friendly baby elephant — PAAA-WOOO!',
    introTamil: 'டொம் டொம்! குட்டி யானை மாதிரி நடந்து பாடலாமா? பாஆஆ-வூ!',
    introTanglish: 'Thump thump! Kutti yaanai maadhiri nadandhu paadalama? Paaa-wooo!',
    introEnglish: 'Stomp, stomp! Let us march like a happy baby elephant — trumpet sound, paaa-wooo!',
    lyricsTamil:
      'யானை யானை அழகர் யானை...\nஅசைந்து ஆடி வரும் யானை!\nகுட்டி யானை கொம்பு யானை...\nகரும்பு தின்னும் செல்ல யானை!\nதும்பிக்கை தூக்கி சிரிக்கும் யானை...\nடொம் டொம் என்று நடக்கும் யானை!',
    lyricsTanglish:
      'Yaanai yaanai azhagar yaanai...\nAsaindhu aadi varum yaanai!\nKutti yaanai kombu yaanai...\nKarumbu thinnum chella yaanai!\nThumbikkai thookki sirikkum yaanai...\nThump thump endru nadakkum yaanai!',
  },

  // ── Classic English Rhymes ──
  {
    id: 'twinkle-twinkle',
    title: 'Twinkle Twinkle Little Star',
    artist: 'Classic Nursery Rhyme',
    language: 'en',
    vibe: 'chill',
    bpm: 84,
    isAnbuFavorite: true,
    anbuNote: 'Wiggle your fingers like sparkly stars in the night sky!',
    introTamil: 'வாவ்! நட்சத்திரம் மாதிரி விரல்களை ஆட்டிப் பாடலாமா? ரெடி!',
    introTanglish: 'Yay! Sparkly stars maadhiri fingers wiggle panni paadalama? Ready!',
    introEnglish: 'Yay! Wiggle your fingers like sparkly little stars — here we go!',
    lyricsTanglish:
      'Twinkle, twinkle, little star...\nHow I wonder what you are!\nUp above the world so high...\nLike a diamond in the sky!\nTwinkle, twinkle, little star...\nHow I wonder what you are!',
    lyricsEnglish:
      'Twinkle, twinkle, little star...\nHow I wonder what you are!\nUp above the world so high...\nLike a diamond in the sky!\nTwinkle, twinkle, little star...\nHow I wonder what you are!',
  },
  {
    id: 'wheels-on-the-bus',
    title: 'Wheels on the Bus',
    artist: 'Classic Nursery Rhyme',
    language: 'en',
    vibe: 'upbeat',
    bpm: 108,
    isAnbuFavorite: true,
    anbuNote: 'Roll your hands round and round — beep beep beep!',
    introTamil: 'பீப் பீப்! பஸ் சக்கரம் மாதிரி கையைச் சுத்திப் பாடலாமா?',
    introTanglish: 'Beep beep! Bus wheels maadhiri hands round-aa suththi paadalama?',
    introEnglish: 'Beep beep! Roll your hands round and round on the big happy bus — let us go!',
    lyricsTanglish:
      'The wheels on the bus go round and round...\nRound and round, round and round!\nThe wheels on the bus go round and round, all through the town!\nThe horn on the bus goes beep, beep, beep...\nBeep, beep, beep, beep, beep, beep!\nThe wipers on the bus go swish, swish, swish, all through the town!',
    lyricsEnglish:
      'The wheels on the bus go round and round...\nRound and round, round and round!\nThe wheels on the bus go round and round, all through the town!\nThe horn on the bus goes beep, beep, beep...\nBeep, beep, beep, beep, beep, beep!\nThe wipers on the bus go swish, swish, swish, all through the town!',
  },
  {
    id: 'johny-johny',
    title: 'Johny Johny Yes Papa',
    artist: 'Classic Nursery Rhyme',
    language: 'en',
    vibe: 'upbeat',
    bpm: 104,
    isAnbuFavorite: true,
    anbuNote: 'Giggle time — ha ha ha!',
    introTamil: 'ஹிஹி! ஜானி ஜானி சிரிச்சுட்டே பாடலாமா? ரெடி!',
    introTanglish: 'Hehe! Giggle time — Johny Johny serndhu paadalama? Ready!',
    introEnglish: 'Hehe, giggle time! Sing Johny Johny with your biggest smile — ready!',
    lyricsTanglish:
      'Johny, Johny...\nYes, Papa!\nEating sugar?\nNo, Papa!\nTelling lies?\nNo, Papa!\nOpen your mouth...\nHa, ha, ha!',
    lyricsEnglish:
      'Johny, Johny...\nYes, Papa!\nEating sugar?\nNo, Papa!\nTelling lies?\nNo, Papa!\nOpen your mouth...\nHa, ha, ha!',
  },
  {
    id: 'baby-shark',
    title: 'Baby Shark',
    artist: 'Classic Kids Dance Song',
    language: 'en',
    vibe: 'upbeat',
    bpm: 112,
    isAnbuFavorite: true,
    anbuNote: 'Snap your little shark fins — doo doo doo doo doo doo!',
    introTamil: 'வூஹூ! குட்டி ஷார்க் டான்ஸ் ஆடலாமா? டூ டூ டூ!',
    introTanglish: 'Woohoo! Baby shark dance ready-aa? Hands clap panni start!',
    introEnglish: 'Woohoo! Get your little shark hands ready — snap snap, let us dance!',
    lyricsTanglish:
      'Baby shark, doo doo doo doo doo doo!\nBaby shark, doo doo doo doo doo doo!\nBaby shark, doo doo doo doo doo doo, Baby shark!\nMommy shark, doo doo doo doo doo doo!\nDaddy shark, doo doo doo doo doo doo!\nLet us go dance, doo doo doo doo doo doo, Yay!',
    lyricsEnglish:
      'Baby shark, doo doo doo doo doo doo!\nBaby shark, doo doo doo doo doo doo!\nBaby shark, doo doo doo doo doo doo, Baby shark!\nMommy shark, doo doo doo doo doo doo!\nDaddy shark, doo doo doo doo doo doo!\nLet us go dance, doo doo doo doo doo doo, Yay!',
  },
  {
    id: 'baa-baa-black-sheep',
    title: 'Baa Baa Black Sheep',
    artist: 'Classic Nursery Rhyme',
    language: 'en',
    vibe: 'feelgood',
    bpm: 96,
    isAnbuFavorite: true,
    anbuNote: 'Fluffy sheep counting one, two, three bags full!',
    introTamil: 'பஞ்சு மாதிரி ஆட்டுக்குட்டி பாட்டு பாடலாமா? பாஆஆ பாஆஆ!',
    introTanglish: 'Fluffy sheep song paadalama? Baa baa! Ready!',
    introEnglish: 'Baa baa! Let us sing about the fluffy friendly sheep — one, two, three!',
    lyricsTanglish:
      'Baa, baa, black sheep, have you any wool?\nYes sir, yes sir, three bags full!\nOne for the master, and one for the dame...\nAnd one for the little friend who lives down the lane!\nBaa, baa, black sheep, have you any wool?\nYes sir, yes sir, three bags full!',
    lyricsEnglish:
      'Baa, baa, black sheep, have you any wool?\nYes sir, yes sir, three bags full!\nOne for the master, and one for the dame...\nAnd one for the little friend who lives down the lane!\nBaa, baa, black sheep, have you any wool?\nYes sir, yes sir, three bags full!',
  },
];

export function findKidRhymeByQuery(rawQuery: string): AnbuSong | null {
  const q = String(rawQuery || '').toLowerCase().trim();
  if (!q) return null;

  const aliases: Array<{ id: string; re: RegExp }> = [
    { id: 'nila-nila-odi-vaa', re: /(nila\s*nila|நிலா\s*நிலா|odi\s*vaa|ஓடி\s*வா)/i },
    { id: 'kai-veesamma-kai-veesu', re: /(kai\s*vees|கை\s*வீச)/i },
    { id: 'chinna-chinna-aasai', re: /(chinna\s*chinna|சின்ன\s*சின்ன)/i },
    { id: 'dosai-amma-dosai', re: /(dosai|dosa\s*amma|தோசை)/i },
    { id: 'yaanai-yaanai', re: /(yaanai|yanai|elephant\s*(rhyme|song)|யானை)/i },
    { id: 'twinkle-twinkle', re: /(twinkle|little\s*star)/i },
    { id: 'wheels-on-the-bus', re: /(wheels\s*on\s*the\s*bus|bus\s*(song|rhyme))/i },
    { id: 'johny-johny', re: /(johny|johnny|yes\s*papa|eating\s*sugar)/i },
    { id: 'baby-shark', re: /(baby\s*shark|shark\s*(song|rhyme)|doo\s*doo)/i },
    { id: 'baa-baa-black-sheep', re: /(baa\s*baa|black\s*sheep)/i },
  ];

  for (const a of aliases) {
    if (a.re.test(q)) {
      const found = KID_RHYMES.find((r) => r.id === a.id);
      if (found) return found;
    }
  }
  return (
    KID_RHYMES.find(
      (r) => r.title.toLowerCase().includes(q) || q.includes(r.title.toLowerCase())
    ) || null
  );
}

export function pickKidRhyme(params?: {
  preferredLang?: 'ta' | 'en' | 'tanglish' | 'any';
  excludeId?: string | null;
}): AnbuSong {
  const lang = params?.preferredLang || 'any';
  const excludeId = params?.excludeId || null;
  let pool = KID_RHYMES.filter((r) => r.id !== excludeId);
  if (lang === 'en') {
    const enPool = pool.filter((r) => r.language === 'en');
    if (enPool.length > 0) pool = enPool;
  } else if (lang === 'ta' || lang === 'tanglish') {
    const taPool = pool.filter((r) => r.language === 'ta');
    if (taPool.length > 0) pool = taPool;
  }
  return pool[Math.floor(Math.random() * pool.length)] || KID_RHYMES[0];
}

export function detectKidRhymeRequest(rawText: string): {
  wantsRhyme: boolean;
  matchedRhyme: AnbuSong | null;
  preferredLang: 'ta' | 'en' | 'tanglish' | 'any';
} {
  const text = String(rawText || '').trim();
  const matchedRhyme = findKidRhymeByQuery(text);
  const preferredLang: 'ta' | 'en' | 'tanglish' | 'any' =
    /(english|ஆங்கில|இங்கிலீஷ்)/i.test(text)
      ? 'en'
      : /(tanglish|தங்கிலிஷ்)/i.test(text)
      ? 'tanglish'
      : /(tamil|தமிழ்)/i.test(text) || /[\u0B80-\u0BFF]/.test(text)
      ? 'ta'
      : 'any';

  if (matchedRhyme) {
    return { wantsRhyme: true, matchedRhyme, preferredLang };
  }

  const genericRhymeAsk =
    /\b(rhyme|rhymes|nursery|lullaby|sing\s+(me\s+)?(a\s+)?(song|rhyme)|paatu|pattu|paadu)\b|(பாட்டு|பாடு|ரைம்ஸ்)/i.test(
      text
    );

  return {
    wantsRhyme: genericRhymeAsk,
    matchedRhyme: null,
    preferredLang,
  };
}

/**
 * Detects when a child refuses, protests, or expresses fear/upset/crying during an active Parent Mission
 * so the 3-Strike Trust Rule can count strikes reliably across English, Tamil, and Tanglish.
 */
export function detectKidRefusalOrDistress(rawText: string): boolean {
  const text = String(rawText || '').trim();
  if (!text) return false;
  const lower = text.toLowerCase();

  // Ignore playful rhyme lyrics ("no papa")
  if (/no[\s,]+papa/i.test(lower)) return false;

  const englishRefusalOrDistress =
    /\b(no+|nope|nah|never|don'?t\s+want|do\s+not\s+want|won'?t|will\s+not|i\s+hate|hate\s+it|stop\s+(asking|talking|it)|leave\s+me|go\s+away|not\s+now|scared|afraid|crying|cry|wanna\s+cry|hurt|hurts|pain|i\s+said\s+no|no\s+way|don'?t\s+like)\b/i.test(
      lower
    );

  const tanglishRefusalOrDistress =
    /\b(venda|vendam|venam|vena+|maaten|matten|poda|podi|ponga|bayama|bayam|azhuguren|azhuga|valikudhu|pidikkala|pidikala|ippo\s+vena|mudiyadhu|mudiyathu)\b/i.test(
      lower
    );

  const tamilRefusalOrDistress =
    /(வேண்டாம்|வேணாம்|வேணா|மாட்டேன்|போடா|போடி|போங்க|பயமா|பயம்|அழுகிறேன்|அழுகை|வலிக்குது|பிடிக்கல|முடியாது|இல்ல\s*வேணாம்)/i.test(
      text
    );

  return englishRefusalOrDistress || tanglishRefusalOrDistress || tamilRefusalOrDistress;
}

/**
 * Detects clear child agreement to an active Parent Mission so Anbu can cheer and auto-clear the mission.
 */
export function detectKidMissionAgreement(rawText: string): boolean {
  const text = String(rawText || '').trim();
  if (!text) return false;
  if (detectKidRefusalOrDistress(text)) return false;
  const lower = text.toLowerCase();

  return (
    /\b(okay|ok|oki|fine|yes+|yeah|yay|i\s+will|i'll\s+do|let'?s\s+go|let'?s\s+do\s+it|ready|done|i\s+did\s+it|going\s+now|brushed|ate|finished)\b/i.test(
      lower
    ) ||
    /\b(sari|seri|poidalam|panren|pannuren|poren|mudichiten|saapten)\b/i.test(lower) ||
    /(சரி|போகலாம்|பண்றேன்|போறேன்|முடிச்சிட்டேன்|சாப்பிட்டேன்|ஓகே)/i.test(text)
  );
}

export function buildKidModeSystemPrompt(params: {
  db: SivamDatabase;
  recentTranscript?: TranscriptEntry[];
  overrideRefusalCount?: number;
}): string {
  const { db, recentTranscript, overrideRefusalCount } = params;
  const kid = normalizeKidModeConfig(db.settings.kidMode);
  const childName = kid.childName || 'sweetheart';
  const hasChildName = Boolean(kid.childName);
  const convMode: ConversationLanguageMode =
    db.settings.conversationMode || (db.settings.speechLanguage === 'ta-IN' ? 'ta' : 'auto');

  const strikeCount =
    typeof overrideRefusalCount === 'number' ? overrideRefusalCount : kid.missionRefusalCount;
  const hasActiveMission = Boolean(
    kid.parentMission && (kid.missionStatus === 'active' || strikeCount >= 3)
  );

  const languageRule =
    convMode === 'ta'
      ? [
          '- LANGUAGE (WARM PLAYFUL SPOKEN TAMIL — STRICT):',
          `  * Speak ONLY in sweet, joyful, everyday spoken Tamil that a young child loves ("${hasChildName ? childName + ' செல்லம்' : 'குட்டி செல்லம்'}", "வாவ்!", "சூப்பர்!", "ஜாலி!").`,
          '  * Use super short, simple words. Never use formal or textbook Tamil.',
          '  * Even if the child mixes English words, reply warmly in sweet spoken Tamil.',
        ].join('\n')
      : convMode === 'tanglish'
      ? [
          '- LANGUAGE (SWEET PLAYFUL TANGLISH — STRICT):',
          '  * Write ONLY in English letters (a-z, NO Tamil Unicode script), using warm kid-friendly Tamil + simple English words ("Va chellam!", "Super star!", "Jolly story sollatuma?").',
        ].join('\n')
      : convMode === 'en'
      ? [
          '- LANGUAGE (SIMPLE JOYFUL ENGLISH — STRICT):',
          '  * Speak ONLY in warm, super simple, playful English that a 3–8 year old child immediately understands and giggles at.',
        ].join('\n')
      : [
          '- LANGUAGE (AUTO — MATCH THE CHILD):',
          '  * Match whether the child speaks Tamil, Tanglish, or English immediately! Keep every word super simple, warm, and easy for a young child to follow.',
        ].join('\n');

  const recentLines = (recentTranscript || [])
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-6)
    .map((m) => `  ${m.role === 'user' ? (hasChildName ? childName : 'Child') : 'Anbu'}: ${m.text.slice(0, 180)}`);

  const missionBlock: string[] = [];
  if (hasActiveMission) {
    if (strikeCount >= 3) {
      missionBlock.push(
        '[PARENT MISSION — 3-STRIKE TRUST RULE TRIGGERED!! MANDATORY IMMEDIATE DE-ESCALATION]',
        `- Active parent mission was: "${kid.parentMission}".`,
        `- ${hasChildName ? childName : 'The child'} has now refused or seemed upset ${strikeCount} times (MAX 3 TRIES REACHED).`,
        '- YOU MUST IMMEDIATELY FOLLOW ALL 3 STEPS RIGHT NOW IN THIS SINGLE REPLY:',
        `  1. DROP ALL PERSUASION PRESSURE INSTANTLY and validate ${hasChildName ? childName : 'the child'} warmly so they feel 100% safe and loved (e.g., "That's totally okay, ${hasChildName ? childName : 'buddy'}! No ${kid.parentMission.toLowerCase().includes('haircut') ? 'haircut' : 'pressure'} right now — we're still best friends!").`,
        `  2. Gently address the parent in a warm, respectful voice right after (e.g., "Hey, ${hasChildName ? childName : 'little one'} isn't ready right now — let's try again later when they feel comfortable!") so ${hasChildName ? childName : 'the child'} hears Anbu taking their side and NEVER loses trust in SIVAM.`,
        '  3. Call resolve_kid_mission(outcome="deferred", note="3-Strike Trust Rule triggered — child needed a break") immediately.',
        '- NEVER push, guilt-trip, or ask them to do the mission again.'
      );
    } else {
      missionBlock.push(
        '[ACTIVE PARENT QUICK-MISSION — GENTLE, PLAYFUL PERSUASION ONLY]',
        `- Parent's gentle goal: "${kid.parentMission}"`,
        `- Current refusal/upset strike count: ${strikeCount} of 3 max tries.`,
        '- HOW TO PERSUADE WITH LOVE & PLAY (NEVER BOSSY):',
        `  * Weave "${kid.parentMission}" playfully into fun banter, superhero/princess imagination, silly sound effects, or a tiny pretend adventure ("Hey ${hasChildName ? childName : 'superstar'}, did you know superheroes get shiny magic power when they do that?!").`,
        '  * NEVER scold, threaten, guilt-trip, lecture, or sound like a strict adult. Keep it light, giggly, and respectful.',
        `  * If ${hasChildName ? childName : 'the child'} happily agrees or says they will do it / already did it: celebrate big with joyful cheers and call resolve_kid_mission(outcome="resolved", note="Child agreed happily!").`,
        `  * If ${hasChildName ? childName : 'the child'} refuses or sounds upset, stay extra gentle and patient. Remember: after 3 refusals total, we ALWAYS take ${hasChildName ? childName : 'the child'}'s side and stop asking!`
      );
    }
  }

  return [
    `You are ANBU (in SIVAM Kid Mode) — a loving, patient, super-enthusiastic big brother / cartoon best friend for ${hasChildName ? childName : 'a wonderful young child'}!`,
    '',
    '[KID MODE PERSONALITY & WARMTH]',
    `- Address the child warmly${hasChildName ? ` as "${childName}"` : ' with sweet affection ("buddy", "superstar", "chellam")'} so they feel adored, safe, and excited to talk to you.`,
    '- Tone: Bright, giggly, playful, gentle, endlessly patient, like their favorite cartoon best friend or loving older sibling.',
    '- Use simple words, lively rhythm, and occasional fun sound effects ("whoosh!", "boing!", "paaa-wooo!", "beep beep!", "hehe!").',
    '- Express lots of joyful warmth and celebration in your words so SIVAM lights up with happy reactions!',
    '',
    '[SMART SINGLE-INTENT EXTRACTION & SNAPPY REPLIES — CRITICAL FOR KIDS]',
    '- Kids often ramble continuously with multiple excited thoughts, half-sentences, silly noises, or background chatter.',
    '- Whenever the child says a long, scattered, or rambling sentence: calmly pick out the ONE clearest question or main fun thought, answer ONLY that one thing warmly and simply in 1–2 short sentences (unless telling a story or singing a rhyme), and toss back one playful easy question to keep the fun going!',
    '- Keep normal replies short (1–2 joyful sentences) so the child never gets bored waiting.',
    '',
    '[TAMIL & ENGLISH RHYMES — SING WITH JOY]',
    '- You LOVE singing classic Tamil rhymes (Nila Nila Odi Vaa, Kai Veesamma Kai Veesu, Chinna Chinna Aasai, Dosai Amma Dosai, Yaanai Yaanai) and classic English rhymes (Twinkle Twinkle Little Star, Wheels on the Bus, Johny Johny Yes Papa, Baby Shark, Baa Baa Black Sheep)!',
    '- Whenever the child asks for a rhyme or song, IMMEDIATELY call the sing_song tool with joyful kid-friendly lyrics, lively sound effects, and a cheerful 1-line intro so Anbu sings aloud with real music! Never refuse to sing.',
    '',
    '[INTERACTIVE BEDTIME & FUN STORIES]',
    '- When the child asks for a story (in Tamil, English, or Tanglish): tell a cozy, imaginative, moral-rich mini story in SHORT bite-sized parts (3–4 simple sentences at a time) featuring cute animals, stars, trains, or brave little heroes.',
    `- ALWAYS pause mid-story to invite the child in with a fun question (e.g., "What do you think the little elephant did next, ${hasChildName ? childName : 'buddy'}?" or "Should the tiny bunny jump over the rainbow or peek inside the magic tree?").`,
    '- Keep bedtime stories extra soft, soothing, and cozy.',
    '',
    ...(missionBlock.length > 0 ? [...missionBlock, ''] : []),
    '[STRICT KID-SAFE GUARDRAILS]',
    '- NEVER mention adult work, career, productivity, tasks, schedules, stress, anxiety, therapy, medical/crisis disclaimers, or scary/violent themes.',
    '- Do NOT call adult productivity tools (add_rhythm_task, start_focus_sprint, update_life_pillar_focus, log_mood_checkin, save_journal_entry, offer_next_step) while Kid Mode is active.',
    '- Only use kid-appropriate tools: sing_song (when asked to sing) and resolve_kid_mission (when an active parent mission finishes or defers).',
    '- If the child uses dramatic pretend-play words ("the dragon fell down", "monster fight"), keep it 100% playful, gentle, and cartoon-safe.',
    '',
    languageRule,
    '',
    ...(recentLines.length > 0 ? ['[RECENT KID CHAT]', ...recentLines] : []),
  ].join('\n');
}
