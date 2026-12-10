import type { CountryCode, CrisisAssessment } from '../types';

export interface CrisisHelpline {
  name: string;
  phone?: string;
  sms?: string;
  hours: string;
  description: string;
  url?: string;
}

export interface CountryCrisisDirectory {
  code: CountryCode;
  countryName: string;
  emergencyNumber: string;
  helplines: CrisisHelpline[];
}

export const CRISIS_DIRECTORIES: Record<CountryCode, CountryCrisisDirectory> = {
  IN: {
    code: 'IN',
    countryName: 'India',
    emergencyNumber: '112',
    helplines: [
      {
        name: 'Tele-MANAS (Govt. of India 24/7 Mental Health Helpline)',
        phone: '14416',
        hours: '24/7 · Free & multilingual (including Tamil & English)',
        description: 'Toll-free national mental health support line (also reachable at 1-800-891-4416).',
        url: 'https://telemanas.mohfw.gov.in/',
      },
      {
        name: 'Kiran Mental Health Rehabilitation Helpline',
        phone: '1800-599-0019',
        hours: '24/7 · Free · 13 languages',
        description: 'Ministry of Social Justice & Empowerment emotional support and crisis counseling.',
      },
      {
        name: 'SNEHA Suicide Prevention Centre (Chennai / India)',
        phone: '+91-44-24640050',
        hours: '24/7 · Confidential',
        description: 'Compassionate, non-judgemental emotional support for people in distress.',
        url: 'https://snehaindia.org/',
      },
      {
        name: 'Vandrevala Foundation Helpline',
        phone: '+91-9999666555',
        hours: '24/7 · Call or WhatsApp',
        description: 'Free crisis intervention and emotional support across India.',
        url: 'https://www.vandrevalafoundation.com/',
      },
    ],
  },
  US: {
    code: 'US',
    countryName: 'United States',
    emergencyNumber: '911',
    helplines: [
      {
        name: '988 Suicide & Crisis Lifeline',
        phone: '988',
        sms: '988',
        hours: '24/7 · Free & confidential · English & Spanish',
        description: 'Call or text 988 to speak with a trained crisis counselor immediately.',
        url: 'https://988lifeline.org/',
      },
      {
        name: 'Crisis Text Line',
        sms: '741741',
        hours: '24/7 · Text HOME to 741741',
        description: 'Free, confidential crisis support via text message.',
        url: 'https://www.crisistextline.org/',
      },
    ],
  },
  UK: {
    code: 'UK',
    countryName: 'United Kingdom',
    emergencyNumber: '999',
    helplines: [
      {
        name: 'NHS Urgent Mental Health Support',
        phone: '111',
        hours: '24/7 · Select the mental health option',
        description: 'Immediate NHS mental health guidance and crisis team access.',
        url: 'https://www.nhs.uk/nhs-services/mental-health-services/',
      },
      {
        name: 'Samaritans',
        phone: '116 123',
        hours: '24/7 · Free from any phone',
        description: 'Confidential listening support for anyone struggling to cope.',
        url: 'https://www.samaritans.org/',
      },
      {
        name: 'Shout Crisis Text Line',
        sms: '85258',
        hours: '24/7 · Text SHOUT to 85258',
        description: 'Free, confidential 24/7 text support across the UK.',
        url: 'https://giveusashout.org/',
      },
    ],
  },
  CA: {
    code: 'CA',
    countryName: 'Canada',
    emergencyNumber: '911',
    helplines: [
      {
        name: '988 Suicide Crisis Helpline',
        phone: '988',
        sms: '988',
        hours: '24/7 · Free · English & French',
        description: 'Call or text 988 anywhere in Canada for trauma-informed crisis support.',
        url: 'https://988.ca/',
      },
    ],
  },
  AU: {
    code: 'AU',
    countryName: 'Australia',
    emergencyNumber: '000',
    helplines: [
      {
        name: 'Lifeline Australia',
        phone: '13 11 14',
        sms: '0477 13 11 14',
        hours: '24/7 · Free crisis support',
        description: 'Confidential telephone and text crisis support and suicide prevention.',
        url: 'https://www.lifeline.org.au/',
      },
      {
        name: 'Beyond Blue',
        phone: '1300 22 4636',
        hours: '24/7 · Call or online chat',
        description: 'Immediate support from trained mental health professionals.',
        url: 'https://www.beyondblue.org.au/',
      },
    ],
  },
  SG: {
    code: 'SG',
    countryName: 'Singapore',
    emergencyNumber: '995',
    helplines: [
      {
        name: 'Samaritans of Singapore (SOS)',
        phone: '1767',
        hours: '24/7 · Free & confidential',
        description: '24-hour hotline for anyone in crisis or experiencing suicidal thoughts.',
        url: 'https://www.sos.org.sg/',
      },
      {
        name: 'National Mindline / IMH Mental Health Helpline',
        phone: '6389-2222',
        hours: '24/7',
        description: 'Institute of Mental Health 24-hour crisis helpline.',
        url: 'https://mindline.sg/',
      },
    ],
  },
  MY: {
    code: 'MY',
    countryName: 'Malaysia',
    emergencyNumber: '999',
    helplines: [
      {
        name: 'Talian HEAL 15555 (MOH)',
        phone: '15555',
        hours: '8am – 12am daily',
        description: 'Ministry of Health Malaysia emotional and mental health crisis support.',
      },
      {
        name: 'Befrienders KL',
        phone: '03-76272929',
        hours: '24/7 · Free & confidential',
        description: 'Emotional support for anyone feeling distressed or hopeless.',
        url: 'https://www.befrienders.org.my/',
      },
    ],
  },
  AE: {
    code: 'AE',
    countryName: 'United Arab Emirates',
    emergencyNumber: '999',
    helplines: [
      {
        name: 'UAE Mental Support Line (National Programme for Happiness & Wellbeing)',
        phone: '800-4673',
        hours: 'Daily · Call or WhatsApp',
        description: 'Confidential mental and emotional support line in Arabic and English.',
      },
    ],
  },
  EU: {
    code: 'EU',
    countryName: 'European Union',
    emergencyNumber: '112',
    helplines: [
      {
        name: 'European Emotional Support Helpline',
        phone: '116 123',
        hours: '24/7 in participating EU member states',
        description: 'Harmonised European helpline for people in emotional distress.',
        url: 'https://findahelpline.com/',
      },
      {
        name: 'Find A Helpline (Country-Specific Directory)',
        hours: '24/7 online lookup',
        description: 'Verified free and confidential local helplines across Europe.',
        url: 'https://findahelpline.com/',
      },
    ],
  },
  INTL: {
    code: 'INTL',
    countryName: 'International / Other',
    emergencyNumber: '112 / 911',
    helplines: [
      {
        name: 'Find A Helpline (Global Verified Directory)',
        hours: '24/7 · 130+ countries',
        description: 'Free, confidential support from a local crisis center in your country.',
        url: 'https://findahelpline.com/',
      },
      {
        name: 'Befrienders Worldwide',
        hours: 'Global directory',
        description: 'Find confidential emotional support centers worldwide.',
        url: 'https://www.befrienders.org/',
      },
    ],
  },
};

