import type { UiThemeId } from '../types';

export interface SivamThemeTokens {
  shell1: string;
  shell2: string;
  shell3: string;
  nav1: string;
  nav2: string;
  nav3: string;
  hero1: string;
  hero2: string;
  hero3: string;
  side1: string;
  side2: string;
  cmd1: string;
  cmd2: string;
  cmd3: string;
  active1: string;
  active2: string;
  deep: string;
  deepHover: string;
  surface: string;
  accent: string;
  accentHover: string;
  warm: string;
  warmDark: string;
  paper: string;
  tint: string;
  dew: string;
  mist: string;
  border: string;
  divider: string;
  muted: string;
  subtle: string;
  light: string;
  hudOuter: string;
  hudInner: string;
  hudTop: string;
  scrollThumb: string;
  scrollThumbHover: string;
}

export interface SivamThemeDefinition {
  id: UiThemeId;
  name: string;
  tagline: string;
  isDefault?: boolean;
  /** Exact 4 horizontal stripe colors shown on the theme swatch card */
  swatches: [string, string, string, string];
  /** Smooth pill gradient preview shown below the 4 stripes */
  pillGradient: string;
  tokens: SivamThemeTokens;
}

export const DEFAULT_UI_THEME_ID: UiThemeId = 'coastal_calm';
const THEME_STORAGE_KEY = 'sivam_ui_theme_v1';

