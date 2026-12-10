import type { CopingExercise, ExerciseCategory, MoodEmotion } from '../types';

export const MOOD_EMOTIONS: Array<{
  id: MoodEmotion;
  label: string;
  tone: 'steady' | 'low' | 'activated';
  description: string;
}> = [
  { id: 'calm', label: 'Calm', tone: 'steady', description: 'Grounded, settled, at ease' },
  { id: 'grateful', label: 'Grateful', tone: 'steady', description: 'Appreciative, warm, connected' },
  { id: 'hopeful', label: 'Hopeful', tone: 'steady', description: 'Open, gently optimistic' },
  { id: 'content', label: 'Content', tone: 'steady', description: 'Steady, quiet satisfaction' },
  { id: 'tired', label: 'Tired', tone: 'low', description: 'Low energy, worn down, needing rest' },
  { id: 'restless', label: 'Restless', tone: 'activated', description: 'Unsettled, fidgety, scattered mind' },
  { id: 'anxious', label: 'Anxious', tone: 'activated', description: 'Worried, tense, racing thoughts' },
  { id: 'overwhelmed', label: 'Overwhelmed', tone: 'activated', description: 'Too much at once, stretched thin' },
  { id: 'sad', label: 'Sad', tone: 'low', description: 'Heavy, tender, grieving, or down' },
  { id: 'frustrated', label: 'Frustrated', tone: 'activated', description: 'Blocked, irritated, or tense' },
  { id: 'lonely', label: 'Lonely', tone: 'low', description: 'Disconnected, longing for warmth' },
  { id: 'conflicted', label: 'Conflicted', tone: 'low', description: 'Torn between feelings or choices' },
];

export const JOURNAL_PROMPTS: Array<{ id: string; category: string; prompt: string }> = [
  {
    id: 'prompt-unspoken',
    category: 'Emotional Awareness',
    prompt: 'What emotion has been sitting quietly in the background today, and where do you notice it in your body?',
  },
  {
    id: 'prompt-weight',
    category: 'Everyday Stress',
    prompt: 'If you could set down one mental weight for just the next two hours, what would it be?',
  },
  {
    id: 'prompt-boundary',
    category: 'Self-Understanding',
    prompt: 'What moment today felt draining, and what small boundary or need was it pointing toward?',
  },
  {
    id: 'prompt-kindness',
    category: 'Self-Compassion',
    prompt: 'If a close friend were carrying what you are carrying right now, what gentle thing would you say to them?',
  },
  {
    id: 'prompt-anchor',
    category: 'Grounding',
    prompt: 'Name one small, ordinary thing that went okay today—even if the rest of the day felt heavy.',
  },
  {
    id: 'prompt-clarity',
    category: 'Next Step',
    prompt: 'What is in your control right now, and what part of this situation can you pause trying to solve tonight?',
  },
];

/**
 * Structured, evidence-informed coping practices designed for everyday emotional regulation.
 * These are educational self-guided wellbeing exercises — never clinical therapy or medical treatment.
 */
