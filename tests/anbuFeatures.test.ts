import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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
  shiftIsoDateByDays,
  computeDailyStreaks,
  selectRelevantMemories,
  mergeOrDedupeMemory,
  shouldTriggerBackgroundLearn,
  applyPersonaDiffPatch,
  estimatePersonaFootprintBytes,
  MAX_ACTIVE_MEMORIES,
} from '../src/services/anbuAgent';
import { createEmptyUserPersona, mergeCorePillars } from '../src/services/localWorkspace';
import { buildSivamSystemPrompt, executeSivamTool, type SivamToolContext } from '../src/services/sivamBrain';
import { SIVAM_THEMES } from '../src/services/sivamThemes';
import { FREE_TIER_LIMITS, type MemoryItem, type MicroLogEntry, type SivamDatabase } from '../src/types';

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

test('computeDailyStreaks counts Hydration, Sleep, and Quests accurately and feeds Anbu context', () => {
  const today = getTodayIsoDate(0);
  const yesterday = shiftIsoDateByDays(today, -1);
  const twoDaysAgo = shiftIsoDateByDays(today, -2);

  const dailyTrackers = {
    [today]: {
      loggedDate: today,
      sleepTime: '23:15',
      wakeTime: '06:45',
      waterLiters: 2.25,
      meals: ['Idli & Sambar', 'Veg Salad'],
      exercise: '30m brisk walk',
      updatedAt: new Date().toISOString(),
    },
    [yesterday]: {
      loggedDate: yesterday,
      sleepTime: '23:30',
      wakeTime: '07:00',
      waterLiters: 2.0,
      meals: ['Dosa'],
      exercise: 'Yoga',
      updatedAt: new Date().toISOString(),
    },
    [twoDaysAgo]: {
      loggedDate: twoDaysAgo,
      sleepTime: '',
      wakeTime: '',
      waterLiters: 0.5,
      meals: [],
      exercise: '',
      updatedAt: new Date().toISOString(),
    },
  };

  const streaks = computeDailyStreaks({
    dailyTrackers,
    microLogs: [],
    rhythmTasks: [
      {
        id: 't1',
        title: 'Finish pitch deck',
        pillar: 'career',
        flow: 'morning',
        completed: true,
        source: 'manual',
        scheduledDay: 'today',
        createdAt: new Date().toISOString(),
      },
    ],
    dailyAnchors: [
      {
        id: 'a1',
        title: 'Read 10 pages',
        pillar: 'mind',
        frequency: 'daily',
        completedDates: [yesterday],
        createdAt: new Date().toISOString(),
      },
    ],
    resilienceReceipts: [],
  });

  assert.equal(streaks.hydration, 2);
  assert.equal(streaks.sleep, 2);
  assert.equal(streaks.quests, 2);

  const db = makeTestDb({ dailyTrackers });
  const prompt = buildSivamSystemPrompt({ db, mode: 'reflect', activeExercise: null });
  assert.ok(prompt.includes('23:15'));
  assert.ok(prompt.includes('2.25L'));
  assert.ok(prompt.includes('30m brisk walk'));
  assert.ok(prompt.includes('Hydration 2 day(s)'));
});