export const SIVAM_THEMES: SivamThemeDefinition[] = [
  {
    id: 'coastal_calm',
    name: 'Coastal Calm',
    tagline: "ANBU'DEN Classic",
    isDefault: true,
    swatches: ['#234653', '#477C83', '#B9D0CE', '#F8F4EC'],
    pillGradient: 'linear-gradient(90deg, #F8F4EC 0%, #B9D0CE 35%, #477C83 70%, #234653 100%)',
    tokens: {
      shell1: '#1A3640',
      shell2: '#234653',
      shell3: '#2E5A68',
      nav1: '#1C3A45',
      nav2: '#234653',
      nav3: '#2C5562',
      hero1: '#234653',
      hero2: '#315F6B',
      hero3: '#477C83',
      side1: '#2A525F',
      side2: '#1D3B46',
      cmd1: '#1B3843',
      cmd2: '#234653',
      cmd3: '#325F6C',
      active1: '#32606C',
      active2: '#477C83',
      deep: '#234653',
      deepHover: '#1A3640',
      surface: '#1B3742',
      accent: '#477C83',
      accentHover: '#3A686E',
      warm: '#C9826B',
      warmDark: '#B85D43',
      paper: '#F8F4EC',
      tint: '#EFF6F5',
      dew: '#E9DCC8',
      mist: '#B9D0CE',
      border: '#D4E2E1',
      divider: '#ECF2F1',
      muted: '#58747D',
      subtle: '#6B8086',
      light: '#F8F4EC',
      hudOuter: 'rgba(212, 175, 55, 0.48)',
      hudInner: 'rgba(42, 157, 143, 0.52)',
      hudTop: '#D4AF37',
      scrollThumb: 'rgba(71, 124, 131, 0.35)',
      scrollThumbHover: 'rgba(71, 124, 131, 0.62)',
    },
  },
  {
    id: 'twilight_lavender',
    name: 'Twilight Lavender',
    tagline: 'Indigo & Lilac',
    swatches: ['#2B2C6C', '#6064AE', '#9F92C7', '#EBC9E1'],
    pillGradient: 'linear-gradient(90deg, #EBC9E1 0%, #9F92C7 35%, #6064AE 70%, #2B2C6C 100%)',
    tokens: {
      shell1: '#202154',
      shell2: '#2B2C6C',
      shell3: '#3F428A',
      nav1: '#23245B',
      nav2: '#2B2C6C',
      nav3: '#3E4188',
      hero1: '#2B2C6C',
      hero2: '#484C96',
      hero3: '#6064AE',
      side1: '#3B3E82',
      side2: '#232459',
      cmd1: '#222358',
      cmd2: '#2B2C6C',
      cmd3: '#484B93',
      active1: '#494D98',
      active2: '#6064AE',
      deep: '#2B2C6C',
      deepHover: '#202154',
      surface: '#23245B',
      accent: '#6064AE',
      accentHover: '#4C5096',
      warm: '#9F6AA8',
      warmDark: '#7C4B86',
      paper: '#F8F4FA',
      tint: '#F2EBF8',
      dew: '#EBC9E1',
      mist: '#C8BFE0',
      border: '#DDD5EC',
      divider: '#EEE9F6',
      muted: '#575882',
      subtle: '#6E6F94',
      light: '#FAF7FC',
      hudOuter: 'rgba(235, 201, 225, 0.6)',
      hudInner: 'rgba(159, 146, 199, 0.6)',
      hudTop: '#EBC9E1',
      scrollThumb: 'rgba(96, 100, 174, 0.35)',
      scrollThumbHover: 'rgba(96, 100, 174, 0.62)',
    },
  },
  {
    id: 'berry_rose',
    name: 'Berry Rose',
    tagline: 'Plum & Petal',
    swatches: ['#F490B2', '#F06491', '#AF1D5B', '#901B52'],
    pillGradient: 'linear-gradient(90deg, #F490B2 0%, #F06491 38%, #AF1D5B 72%, #901B52 100%)',
    tokens: {
      shell1: '#6D123D',
      shell2: '#901B52',
      shell3: '#AF1D5B',
      nav1: '#751542',
      nav2: '#901B52',
      nav3: '#A81E58',
      hero1: '#7B1646',
      hero2: '#9E1C56',
      hero3: '#C83B73',
      side1: '#8E1A51',
      side2: '#68113A',
      cmd1: '#731440',
      cmd2: '#901B52',
      cmd3: '#AF1D5B',
      active1: '#B32461',
      active2: '#D94A7E',
      deep: '#6E143E',
      deepHover: '#530D2E',
      surface: '#7A1645',
      accent: '#AF1D5B',
      accentHover: '#901B52',
      warm: '#D64579',
      warmDark: '#A91F56',
      paper: '#FDF5F8',
      tint: '#FBEBF1',
      dew: '#FAD2E1',
      mist: '#EBB6CA',
      border: '#EED0DC',
      divider: '#F7E5EC',
      muted: '#7B4A60',
      subtle: '#906175',
      light: '#FFF7FA',
      hudOuter: 'rgba(244, 144, 178, 0.62)',
      hudInner: 'rgba(240, 100, 145, 0.58)',
      hudTop: '#F490B2',
      scrollThumb: 'rgba(175, 29, 91, 0.34)',
      scrollThumbHover: 'rgba(175, 29, 91, 0.6)',
    },
  },
  {
    id: 'matcha_cream',
    name: 'Matcha Cream',
    tagline: 'Olive & Parchment',
    swatches: ['#C2BB85', '#DAD5AB', '#EFEFCB', '#FCFCE4'],
    pillGradient: 'linear-gradient(90deg, #FCFCE4 0%, #EFEFCB 36%, #DAD5AB 70%, #C2BB85 100%)',
    tokens: {
      shell1: '#3D3A1F',
      shell2: '#4E4A28',
      shell3: '#666037',
      nav1: '#423E21',
      nav2: '#4E4A28',
      nav3: '#615C34',
      hero1: '#4B4726',
      hero2: '#6A6439',
      hero3: '#8A8450',
      side1: '#59542F',
      side2: '#3D3A1F',
      cmd1: '#403C20',
      cmd2: '#4E4A28',
      cmd3: '#676138',
      active1: '#6D673A',
      active2: '#8B844E',
      deep: '#474323',
      deepHover: '#353219',
      surface: '#444022',
      accent: '#7A743E',
      accentHover: '#625D30',
      warm: '#9B8945',
      warmDark: '#7C6D33',
      paper: '#FCFCE9',
      tint: '#F3F2D6',
      dew: '#EFEFCB',
      mist: '#D4CE9E',
      border: '#DFDAB4',
      divider: '#F0EED3',
      muted: '#666242',
      subtle: '#7B7757',
      light: '#FCFCE4',
      hudOuter: 'rgba(239, 239, 203, 0.62)',
      hudInner: 'rgba(194, 187, 133, 0.62)',
      hudTop: '#FCFCE4',
      scrollThumb: 'rgba(122, 116, 62, 0.36)',
      scrollThumbHover: 'rgba(122, 116, 62, 0.64)',
    },
  },
  {
    id: 'plum_sage',
    name: 'Plum & Sage',
    tagline: 'Mauve & Stone',
    swatches: ['#9B6F90', '#87A7A6', '#D7CBB5', '#F1E2CF'],
    pillGradient: 'linear-gradient(90deg, #F1E2CF 0%, #D7CBB5 34%, #87A7A6 68%, #9B6F90 100%)',
    tokens: {
      shell1: '#463141',
      shell2: '#5B3F54',
      shell3: '#74536C',
      nav1: '#4B3445',
      nav2: '#5B3F54',
      nav3: '#705068',
      hero1: '#593D52',
      hero2: '#6B596D',
      hero3: '#6B8B8A',
      side1: '#65485E',
      side2: '#463141',
      cmd1: '#493344',
      cmd2: '#5B3F54',
      cmd3: '#75536C',
      active1: '#6D6F7D',
      active2: '#648786',
      deep: '#53384D',
      deepHover: '#3F2A3A',
      surface: '#4C3446',
      accent: '#577E7D',
      accentHover: '#446665',
      warm: '#9B6F90',
      warmDark: '#7C5472',
      paper: '#F8F1E7',
      tint: '#EFF3F1',
      dew: '#F1E2CF',
      mist: '#C8B9C0',
      border: '#DDD1C3',
      divider: '#EFE6DA',
      muted: '#655763',
      subtle: '#7B6D78',
      light: '#FAF5EE',
      hudOuter: 'rgba(241, 226, 207, 0.58)',
      hudInner: 'rgba(135, 167, 166, 0.62)',
      hudTop: '#F1E2CF',
      scrollThumb: 'rgba(117, 83, 108, 0.35)',
      scrollThumbHover: 'rgba(117, 83, 108, 0.62)',
    },
  },
  {
    id: 'mint_coral',
    name: 'Mint & Coral',
    tagline: 'Seafoam & Sun',
    swatches: ['#B3CEC5', '#C9E7CF', '#FED374', '#F04C4D'],
    pillGradient: 'linear-gradient(90deg, #B3CEC5 0%, #C9E7CF 34%, #FED374 68%, #F04C4D 100%)',
    tokens: {
      shell1: '#1E463F',
      shell2: '#295B52',
      shell3: '#3A7469',
      nav1: '#214B43',
      nav2: '#295B52',
      nav3: '#366E64',
      hero1: '#26564E',
      hero2: '#3B756A',
      hero3: '#559184',
      side1: '#31685E',
      side2: '#1F4841',
      cmd1: '#204A42',
      cmd2: '#295B52',
      cmd3: '#3B756A',
      active1: '#C83F40',
      active2: '#E35657',
      deep: '#24524A',
      deepHover: '#1A3E38',
      surface: '#214B43',
      accent: '#D13F40',
      accentHover: '#B53031',
      warm: '#D6891B',
      warmDark: '#B36C12',
      paper: '#F4FAF6',
      tint: '#E7F5EC',
      dew: '#FED374',
      mist: '#B3CEC5',
      border: '#CCE2D8',
      divider: '#E4F2EB',
      muted: '#486B64',
      subtle: '#5E8079',
      light: '#F7FCF9',
      hudOuter: 'rgba(254, 211, 116, 0.65)',
      hudInner: 'rgba(240, 76, 77, 0.56)',
      hudTop: '#FED374',
      scrollThumb: 'rgba(41, 91, 82, 0.35)',
      scrollThumbHover: 'rgba(209, 63, 64, 0.62)',
    },
  },
  {
    id: 'sunset_coast',
    name: 'Sunset Coast',
    tagline: 'Amber & Lagoon',
    swatches: ['#DE7428', '#FCB53F', '#FBE59C', '#66C7CE'],
    pillGradient: 'linear-gradient(90deg, #DE7428 0%, #FCB53F 38%, #FBE59C 70%, #66C7CE 100%)',
    tokens: {
      shell1: '#5C2C0E',
      shell2: '#7A3B13',
      shell3: '#9E4E1A',
      nav1: '#633010',
      nav2: '#7A3B13',
      nav3: '#944818',
      hero1: '#753912',
      hero2: '#A8561D',
      hero3: '#C96D24',
      side1: '#884316',
      side2: '#5C2C0E',
      cmd1: '#612E0F',
      cmd2: '#7A3B13',
      cmd3: '#9A4C19',
      active1: '#2A8991',
      active2: '#42A8B0',
      deep: '#613011',
      deepHover: '#4A230B',
      surface: '#6A3412',
      accent: '#27838B',
      accentHover: '#1D6970',
      warm: '#D46A1F',
      warmDark: '#B35312',
      paper: '#FEF8EC',
      tint: '#EAF7F8',
      dew: '#FBE59C',
      mist: '#E8C5A2',
      border: '#E9D5B6',
      divider: '#F6EBD8',
      muted: '#78573F',
      subtle: '#8C6B53',
      light: '#FFFBF2',
      hudOuter: 'rgba(251, 229, 156, 0.65)',
      hudInner: 'rgba(102, 199, 206, 0.65)',
      hudTop: '#FCB53F',
      scrollThumb: 'rgba(222, 116, 40, 0.38)',
      scrollThumbHover: 'rgba(39, 131, 139, 0.64)',
    },
  },
  {
    id: 'midnight_ember',
    name: 'Midnight Ember',
    tagline: 'Navy & Vermilion',
    swatches: ['#0B2035', '#2C394C', '#344756', '#EF4F2D'],
    pillGradient: 'linear-gradient(90deg, #EF4F2D 0%, #344756 38%, #2C394C 70%, #0B2035 100%)',
    tokens: {
      shell1: '#071524',
      shell2: '#0B2035',
      shell3: '#1E3145',
      nav1: '#091A2B',
      nav2: '#0B2035',
      nav3: '#203244',
      hero1: '#0B2035',
      hero2: '#233346',
      hero3: '#344756',
      side1: '#1E2F41',
      side2: '#0B2035',
      cmd1: '#081829',
      cmd2: '#0B2035',
      cmd3: '#26394B',
      active1: '#C73F22',
      active2: '#EF4F2D',
      deep: '#0B2035',
      deepHover: '#061423',
      surface: '#16283B',
      accent: '#D84323',
      accentHover: '#B8361B',
      warm: '#EF4F2D',
      warmDark: '#C43B1E',
      paper: '#F3F6F9',
      tint: '#EBF0F5',
      dew: '#FFD6CC',
      mist: '#9FB0C2',
      border: '#CFD9E3',
      divider: '#E5ECF2',
      muted: '#4A5D70',
      subtle: '#607385',
      light: '#F5F8FB',
      hudOuter: 'rgba(239, 79, 45, 0.62)',
      hudInner: 'rgba(159, 176, 194, 0.56)',
      hudTop: '#EF4F2D',
      scrollThumb: 'rgba(44, 57, 76, 0.38)',
      scrollThumbHover: 'rgba(239, 79, 45, 0.65)',
    },
  },
  {
    id: 'peach_oat',
    name: 'Peach & Oat',
    tagline: 'Blush & Linen',
    swatches: ['#FDEEF1', '#F8DED1', '#DAD1C2', '#CDBBA7'],
    pillGradient: 'linear-gradient(90deg, #FDEEF1 0%, #F8DED1 35%, #DAD1C2 70%, #CDBBA7 100%)',
    tokens: {
      shell1: '#42352C',
      shell2: '#55453A',
      shell3: '#6E5A4C',
      nav1: '#483930',
      nav2: '#55453A',
      nav3: '#6A574A',
      hero1: '#534338',
      hero2: '#735E50',
      hero3: '#947B6A',
      side1: '#635145',
      side2: '#44362D',
      cmd1: '#46382E',
      cmd2: '#55453A',
      cmd3: '#6E5A4C',
      active1: '#7E6555',
      active2: '#9A7D6B',
      deep: '#4D3D33',
      deepHover: '#3A2E26',
      surface: '#493A31',
      accent: '#8C6A58',
      accentHover: '#735444',
      warm: '#B67B67',
      warmDark: '#965F4D',
      paper: '#FDF6F7',
      tint: '#FBF0EC',
      dew: '#F8DED1',
      mist: '#D9C8BC',
      border: '#E5D8CE',
      divider: '#F3EAE4',
      muted: '#6E5D53',
      subtle: '#847267',
      light: '#FFF9FA',
      hudOuter: 'rgba(248, 222, 209, 0.65)',
      hudInner: 'rgba(205, 187, 167, 0.62)',
      hudTop: '#FDEEF1',
      scrollThumb: 'rgba(140, 106, 88, 0.35)',
      scrollThumbHover: 'rgba(140, 106, 88, 0.62)',
    },
  },
  {
    id: 'obsidian_crimson',
    name: 'Obsidian Crimson',
    tagline: 'Noir & Rose',
    swatches: ['#020202', '#BD4D4C', '#EFB7B8', '#EEEEEE'],
    pillGradient: 'linear-gradient(90deg, #EEEEEE 0%, #EFB7B8 36%, #BD4D4C 70%, #020202 100%)',
    tokens: {
      shell1: '#050505',
      shell2: '#141414',
      shell3: '#262020',
      nav1: '#090909',
      nav2: '#141414',
      nav3: '#241D1D',
      hero1: '#0D0D0D',
      hero2: '#2B1818',
      hero3: '#4A2222',
      side1: '#221C1C',
      side2: '#0E0E0E',
      cmd1: '#080808',
      cmd2: '#141414',
      cmd3: '#2A1D1D',
      active1: '#9E3C3B',
      active2: '#BD4D4C',
      deep: '#171717',
      deepHover: '#020202',
      surface: '#1A1A1A',
      accent: '#B54241',
      accentHover: '#963433',
      warm: '#BD4D4C',
      warmDark: '#993736',
      paper: '#F4F4F4',
      tint: '#FBF0F0',
      dew: '#F4CECE',
      mist: '#C9BABA',
      border: '#DFD8D8',
      divider: '#EEEEEE',
      muted: '#595252',
      subtle: '#706868',
      light: '#F7F7F7',
      hudOuter: 'rgba(239, 183, 184, 0.6)',
      hudInner: 'rgba(189, 77, 76, 0.65)',
      hudTop: '#EFB7B8',
      scrollThumb: 'rgba(189, 77, 76, 0.38)',
      scrollThumbHover: 'rgba(189, 77, 76, 0.68)',
    },
  },
  {
    id: 'spidey_comic',
    name: 'Spidey Comic',
    tagline: 'Comic Red & Web',
    swatches: ['#0B0608', '#E62B3A', '#1E4F8A', '#FFD13B'],
    pillGradient: 'linear-gradient(90deg, #FFD13B 0%, #E62B3A 44%, #1E4F8A 76%, #0B0608 100%)',
    tokens: {
      shell1: '#070406',
      shell2: '#14070B',
      shell3: '#2E0A12',
      nav1: '#0B0608',
      nav2: '#11070A',
      nav3: '#1B0A0F',
      hero1: '#18090C',
      hero2: '#3B0F17',
      hero3: '#681520',
      side1: '#230B10',
      side2: '#100608',
      cmd1: '#0C0608',
      cmd2: '#16090C',
      cmd3: '#2B0D13',
      active1: '#C51626',
      active2: '#E62B3A',
      deep: '#1D090D',
      deepHover: '#0F0406',
      surface: '#17080B',
      accent: '#C91D2D',
      accentHover: '#A31523',
      warm: '#E8B838',
      warmDark: '#C49116',
      paper: '#FAF5F5',
      tint: '#FBECEE',
      dew: '#FFE1A3',
      mist: '#D9B2B6',
      border: '#E6CFD2',
      divider: '#F4E6E8',
      muted: '#6B4E53',
      subtle: '#84656A',
      light: '#FFF8F8',
      hudOuter: 'rgba(230, 43, 58, 0.55)',
      hudInner: 'rgba(255, 209, 59, 0.55)',
      hudTop: '#FFD13B',
      scrollThumb: 'rgba(230, 43, 58, 0.42)',
      scrollThumbHover: 'rgba(230, 43, 58, 0.72)',
    },
  },
];

