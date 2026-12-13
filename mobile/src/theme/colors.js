// BroOS Web Cyber Theme Color Tokens
export const COLORS = {
  // Brand Backgrounds (Deep Cyber Pitch Black)
  bgDark: '#050508',
  bgPrimary: '#050508',
  bgOnyx: '#000000',
  bgBlack: '#000000',
  bgSecondary: '#0a0a0f',
  bgSurface: '#111116',
  bgCard: 'rgba(20, 20, 25, 0.70)',
  bgCardElevated: 'rgba(26, 26, 36, 0.85)',
  bgOverlay: 'rgba(0, 0, 0, 0.85)',

  // Glass Panel Styling
  glassBg: 'rgba(20, 20, 25, 0.65)',
  glassBgLight: 'rgba(255, 255, 255, 0.05)',
  glassBgHover: 'rgba(255, 255, 255, 0.10)',
  glassCard: 'rgba(20, 20, 25, 0.65)',
  glassBorder: 'rgba(255, 255, 255, 0.08)',
  glassBorderLight: 'rgba(255, 255, 255, 0.15)',
  borderGray: '#1f2937', // Tailwind border-gray-800
  borderDark: 'rgba(255, 255, 255, 0.08)',

  // Web App Accents
  // Blue (Primary Interactive Accent)
  blue: '#3b82f6',
  blueLight: '#60a5fa',
  blueDark: '#1d4ed8',
  blueGlass: 'rgba(59, 130, 246, 0.15)',
  blueBorder: 'rgba(59, 130, 246, 0.40)',

  // Cyan / Electric Blue (Pings & System Status)
  cyan: '#00f0ff',
  cyanLight: '#22d3ee',
  cyanGlow: 'rgba(0, 240, 255, 0.40)',
  cyanGlass: 'rgba(0, 240, 255, 0.12)',
  cyanBorder: 'rgba(0, 240, 255, 0.35)',

  // Green (Connections, Ledger, Chat, System)
  green: '#22c55e',
  greenLight: '#4ade80',
  greenGlow: 'rgba(34, 197, 94, 0.40)',
  greenGlass: 'rgba(34, 197, 94, 0.15)',
  greenBorder: 'rgba(34, 197, 94, 0.40)',

  // Purple / Violet (Create Network, Draw, Sync)
  purple: '#a855f7',
  purpleLight: '#c084fc',
  purpleGlow: 'rgba(168, 85, 247, 0.40)',
  purpleGlass: 'rgba(168, 85, 247, 0.15)',
  purpleBorder: 'rgba(168, 85, 247, 0.40)',

  // Red (BRO_OS Logo, Emergency, Logout, Delete)
  red: '#ef4444',
  redLight: '#f87171',
  redGlow: 'rgba(239, 68, 68, 0.50)',
  redGlass: 'rgba(239, 68, 68, 0.15)',
  redBorder: 'rgba(239, 68, 68, 0.40)',

  // Yellow / Amber (Memories, Achievements)
  yellow: '#eab308',
  yellowLight: '#facc15',
  amber: '#f59e0b',
  yellowGlass: 'rgba(234, 179, 8, 0.15)',
  yellowBorder: 'rgba(234, 179, 8, 0.40)',

  // Orange (Drops, Brainrot)
  orange: '#ff7300',
  orangeLight: '#fb923c',
  orangeGlass: 'rgba(255, 115, 0, 0.15)',
  orangeBorder: 'rgba(255, 115, 0, 0.40)',

  // Text Tokens
  textMain: '#ededed',
  textPrimary: '#ededed',
  textSecondary: '#888899',
  textMuted: '#6b7280',
  textLight: '#9ca3af',
  white: '#ffffff',
  cream: '#ededed',

  // Gray Scales
  gray50: '#f9fafb',
  gray100: '#f3f4f6',
  gray200: '#e5e7eb',
  gray300: '#d1d5db',
  gray400: '#9ca3af',
  gray500: '#6b7280',
  gray600: '#4b5563',
  gray700: '#374151',
  gray800: '#1f2937',
  gray900: '#111827',

  // Compatibility Mappings
  textOrange: '#ff7300',
  textCyan: '#00f0ff',
  bgInput: '#000000',
  bgCardBorder: 'rgba(255, 255, 255, 0.08)',
};

export const SHADOWS = {
  blueGlow: {
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 8,
  },
  cyanGlow: {
    shadowColor: '#00f0ff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 6,
  },
  greenGlow: {
    shadowColor: '#22c55e',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 6,
  },
  purpleGlow: {
    shadowColor: '#a855f7',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 6,
  },
  redGlow: {
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 6,
  },
  cyberCard: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.6,
    shadowRadius: 20,
    elevation: 8,
  },
  appleCard: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 8,
  },
  appleButton: {
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 5,
  },
};
