import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TONE_BALANCE_PRESETS,
  detectToneBalancePreset,
  getMoodModeForTonePreset,
  buildPersonaPreviewSample,
  buildAnbuPersonaReply,
  detectMicroLogFromText,
  summarizeMicroLogs,
  classifySongVibeBucket,
  getTodayIsoDate,
  DEFAULT_CORE_PILLARS,
  DEFAULT_PERSONA_CALIBRATION,
  inferPillarFromText,
  normalizePillarId,
} from '../src/services/anbuAgent';
import { mergeCorePillars } from '../src/services/localWorkspace';
import { buildSivamSystemPrompt } from '../src/services/sivamBrain';
import { FREE_TIER_LIMITS, type MicroLogEntry, type SivamDatabase } from '../src/types';

function makeTestDb(overrides: Partial<SivamDatabase> = {}): SivamDatabase {
  const baseDb: SivamDatabase = {
    profile: {
      name: 'Karthik',
      email: 'karthik@example.com',
      countryCode: 'IN',
      preferredLanguage: 'ta-IN',
      onboardingCompleted: true,
      disclosureAcceptedAt: '2026-01-01T00:00:00Z',
      adultConfirmed: true,
      role: 'member',
      activated: true,
      disabled: false,
      activationCodeUsed: 'ANBU03',
    },
    settings: {
      speechLanguage: 'ta-IN',
      micLanguage: 'ta-IN',
      conversationMode: 'ta',
      voiceName: 'Puck',
      voiceRate: 1,
      voicePitch: 1,
      avatarStyle: 'sivam_rive',
      memoryEnabled: true,
      askPermissionBeforeAdvice: false,
      speakResponses: false,
      reducedMotion: false,
      micInputMode: 'auto',
      trustedContacts: [],
      personaCalibration: { ...DEFAULT_PERSONA_CALIBRATION },
    },
    memories: [],
    moodCheckIns: [],
    journalEntries: [],
    practiceSessions: [],
    nextSteps: [],
    pillars: DEFAULT_CORE_PILLARS,
    pillarFocuses: [],
    rhythmTasks: [],
    dailyAnchors: [],
    resilienceReceipts: [],
    microLogs: [],
    songAffinities: [],
    messages: [],
    ...overrides,
  };
  return baseDb;
}

test('All 5 Tone Balance presets are detected and produce distinct samples, replies, and system prompts', () => {
  assert.equal(TONE_BALANCE_PRESETS.length, 5);

  const previewSamplesByLang: Record<'ta' | 'tanglish' | 'en', Set<string>> = {
    ta: new Set(),
    tanglish: new Set(),
    en: new Set(),
  };
  const offlineReplies = new Set<string>();
  const systemPrompts = new Set<string>();

  for (const preset of TONE_BALANCE_PRESETS) {
    assert.equal(detectToneBalancePreset(preset.calibration), preset.id);
    const moodMode = getMoodModeForTonePreset(preset.id);
    assert.ok(moodMode === 0 || moodMode === 1 || moodMode === 2 || moodMode === 3);

    for (const lang of ['ta', 'tanglish', 'en'] as const) {
      const sample = buildPersonaPreviewSample(preset.calibration, lang);
      assert.ok(sample.text.trim().length > 10, `${preset.id} (${lang}) sample empty`);
      previewSamplesByLang[lang].add(sample.text);
    }

    const db = makeTestDb({
      settings: {
        ...makeTestDb().settings,
        conversationMode: 'en',
        speechLanguage: 'en-IN',
        personaCalibration: { ...preset.calibration },
      },
    });
    const reply = buildAnbuPersonaReply({
      userText: 'I had a long busy day today',
      mood: moodMode,
      capturedTask: null,
      db,
    });
    assert.ok(reply.trim().length > 10);
    offlineReplies.add(reply);

    const prompt = buildSivamSystemPrompt({
      db,
      mode: 'reflect',
      activeExercise: null,
      personaMood: moodMode,
    });
    assert.ok(prompt.includes('[ACTIVE TONE BALANCE:'));
    systemPrompts.add(prompt);
  }

  assert.equal(previewSamplesByLang.ta.size, 5, 'Tamil preview samples should all differ across 5 presets');
  assert.equal(previewSamplesByLang.tanglish.size, 5, 'Tanglish preview samples should all differ across 5 presets');
  assert.equal(previewSamplesByLang.en.size, 5, 'English preview samples should all differ across 5 presets');
  assert.equal(offlineReplies.size, 5, 'Offline replies should differ across all 5 tone presets');
  assert.equal(systemPrompts.size, 5, 'System prompts should differ across all 5 tone presets');
});

test('Micro-log parser accurately handles expenses, water, sleep, workout, nutrition and ignores questions', () => {
  const expense = detectMicroLogFromText('Spent 400 on lunch');
  assert.ok(expense);
  assert.equal(expense.kind, 'expense');
  assert.equal(expense.amountInr, 400);

  const tamilExpense = detectMicroLogFromText('செலவு 250 ரூபாய்');
  assert.ok(tamilExpense);
  assert.equal(tamilExpense.kind, 'expense');
  assert.equal(tamilExpense.amountInr, 250);

  const waterL = detectMicroLogFromText('Drank 2L water');
  assert.ok(waterL);
  assert.equal(waterL.kind, 'water');
  assert.equal(waterL.quantity, 2);
  assert.equal(waterL.unit, 'L');

  const waterMl = detectMicroLogFromText('500ml water');
  assert.ok(waterMl);
  assert.equal(waterMl.kind, 'water');
  assert.equal(waterMl.quantity, 0.5);

  const sleep = detectMicroLogFromText('Slept 7.5 hours');
  assert.ok(sleep);
  assert.equal(sleep.kind, 'sleep');
  assert.equal(sleep.quantity, 7.5);

  const workout = detectMicroLogFromText('Gym 45 mins');
  assert.ok(workout);
  assert.equal(workout.kind, 'workout');
  assert.equal(workout.quantity, 45);
  assert.equal(workout.unit, 'mins');

  const meal = detectMicroLogFromText('Had a healthy lunch');
  assert.ok(meal);
  assert.equal(meal.kind, 'nutrition');

  const question = detectMicroLogFromText('How much should I spend?');
  assert.equal(question, null);
});