export function getSivamTheme(themeId?: string | null): SivamThemeDefinition {
  return SIVAM_THEMES.find((t) => t.id === themeId) || SIVAM_THEMES[0];
}

export function getStoredSivamThemeId(): UiThemeId {
  try {
    if (typeof window === 'undefined') return DEFAULT_UI_THEME_ID;
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw && SIVAM_THEMES.some((t) => t.id === raw)) {
      return raw as UiThemeId;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_UI_THEME_ID;
}

export function applySivamTheme(themeId?: UiThemeId | string | null): SivamThemeDefinition {
  const theme = getSivamTheme(themeId);
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    const t = theme.tokens;
    root.dataset.sivamTheme = theme.id;
    root.style.setProperty('--sivam-shell-1', t.shell1);
    root.style.setProperty('--sivam-shell-2', t.shell2);
    root.style.setProperty('--sivam-shell-3', t.shell3);
    root.style.setProperty('--sivam-nav-1', t.nav1);
    root.style.setProperty('--sivam-nav-2', t.nav2);
    root.style.setProperty('--sivam-nav-3', t.nav3);
    root.style.setProperty('--sivam-hero-1', t.hero1);
    root.style.setProperty('--sivam-hero-2', t.hero2);
    root.style.setProperty('--sivam-hero-3', t.hero3);
    root.style.setProperty('--sivam-side-1', t.side1);
    root.style.setProperty('--sivam-side-2', t.side2);
    root.style.setProperty('--sivam-cmd-1', t.cmd1);
    root.style.setProperty('--sivam-cmd-2', t.cmd2);
    root.style.setProperty('--sivam-cmd-3', t.cmd3);
    root.style.setProperty('--sivam-active-1', t.active1);
    root.style.setProperty('--sivam-active-2', t.active2);
    root.style.setProperty('--sivam-deep', t.deep);
    root.style.setProperty('--sivam-deep-hover', t.deepHover);
    root.style.setProperty('--sivam-surface', t.surface);
    root.style.setProperty('--sivam-accent', t.accent);
    root.style.setProperty('--sivam-accent-hover', t.accentHover);
    root.style.setProperty('--sivam-warm', t.warm);
    root.style.setProperty('--sivam-warm-dark', t.warmDark);
    root.style.setProperty('--sivam-paper', t.paper);
    root.style.setProperty('--sivam-tint', t.tint);
    root.style.setProperty('--sivam-dew', t.dew);
    root.style.setProperty('--sivam-mist', t.mist);
    root.style.setProperty('--sivam-border', t.border);
    root.style.setProperty('--sivam-divider', t.divider);
    root.style.setProperty('--sivam-muted', t.muted);
    root.style.setProperty('--sivam-subtle', t.subtle);
    root.style.setProperty('--sivam-light', t.light);
    root.style.setProperty('--sivam-hud-outer', t.hudOuter);
    root.style.setProperty('--sivam-hud-inner', t.hudInner);
    root.style.setProperty('--sivam-hud-top', t.hudTop);
    root.style.setProperty('--sivam-scroll-thumb', t.scrollThumb);
    root.style.setProperty('--sivam-scroll-thumb-hover', t.scrollThumbHover);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', t.deep);
    }
  }
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme.id);
    }
  } catch {
    // ignore storage errors
  }
  return theme;
}