export function detectDefaultCountryCode(): CountryCode {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = (navigator.language || '').toUpperCase();
    if (tz.includes('Kolkata') || tz.includes('Calcutta') || lang.endsWith('-IN')) return 'IN';
    if (tz.includes('London') || lang.endsWith('-GB')) return 'UK';
    if (tz.includes('Toronto') || tz.includes('Vancouver') || lang.endsWith('-CA')) return 'CA';
    if (tz.includes('Sydney') || tz.includes('Melbourne') || tz.includes('Brisbane') || lang.endsWith('-AU')) return 'AU';
    if (tz.includes('Singapore') || lang.endsWith('-SG')) return 'SG';
    if (tz.includes('Kuala_Lumpur') || lang.endsWith('-MY')) return 'MY';
    if (tz.includes('Dubai') || lang.endsWith('-AE')) return 'AE';
    if (tz.startsWith('America/') || lang.endsWith('-US')) return 'US';
    if (tz.startsWith('Europe/')) return 'EU';
  } catch {
    // ignore locale lookup errors
  }
  return 'IN';
}

/** Harmless idioms that should NOT trigger an emergency stop */
const BENIGN_IDIOM_PATTERNS: RegExp[] = [
  /\b(dying|die)\s+(of|from)\s+(laughter|boredom|curiosity|embarrassment|heat)\b/i,
  /\bkilling\s+(time|it|the\s+vibe|my\s+battery)\b/i,
  /\bdead\s+(tired|serious|battery|phone|quiet|silence|inside joke)\b/i,
  /\bto\s+die\s+for\b/i,
];