export const COPING_EXERCISES: CopingExercise[] = [
  {
    id: 'grounding-54321',
    title: '5-4-3-2-1 Sensory Grounding',
    category: 'grounding',
    categoryLabel: 'Grounding',
    durationMinutes: 3,
    summary: 'Anchor a racing or overwhelmed mind back into the physical room using your five senses.',
    whenHelpful: 'Helpful when thoughts feel scattered, spiraling, or disconnected from the present moment.',
    evidenceNote: 'Informed by sensory grounding techniques used in stress management and mindfulness-based coping.',
    steps: [
      {
        index: 1,
        title: 'Notice 5 things you can see',
        instruction:
          'Let your eyes rest slowly around the room. Name five ordinary objects you see—a cup, a shadow on the wall, the edge of a table, a color on your sleeve.',
        prompt: 'What are a few things in your sight right now?',
      },
      {
        index: 2,
        title: 'Notice 4 things you can feel',
        instruction:
          'Bring attention to physical contact: your feet against the floor, your back against the chair, the texture of fabric, or the air on your hands.',
        prompt: 'Which physical sensation feels steadiest right now?',
      },
      {
        index: 3,
        title: 'Notice 3 things you can hear',
        instruction:
          'Listen without judging—distant traffic, a fan humming, your own breath, or quiet stillness between sounds.',
        prompt: 'What subtle sounds did you notice?',
      },
      {
        index: 4,
        title: 'Notice 2 things you can smell & 1 thing you can taste',
        instruction:
          'Take one gentle breath through your nose. Notice any faint scent in the air, and notice the simple taste in your mouth or take a sip of water.',
        prompt: 'Notice if your shoulders dropped even slightly. How does the room feel now?',
      },
    ],
  },
  {
    id: 'breathing-446',
    title: '4-4-6 Calming Breath',
    category: 'breathing',
    categoryLabel: 'Breathing',
    durationMinutes: 3,
    summary: 'Slow, extended-exhale breathing that signals your nervous system to soften and settle.',
    whenHelpful: 'Helpful during tightness in the chest, restlessness, or before a stressful conversation.',
    evidenceNote: 'Informed by paced respiration research showing slower exhalations support calm physiological regulation.',
    hasBreathingPacer: true,
    breathPattern: {
      inhaleSec: 4,
      holdSec: 4,
      exhaleSec: 6,
      restSec: 2,
      cycles: 4,
    },
    steps: [
      {
        index: 1,
        title: 'Settle your posture',
        instruction:
          'Rest your shoulders slightly down away from your ears. Unclench your jaw and let your hands rest gently in your lap.',
        durationSeconds: 15,
      },
      {
        index: 2,
        title: 'Follow 4 slow cycles of 4-4-6 breathing',
        instruction:
          'Breathe in softly through your nose for 4 seconds, pause gently for 4 seconds, and exhale slowly for 6 seconds. If 4-4-6 feels tight, shorten the count to whatever feels comfortable.',
        prompt: 'Use the breathing pacer above and write a quick note afterward if you like.',
        durationSeconds: 64,
      },
      {
        index: 3,
        title: 'Return to natural breathing',
        instruction:
          'Let your breath return to its own natural rhythm without forcing it. Notice even a 5% shift in pace or tension.',
        prompt: 'How does your body feel after those breaths?',
      },
    ],
  },
  {
    id: 'mindfulness-body-anchor',
    title: 'Present-Moment Body Anchor',
    category: 'mindfulness',
    categoryLabel: 'Mindfulness',
    durationMinutes: 4,
    summary: 'A short, non-judgemental check-in with physical tension from forehead to feet.',
    whenHelpful: 'Helpful when you have been stuck in your head all day and feel quietly tense.',
    evidenceNote: 'Informed by Mindfulness-Based Stress Reduction (MBSR) brief body awareness practices.',
    steps: [
      {
        index: 1,
        title: 'Arrive without fixing',
        instruction:
          'For the next few minutes, you do not need to solve anything. Simply notice what is already here with gentle curiosity.',
      },
      {
        index: 2,
        title: 'Forehead, eyes, and jaw',
        instruction:
          'Notice if there is tightness around your eyes or jaw. Let your tongue rest gently away from the roof of your mouth.',
        prompt: 'Did you notice tension you were holding automatically?',
      },
      {
        index: 3,
        title: 'Shoulders, chest, and stomach',
        instruction:
          'Feel the natural rise and fall of your breath. If there is heaviness or tightness, silently name it: "Tightness is here right now."',
        prompt: 'What word best describes the feeling in your chest or stomach?',
      },
      {
        index: 4,
        title: 'Hands and feet',
        instruction:
          'Feel the weight of your body supported underneath you. Carry that small sense of steadiness into the next few minutes.',
        prompt: 'What is one gentle takeaway from pausing right now?',
      },
    ],
  },
  {
    id: 'reframing-catch-check-change',
    title: 'Gentle Thought Reframing',
    category: 'reframing',
    categoryLabel: 'Thought Reframing',
    durationMinutes: 5,
    summary: 'Step back from an overwhelming or harsh automatic thought and explore a fairer perspective.',
    whenHelpful: 'Helpful when self-criticism, worst-case thinking, or "all-or-nothing" thoughts feel loud.',
    evidenceNote: 'Informed by cognitive behavioral thought-balancing principles for everyday stress.',
    steps: [
      {
        index: 1,
        title: 'Catch the heavy thought',
        instruction:
          'Write down one specific thought that is weighing on you right now, exactly as it shows up in your mind.',
        prompt: 'What is the thought repeating in your mind?',
      },
      {
        index: 2,
        title: 'Check the facts gently',
        instruction:
          'Ask: What solid facts support this thought? And what facts or past experiences do not fully fit it? Are you predicting the worst or assuming blame?',
        prompt: 'What part is fact, and what part might be worry filling in the blanks?',
      },
      {
        index: 3,
        title: 'Try a balanced perspective',
        instruction:
          'Not toxic positivity—just something true and kinder. For example: "This is genuinely hard right now, and I have handled hard days before one piece at a time."',
        prompt: 'Write one fairer, steadier sentence you can actually believe:',
      },
    ],
  },
  {
    id: 'self-compassion-pause',
    title: 'Self-Compassion Pause',
    category: 'self_compassion',
    categoryLabel: 'Self-Compassion',
    durationMinutes: 4,
    summary: 'Meet a difficult moment with warmth instead of harsh self-judgement.',
    whenHelpful: 'Helpful after a mistake, rejection, exhaustion, or harsh inner criticism.',
    evidenceNote: 'Informed by mindful self-compassion frameworks (mindfulness, common humanity, self-kindness).',
    steps: [
      {
        index: 1,
        title: 'Acknowledge the difficulty',
        instruction:
          'Place a hand gently over your chest or fold your hands together if comfortable. Acknowledge honestly: "This is a moment of struggle" or "This really hurts right now."',
        prompt: 'What feels hardest about this moment?',
      },
      {
        index: 2,
        title: 'Remember common humanity',
        instruction:
          'Struggling, feeling unsure, or making mistakes is part of being human—not proof that something is broken in you. Others in the world are feeling something similar today.',
      },
      {
        index: 3,
        title: 'Offer one kind phrase',
        instruction:
          'Speak to yourself the way you would speak to someone you deeply care about. For example: "May I be patient with myself tonight" or "I do not have to be perfect to deserve care."',
        prompt: 'What kind phrase feels authentic for you right now?',
      },
    ],
  },
  {
    id: 'problem-solving-control',
    title: 'Calm Problem Solving',
    category: 'problem_solving',
    categoryLabel: 'Problem Solving',
    durationMinutes: 5,
    summary: 'Separate what you can influence today from what is outside your control.',
    whenHelpful: 'Helpful when a real-life problem feels tangled and your brain keeps looping on it.',
    evidenceNote: 'Informed by structured problem-solving therapy (PST) techniques for everyday decision clarity.',
    steps: [
      {
        index: 1,
        title: 'Name the single problem clearly',
        instruction:
          'Try summarizing the situation in one plain sentence without trying to fix ten things at once.',
        prompt: 'What is the one core issue on your mind?',
      },
      {
        index: 2,
        title: 'Separate control from non-control',
        instruction:
          'List one thing about this situation you CAN influence today, and one thing you CANNOT control right now (like another person’s reaction or the past).',
        prompt: 'What is within your control vs. outside your control?',
      },
      {
        index: 3,
        title: 'Choose one realistic option',
        instruction:
          'Pick one modest, practical action—even gathering one piece of information, sending one honest message, or deciding to revisit it tomorrow morning.',
        prompt: 'Which single option feels most realistic right now?',
      },
    ],
  },
  {
    id: 'sleep-wind-down',
    title: 'Evening Mind Wind-Down',
    category: 'sleep',
    categoryLabel: 'Sleep Preparation',
    durationMinutes: 5,
    summary: 'Park unfinished thoughts on paper and transition your mind toward rest.',
    whenHelpful: 'Helpful when lying awake replaying conversations or mentally rehearsing tomorrow’s to-do list.',
    evidenceNote: 'Informed by cognitive behavioral sleep-hygiene and constructive worry-parking practices.',
    steps: [
      {
        index: 1,
        title: 'Brain dump tomorrow’s open loops',
        instruction:
          'Write down up to three unfinished tasks or worries so your mind does not have to stay awake trying to guard them.',
        prompt: 'What can you safely park here until tomorrow?',
      },
      {
        index: 2,
        title: 'Release today’s unfinished business',
        instruction:
          'Tell yourself gently: "Today’s shift is over. Anything left can wait until morning when I have fresh energy."',
      },
      {
        index: 3,
        title: 'Soften the body for rest',
        instruction:
          'Dim nearby screens, take three unhurried exhales, and let your shoulders, hands, and legs grow heavy against the bed or chair.',
        prompt: 'What is one peaceful cue that helps you settle into sleep?',
      },
    ],
  },
  {
    id: 'one-small-step',
    title: 'One-Small-Step Planner',
    category: 'small_step',
    categoryLabel: 'One Small Step',
    durationMinutes: 3,
    summary: 'Shrink inertia or overwhelm down into one gentle, doable 5-minute step.',
    whenHelpful: 'Helpful when motivation is low, procrastination feels heavy, or everything feels too big.',
    evidenceNote: 'Informed by behavioral activation principles emphasizing small, low-friction momentum.',
    steps: [
      {
        index: 1,
        title: 'Pick one thing you have been avoiding or wanting to begin',
        instruction:
          'Notice what feels heavy—without judging yourself for not starting yet.',
        prompt: 'What task or intention is on your mind?',
      },
      {
        index: 2,
        title: 'Shrink it by 80%',
        instruction:
          'Make the first step so small it takes under 5 minutes (e.g., open the document, drink a glass of water, wash two dishes, step outside for 3 minutes).',
        prompt: 'What is your tiny 5-minute first step?',
      },
      {
        index: 3,
        title: 'Decide when and how you will acknowledge doing it',
        instruction:
          'Choose a simple anchor time (e.g., "right after this tea") and give yourself full credit once that tiny step is done.',
        prompt: 'When will you take this one small step?',
      },
    ],
  },
];

export const EXERCISE_CATEGORY_FILTERS: Array<{ id: 'all' | ExerciseCategory; label: string }> = [
  { id: 'all', label: 'All Practices' },
  { id: 'grounding', label: 'Grounding' },
  { id: 'breathing', label: 'Breathing' },
  { id: 'mindfulness', label: 'Mindfulness' },
  { id: 'reframing', label: 'Reframing' },
  { id: 'self_compassion', label: 'Self-Compassion' },
  { id: 'problem_solving', label: 'Problem Solving' },
  { id: 'sleep', label: 'Sleep' },
  { id: 'small_step', label: 'One Small Step' },
];

export function findExerciseByIdOrQuery(query: string): CopingExercise | undefined {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return undefined;
  const exact = COPING_EXERCISES.find(
    (ex) => ex.id === q || ex.category === q || ex.title.toLowerCase() === q
  );
  if (exact) return exact;
  return COPING_EXERCISES.find(
    (ex) =>
      ex.title.toLowerCase().includes(q) ||
      ex.categoryLabel.toLowerCase().includes(q) ||
      ex.summary.toLowerCase().includes(q) ||
      ex.whenHelpful.toLowerCase().includes(q)
  );
}
