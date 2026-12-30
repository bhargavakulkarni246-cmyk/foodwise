export const LightPalette = {
  green: '#059669',
  greenDark: '#047857',
  teal: '#0d9488',
  cyan: '#06b6d4',
  mintGlow: '#34d399',
  greenSoft: '#e6f7f1',
  greenTint: '#f1fbf7',
  obsidian: '#0b1c17',
  ink: '#0f1f1a',
  inkSoft: '#3b4f47',
  muted: '#647870',
  line: '#dbe7e1',
  bg: '#f1f6f4',
  card: '#ffffff',
  amber: '#d97706',
  amberSoft: '#fef3c7',
  red: '#dc2626',
  redSoft: '#fee2e2',
  blue: '#0284c7',
  blueSoft: '#e0f2fe',
  tabBar: '#ffffff',
};

export const DarkPalette = {
  green: '#10b981',
  greenDark: '#059669',
  teal: '#14b8a6',
  cyan: '#22d3ee',
  mintGlow: '#34d399',
  greenSoft: '#0f2d24',
  greenTint: '#0d241d',
  obsidian: '#07130f',
  ink: '#ecfdf5',
  inkSoft: '#a7f3d0',
  muted: '#86a89c',
  line: '#1b3a30',
  bg: '#081511',
  card: '#0f241d',
  amber: '#f59e0b',
  amberSoft: '#3a2808',
  red: '#f87171',
  redSoft: '#3b1214',
  blue: '#38bdf8',
  blueSoft: '#0c2d42',
  tabBar: '#0b1c17',
};

export type ThemeColors = typeof LightPalette;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const Radius = {
  sm: 10,
  md: 14,
  lg: 18,
  pill: 999,
} as const;