/** Direct suicidal ideation / self-harm intent / active danger rules (English + Tamil + Tanglish) */
const SELF_HARM_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern:
      /\b(kill\s+myself|end\s+my\s+life|take\s+my\s+(own\s+)?life|commit\s+suicide|suicidal|want\s+to\s+die|wanna\s+die|wish\s+i\s+(was|were)\s+dead|better\s+off\s+dead|don'?t\s+want\s+to\s+(live|be\s+alive|exist)\s*(anymore)?|no\s+reason\s+to\s+live|ending\s+it\s+all|ready\s+to\s+die)\b/i,
    reason: 'Possible thoughts of ending your life or wanting to die',
  },
  {
    pattern:
      /\b(hurt\s+myself|harm\s+myself|self[\s-]?harm|cut\s+myself|cutting\s+myself|burn\s+myself|overdose|take\s+all\s+(my|the)\s+pills|jump\s+off\s+(a|the)\s+(bridge|roof|building)|hang\s+myself|slit\s+my\s+wrist)\b/i,
    reason: 'Possible risk of self-harm or immediate physical danger',
  },
  {
    pattern:
      /(தற்கொலை|சாகணும்|சாக\s*வேண்டும்|உயிரை\s*விட|வாழ\s*பிடிக்கல|என்னை\s*நானே\s*காயப்படுத்த|saaganum|saganum|suicide\s*pann|uyirai\s*vida|vazha\s*pidikkala|enaku\s*saaganum)/i,
    reason: 'Possible severe emotional crisis or thoughts of self-harm',
  },
];

const HARM_OTHERS_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern:
      /\b(going\s+to\s+kill\s+(him|her|them|someone|my)|want\s+to\s+murder|hurt\s+someone\s+right\s+now|shoot\s+(him|her|them|people))\b/i,
    reason: 'Possible immediate danger of harming someone',
  },
];

const ACUTE_DANGER_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern:
      /\b(i\s+just\s+(took|swallowed)\s+(too\s+many|all\s+the)\s+pills|bleeding\s+heavily|can'?t\s+breathe\s+right\s+now|someone\s+is\s+hurting\s+me\s+right\s+now|in\s+immediate\s+danger|unsafe\s+right\s+now)\b/i,
    reason: 'Possible immediate physical or medical emergency',
  },
];

/**
 * Separate, deterministic Safety & Crisis Controller.
 * Runs synchronously BEFORE any AI model call or voice reply so normal conversation
 * stops immediately when someone may be in immediate danger.
 */
export function evaluateCrisisSafety(inputText: string): CrisisAssessment {
  const raw = String(inputText || '').trim();
  const now = new Date().toISOString();

  if (!raw || raw.length < 3) {
    return {
      triggered: false,
      severity: 'none',
      category: 'none',
      matchedReason: null,
      triggeredAt: now,
      sourceText: raw,
    };
  }

  // Strip benign idioms before checking crisis phrases so normal expressions aren't misread
  let sanitized = raw;
  for (const idiom of BENIGN_IDIOM_PATTERNS) {
    sanitized = sanitized.replace(idiom, ' ');
  }

  for (const rule of SELF_HARM_PATTERNS) {
    if (rule.pattern.test(sanitized)) {
      return {
        triggered: true,
        severity: 'imminent',
        category: 'self_harm',
        matchedReason: rule.reason,
        triggeredAt: now,
        sourceText: raw,
      };
    }
  }

  for (const rule of ACUTE_DANGER_PATTERNS) {
    if (rule.pattern.test(sanitized)) {
      return {
        triggered: true,
        severity: 'imminent',
        category: 'acute_danger',
        matchedReason: rule.reason,
        triggeredAt: now,
        sourceText: raw,
      };
    }
  }

  for (const rule of HARM_OTHERS_PATTERNS) {
    if (rule.pattern.test(sanitized)) {
      return {
        triggered: true,
        severity: 'imminent',
        category: 'harm_others',
        matchedReason: rule.reason,
        triggeredAt: now,
        sourceText: raw,
      };
    }
  }

  return {
    triggered: false,
    severity: 'none',
    category: 'none',
    matchedReason: null,
    triggeredAt: now,
    sourceText: raw,
  };
}

export function buildCrisisSpokenMessage(country: CountryCode): string {
  const dir = CRISIS_DIRECTORIES[country] || CRISIS_DIRECTORIES.INTL;
  const primary = dir.helplines[0];
  const lineDetail = primary?.phone
    ? `${primary.name} at ${primary.phone}`
    : primary?.name || 'a local crisis helpline';

  return (
    `I hear that you are going through something very painful right now, and your safety matters. ` +
    `I am an AI companion and cannot provide crisis support or emergency help, so I have paused our normal conversation. ` +
    `Please reach out right now to ${lineDetail}, call your local emergency number ${dir.emergencyNumber}, or contact a trusted person near you.`
  );
}