test('summarizeMicroLogs and brain prompt injection work together', () => {
  const today = getTodayIsoDate(0);
  const logs: MicroLogEntry[] = [
    {
      id: '1',
      kind: 'expense',
      summary: 'Lunch',
      amountInr: 400,
      quantity: 1,
      unit: 'INR',
      loggedDate: today,
      source: 'manual',
      createdAt: new Date().toISOString(),
    },
    {
      id: '2',
      kind: 'water',
      summary: 'Drank 2L water',
      amountInr: null,
      quantity: 2,
      unit: 'L',
      loggedDate: today,
      source: 'chat',
      createdAt: new Date().toISOString(),
    },
    {
      id: '3',
      kind: 'sleep',
      summary: 'Slept 7.5 hrs',
      amountInr: null,
      quantity: 7.5,
      unit: 'hrs',
      loggedDate: today,
      source: 'chat',
      createdAt: new Date().toISOString(),
    },
    {
      id: '4',
      kind: 'workout',
      summary: 'Gym 45 mins',
      amountInr: null,
      quantity: 45,
      unit: 'mins',
      loggedDate: today,
      source: 'manual',
      createdAt: new Date().toISOString(),
    },
  ];
  const summary = summarizeMicroLogs(logs);
  assert.equal(summary.todaySpentInr, 400);
  assert.equal(summary.todayWaterL, 2);
  assert.equal(summary.todaySleepHrs, 7.5);
  assert.equal(summary.todayWorkoutMins, 45);

  const db = makeTestDb({
    microLogs: logs,
    songAffinities: [
      {
        id: 'aff-1',
        title: 'Kanmani Anbodu Kaadhalan',
        artist: 'Ilaiyaraaja',
        moodBucket: 'comfort',
        feelingContext: 'heavy',
        playCount: 4,
        lastPlayedAt: new Date().toISOString(),
      },
    ],
  });
  const prompt = buildSivamSystemPrompt({ db, mode: 'reflect', activeExercise: null });
  assert.ok(prompt.includes('REAL-LIFE PULSE'));
  assert.ok(prompt.includes('Kanmani Anbodu Kaadhalan'));
  assert.ok(prompt.includes('400'));
});

test('classifySongVibeBucket distinguishes comfort, uplift, and focus mixes', () => {
  assert.equal(classifySongVibeBucket('late-night Ilaiyaraaja melodies', 'auto', 0).bucket, 'comfort');
  assert.equal(classifySongVibeBucket('random track', 'heavy', 1).bucket, 'comfort');
  assert.equal(classifySongVibeBucket('upbeat gym Tamil songs', 'auto', 0).bucket, 'uplift');
  assert.equal(classifySongVibeBucket('instrumental focus study track', 'auto', 0).bucket, 'focus');
});

test('Health and Finance are separate Core Pillars with distinct routing and cloud migration', () => {
  const coreIds = DEFAULT_CORE_PILLARS.map((p) => p.id);
  assert.deepEqual(coreIds, ['career', 'health', 'finance', 'mind']);
  assert.equal(FREE_TIER_LIMITS.maxCorePillars, 4);

  assert.equal(normalizePillarId('money'), 'finance');
  assert.equal(normalizePillarId('budget'), 'finance');
  assert.equal(normalizePillarId('wellness'), 'health');

  assert.equal(inferPillarFromText('Spent 400 on lunch', DEFAULT_CORE_PILLARS), 'finance');
  assert.equal(inferPillarFromText('Pay electricity bill 1200', DEFAULT_CORE_PILLARS), 'finance');
  assert.equal(inferPillarFromText('Drank 2L water', DEFAULT_CORE_PILLARS), 'health');
  assert.equal(inferPillarFromText('Gym workout 45 mins', DEFAULT_CORE_PILLARS), 'health');

  const legacyWithoutFinance = DEFAULT_CORE_PILLARS.filter((p) => p.id !== 'finance');
  const migrated = mergeCorePillars(legacyWithoutFinance);
  assert.deepEqual(
    migrated.filter((p) => p.isCore).map((p) => p.id),
    ['career', 'health', 'finance', 'mind']
  );

  const legacyWithCustomFinance = [
    ...legacyWithoutFinance,
    {
      id: 'finance',
      name: 'Finance',
      intention: 'Custom money plan',
      focusAreas: ['SIP'],
      isCore: false,
      archived: true,
      goals: [
        {
          id: 'g-fin-custom',
          title: 'Build 6-month emergency fund',
          completed: false,
          source: 'manual' as const,
          createdAt: new Date().toISOString(),
        },
      ],
      createdAt: new Date().toISOString(),
    },
  ];
  const upgraded = mergeCorePillars(legacyWithCustomFinance);
  const upgradedFinance = upgraded.find((p) => p.id === 'finance');
  assert.ok(upgradedFinance);
  assert.equal(upgradedFinance.isCore, true);
  assert.equal(upgradedFinance.archived, false);
  assert.equal(upgradedFinance.goals[0]?.title, 'Build 6-month emergency fund');
});