test('Living User Brain: relevance selection, dedupe + 30-cap eviction, learn trigger, diff patch, and <5 KB footprint', () => {
  // 1. Trigger gating: skip greetings, trigger on strong signal or every 3+ meaningful exchanges
  assert.equal(
    shouldTriggerBackgroundLearn({
      userText: 'hi',
      exchangesSinceLastLearn: 5,
      memoryEnabled: true,
      kidMode: false,
    }),
    false
  );
  assert.equal(
    shouldTriggerBackgroundLearn({
      userText: 'I love filter coffee every morning before starting work.',
      exchangesSinceLastLearn: 0,
      memoryEnabled: true,
      kidMode: false,
    }),
    true
  );
  assert.equal(
    shouldTriggerBackgroundLearn({
      userText: 'I love filter coffee every morning before starting work.',
      exchangesSinceLastLearn: 5,
      memoryEnabled: true,
      kidMode: true,
    }),
    false
  );

  // 2. Deduplication merges similar memory instead of duplicating
  const baseMemories: MemoryItem[] = [
    {
      id: 'm1',
      text: 'Loves filter coffee in the morning',
      category: 'taste',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];
  const merged = mergeOrDedupeMemory(baseMemories, {
    text: 'Loves strong filter coffee in the morning before work',
    category: 'taste',
    nowIso: '2026-12-18T00:00:00Z',
  });
  assert.equal(merged.action, 'merge');
  assert.equal(merged.nextMemories.length, 1);
  assert.equal(merged.previous?.id, 'm1');
  assert.ok(merged.item.text.includes('strong filter coffee'));

  // 3. Cap at 30 memories, evicting oldest unpinned context first
  const fullPool: MemoryItem[] = Array.from({ length: MAX_ACTIVE_MEMORIES }, (_, idx) => ({
    id: `m-${idx}`,
    text: `Distinct fact number ${idx} about hobby ${idx * 7}`,
    category: idx === 2 ? 'context' : 'preference',
    pinned: idx === 0,
    createdAt: `2026-11-${String((idx % 28) + 1).padStart(2, '0')}T00:00:00Z`,
    updatedAt: `2026-11-${String((idx % 28) + 1).padStart(2, '0')}T00:00:00Z`,
  }));
  const evicted = mergeOrDedupeMemory(fullPool, {
    text: 'Practices evening breathing for calm sleep',
    category: 'health',
    nowIso: '2026-12-18T00:00:00Z',
  });
  assert.equal(evicted.action, 'create');
  assert.equal(evicted.nextMemories.length, MAX_ACTIVE_MEMORIES);
  assert.deepEqual(evicted.evictIds, ['m-2']);

  // 4. Select top 8 relevant memories
  const relevant = selectRelevantMemories(
    [
      ...fullPool.slice(0, 12),
      {
        id: 'coffee-hit',
        text: 'Favorite drink is Chennai filter coffee',
        category: 'taste',
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-01T00:00:00Z',
      },
    ],
    'Where can I grab great filter coffee?',
    8
  );
  assert.equal(relevant.length, 8);
  assert.ok(relevant.some((m) => m.id === 'coffee-hit'));

  // 5. Diff patch applies cleanly and stays compact (<5 KB)
  const empty = createEmptyUserPersona();
  const { next: patched, changed } = applyPersonaDiffPatch(empty, {
    summary: 'Product builder balancing family and calm health habits.',
    goalsAdd: ['Launch v2 cleanly', 'Walk 30 mins daily'],
    health: { sleepRhythm: '11:30 PM – 6:30 AM', waterTarget: '2.5 L' },
    tastes: { foodsAdd: ['Filter coffee', 'Crispy dosa'], musicAdd: ['Ilaiyaraaja melodies'] },
    keyPeopleAdd: ['Moni (daughter)'],
    recentContextAdd: ['Shipping Living User Brain upgrade'],
  });
  assert.equal(changed, true);
  assert.equal(patched.keyPeople?.[0], 'Moni (daughter)');
  assert.ok(estimatePersonaFootprintBytes(patched) < 5120);

  // Applying the same patch again produces changed = false (zero redundant Firestore writes)
  const noop = applyPersonaDiffPatch(patched, {
    goalsAdd: ['Launch v2 cleanly'],
    keyPeopleAdd: ['Moni (daughter)'],
  });
  assert.equal(noop.changed, false);

  // 6. System prompt injects top 8 memories + natural best-friend persona guidance
  const db = makeTestDb({ userPersona: patched, memories: evicted.nextMemories });
  const prompt = buildSivamSystemPrompt({
    db,
    mode: 'reflect',
    activeExercise: null,
    recentTranscript: [
      { id: 'u1', role: 'user', text: 'Thinking about filter coffee with Moni', timestamp: '2026-12-18T10:00:00Z' },
    ],
  });
  assert.ok(prompt.includes('Moni (daughter)'));
  assert.ok(prompt.includes('Ilaiyaraaja melodies'));
  assert.ok(prompt.includes('NEVER say "According to my database"'));
});

test('Spotify removal, grounding cost elimination, Tamil quality guardrails, and Voice Control tools', async () => {
  // 1. Verify Spotify, paid google_search grounding, and Google Maps Places restaurant API are removed
  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.equal(/google_search|googleSearch/i.test(serverSource), false, 'Paid google_search grounding should be removed');
  assert.equal(/open\.spotify\.com|scdn\.co|spotifycdn\.com|\/api\/sivam\/spotify-resolve/i.test(serverSource), false, 'Spotify domains/routes should be removed from server.ts');
  assert.equal(/places\.googleapis\.com|\/api\/places\/restaurants|find_nearby_restaurants|editorialSummary/i.test(serverSource), false, 'Google Maps Places restaurant API should be removed from server.ts');
  assert.ok(serverSource.includes("name: 'open_music_player'"), 'open_music_player tool declaration should exist');
  assert.ok(serverSource.includes('TAMIL QUALITY & REAL-WORDS RULE'), 'Server prompt should enforce real-words Tamil rule');
  assert.ok(serverSource.includes('thinkingLevel: isTamilTurn ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL'), 'Tamil turns should use ThinkingLevel.LOW');

  const playerSource = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SpotifyFloatingWindow.tsx'), 'utf8');
  assert.equal(/open\.spotify\.com|1DB954|spotifyEmbedUrl|spotifySearchUrl|handleSwitchProvider/i.test(playerSource), false, 'Spotify UI/links/theme should be removed from floating player');

  // 2. Verify Tamil system prompt allows natural everyday loanwords and enforces self-check
  const tamilDb = makeTestDb({
    settings: {
      ...makeTestDb().settings,
      conversationMode: 'ta',
      speechLanguage: 'ta-IN',
    },
  });
  const tamilPrompt = buildSivamSystemPrompt({ db: tamilDb, mode: 'reflect', activeExercise: null });
  assert.ok(tamilPrompt.includes('SELF-CHECK BEFORE REPLYING'));
  assert.equal(tamilPrompt.includes('NEVER switch into English or any other language'), false);

  // 3. Verify Voice Control tools via executeSivamTool
  let currentDb = makeTestDb();
  const capturedNav: string[] = [];
  let capturedSettingsPatch: Record<string, unknown> | null = null;
  let capturedMusicCall: { query: string; provider?: string } | null = null;

  const mockCtx: SivamToolContext = {
    getDb: () => currentDb,
    onLogMood: async () => {
      throw new Error('not needed');
    },
    onSaveJournal: async () => {
      throw new Error('not needed');
    },
    onOfferNextStep: () => {
      throw new Error('not needed');
    },
    onStartExercise: () => {},
    onSwitchMode: () => {},
    onSaveMemory: async () => ({ ok: false }),
    onForgetMemory: async () => ({ removedCount: 0, removedTexts: [] }),
    onNavigate: (page) => {
      capturedNav.push(page);
    },
    onUpdateSettings: (patch) => {
      capturedSettingsPatch = patch as Record<string, unknown>;
      currentDb = {
        ...currentDb,
        settings: { ...currentDb.settings, ...patch },
      };
    },
    onOpenSpotifyPlayer: (input) => {
      capturedMusicCall = { query: input.query, provider: input.provider };
    },
    onUpsertDailyTracker: (date, patch) => {
      const existing = currentDb.dailyTrackers?.[date] || {
        loggedDate: date,
        sleepTime: '',
        wakeTime: '',
        waterLiters: 0,
        meals: [],
        exercise: '',
        updatedAt: new Date().toISOString(),
      };
      const updated = {
        ...existing,
        sleepTime: patch.sleepTime ?? existing.sleepTime,
        wakeTime: patch.wakeTime ?? existing.wakeTime,
        waterLiters: patch.waterLiters ?? existing.waterLiters + (patch.addWaterLiters ?? 0),
        meals: [...existing.meals, ...(patch.addMeals ?? [])],
        exercise: patch.exercise ?? existing.exercise,
        updatedAt: new Date().toISOString(),
      };
      currentDb = {
        ...currentDb,
        dailyTrackers: { ...(currentDb.dailyTrackers || {}), [date]: updated },
      };
      return updated;
    },
  };

  // a) Interactive health tracker tool
  const trackerRes = await executeSivamTool(
    'log_daily_tracker',
    { sleep_time: '11:15 PM', wake_time: '6:30 AM', water_liters: 2.5, meals: ['Pongal'], exercise: '20m walk' },
    mockCtx
  );
  assert.equal(trackerRes.ok, true);
  const today = getTodayIsoDate(0);
  assert.equal(currentDb.dailyTrackers?.[today]?.sleepTime, '23:15');
  assert.equal(currentDb.dailyTrackers?.[today]?.waterLiters, 2.5);

  // b) Update companion settings by voice
  const settingsRes = await executeSivamTool('update_companion_settings', { conversation_mode: 'en' }, mockCtx);
  assert.equal(settingsRes.ok, true);
  assert.equal(capturedSettingsPatch?.['conversationMode'], 'en');

  // c) Navigate by voice
  const navRes = await executeSivamTool('navigate_to_section', { section: 'my life' }, mockCtx);
  assert.equal(navRes.ok, true);
  assert.deepEqual(capturedNav, ['life']);

  // d) Music player always uses YouTube DJ Queue (never Spotify)
  const musicRes = await executeSivamTool('open_music_player', { query: 'Kanmani Anbodu' }, mockCtx);
  assert.equal(musicRes.ok, true);
  assert.deepEqual(capturedMusicCall, { query: 'Kanmani Anbodu', provider: 'youtube' });

  const legacyMusicRes = await executeSivamTool(
    'open_spotify_player',
    { query: 'Pudhu Vellai Mazhai', provider: 'spotify' },
    mockCtx
  );
  assert.equal(legacyMusicRes.ok, true);
  assert.deepEqual(capturedMusicCall, { query: 'Pudhu Vellai Mazhai', provider: 'youtube' });

  // e) Removed Google Maps restaurant tool returns unknown tool
  const foodRemoved = await executeSivamTool('find_nearby_restaurants', { craving: 'filter coffee' }, mockCtx);
  assert.equal(foodRemoved.ok, false);
});

test('Spidey Comic theme is registered and Spidey avatar is strictly theme-exclusive', () => {
  const spideyTheme = SIVAM_THEMES.find((t) => t.id === 'spidey_comic');
  assert.ok(spideyTheme, 'spidey_comic theme should exist in SIVAM_THEMES');
  assert.equal(spideyTheme.name, 'Spidey Comic');
  assert.equal(spideyTheme.swatches.length, 4);

  const root = process.cwd();
  const spideyAvatarPath = path.join(root, 'src', 'components', 'SpideyAvatar.tsx');
  assert.ok(fs.existsSync(spideyAvatarPath), 'SpideyAvatar.tsx should exist');

  const herbaSrc = fs.readFileSync(path.join(root, 'src', 'components', 'HerbaAvatar.tsx'), 'utf8');
  assert.match(herbaSrc, /if\s*\(\s*props\.uiTheme\s*===\s*'spidey_comic'\s*\)/);

  const typesSrc = fs.readFileSync(path.join(root, 'src', 'types.ts'), 'utf8');
  const avatarStyleBlock = typesSrc.match(/export type AvatarStyle\s*=[\s\S]*?;/)?.[0] || '';
  assert.equal(/spidey/i.test(avatarStyleBlock), false, 'Spidey must not appear in regular AvatarStyle options');

  const settingsSrc = fs.readFileSync(path.join(root, 'src', 'pages', 'SivamSettingsPage.tsx'), 'utf8');
  const avatarOptionsBlock = settingsSrc.match(/AVATAR_OPTIONS[\s\S]*?\];/)?.[0] || '';
  assert.equal(/spidey/i.test(avatarOptionsBlock), false, 'Spidey must not appear in regular AVATAR_OPTIONS dropdown');
});


