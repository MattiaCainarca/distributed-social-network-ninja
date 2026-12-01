import { alpha, createTheme } from '@mui/material/styles';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/instrument-sans/wdth.css';

/**
 * The visual language of the app, named "Print": photos are shown like
 * photographic prints on a white mat, laid on a cool porcelain canvas, with a
 * single pine-green accent. Every component reads its colours from here.
 */
export const tokens = {
  canvas: '#ECEFED',
  surface: '#FFFFFF',
  sunk: '#F4F6F5',
  ink: '#14201B',
  inkSoft: '#56645E',
  inkFaint: '#8A9690',
  line: '#DAE1DD',
  pine: '#0F5C4A',
  pineDeep: '#0A4235',
  pineTint: '#E2EEE9',
  heart: '#E5484D',
  danger: '#C8372D',
  displayFont: '"Bricolage Grotesque Variable", "Instrument Sans Variable", system-ui, sans-serif',
  textFont: '"Instrument Sans Variable", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  /** Width of the navigation rail: full on desktop, icons only on tablets. */
  railWidth: { sm: 84, lg: 248 },
  /** Heights of the phone top bar and tab bar. */
  topBarHeight: 56,
  tabBarHeight: 64,
  ease: 'cubic-bezier(0.2, 0, 0, 1)',
} as const;

const ringShadow = `0 0 0 3px ${alpha(tokens.pine, 0.28)}`;
const floatShadow = `0 1px 2px ${alpha(tokens.ink, 0.06)}, 0 18px 48px -16px ${alpha(tokens.ink, 0.28)}`;

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: tokens.pine,
      dark: tokens.pineDeep,
      light: '#3E8571',
      contrastText: '#fff',
    },
    error: { main: tokens.danger },
    success: { main: tokens.pine },
    text: { primary: tokens.ink, secondary: tokens.inkSoft, disabled: tokens.inkFaint },
    divider: tokens.line,
    background: { default: tokens.canvas, paper: tokens.surface },
    action: {
      hover: alpha(tokens.ink, 0.05),
      selected: tokens.pineTint,
    },
    grey: { 100: tokens.sunk },
  },
  typography: {
    fontFamily: tokens.textFont,
    fontSize: 14,
    h1: { fontFamily: tokens.displayFont, fontWeight: 700, letterSpacing: '-0.03em' },
    h2: { fontFamily: tokens.displayFont, fontWeight: 700, letterSpacing: '-0.03em' },
    h3: { fontFamily: tokens.displayFont, fontWeight: 700, letterSpacing: '-0.025em' },
    h4: { fontFamily: tokens.displayFont, fontWeight: 700, letterSpacing: '-0.025em' },
    h5: { fontFamily: tokens.displayFont, fontWeight: 700, letterSpacing: '-0.02em' },
    h6: {
      fontFamily: tokens.displayFont,
      fontWeight: 650,
      letterSpacing: '-0.015em',
      fontSize: '1.15rem',
    },
    body1: { lineHeight: 1.55 },
    body2: { lineHeight: 1.5 },
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 },
    caption: { color: tokens.inkSoft },
  },
  shape: { borderRadius: 8 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        'html': { WebkitTextSizeAdjust: '100%' },
        'body': {
          backgroundColor: tokens.canvas,
          color: tokens.ink,
          fontFeatureSettings: '"ss01", "cv11"',
          WebkitFontSmoothing: 'antialiased',
          MozOsxFontSmoothing: 'grayscale',
        },
        '::selection': {
          backgroundColor: alpha(tokens.pine, 0.2),
        },
        ':focus-visible': { outline: `2px solid ${tokens.pine}`, outlineOffset: 2 },
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            animationDuration: '0.01ms !important',
            transitionDuration: '0.01ms !important',
          },
        },
      },
    },
    MuiButtonBase: {
      defaultProps: { disableRipple: false },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          'borderRadius': 999,
          'paddingInline': 18,
          'transition': `background-color 160ms ${tokens.ease}, color 160ms, border-color 160ms, transform 120ms ${tokens.ease}`,
          '&:active': { transform: 'scale(0.97)' },
          '&.Mui-focusVisible': { boxShadow: ringShadow },
        },
        sizeSmall: { paddingInline: 12 },
        sizeLarge: { paddingBlock: 11, paddingInline: 24, fontSize: '0.95rem' },
        outlined: {
          'borderColor': tokens.line,
          'color': tokens.ink,
          'backgroundColor': tokens.surface,
          '&:hover': { borderColor: tokens.ink, backgroundColor: tokens.surface },
        },
        text: {
          '&:hover': {
            backgroundColor: alpha(tokens.pine, 0.07),
          },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          'transition': `background-color 160ms, color 160ms, transform 120ms ${tokens.ease}`,
          '&:hover': {
            backgroundColor: alpha(tokens.ink, 0.06),
          },
          '&:active': { transform: 'scale(0.92)' },
          '&.Mui-focusVisible': { boxShadow: ringShadow },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        rounded: { borderRadius: 20 },
        outlined: { borderColor: tokens.line },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 26,
          border: `1px solid ${tokens.line}`,
          boxShadow: `0 1px 0 ${alpha(tokens.ink, 0.03)}`,
        },
      },
    },
    MuiBackdrop: {
      styleOverrides: {
        root: {
          '&:not(.MuiBackdrop-invisible)': {
            backgroundColor: alpha(tokens.ink, 0.42),
            backdropFilter: 'blur(6px)',
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          'borderRadius': 28,
          'boxShadow': floatShadow,
          '&.MuiDialog-paperFullScreen': { borderRadius: 0 },
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontFamily: tokens.displayFont,
          fontWeight: 650,
          fontSize: '1.2rem',
          letterSpacing: '-0.015em',
          paddingBlock: 18,
        },
      },
    },
    MuiDialogContent: {
      styleOverrides: {
        dividers: { borderColor: tokens.line },
      },
    },
    MuiTabs: {
      styleOverrides: {
        root: {
          backgroundColor: tokens.surface,
          border: `1px solid ${tokens.line}`,
          borderRadius: 999,
          minHeight: 0,
          padding: 4,
        },
        indicator: {
          backgroundColor: tokens.ink,
          borderRadius: 999,
          height: '100%',
          zIndex: 0,
          transition: `left 320ms ${tokens.ease}, width 320ms ${tokens.ease}`,
        },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          'zIndex': 1,
          'minHeight': 40,
          'borderRadius': 999,
          'fontWeight': 600,
          'fontSize': '0.92rem',
          'color': tokens.inkSoft,
          'transition': 'color 200ms',
          '&:hover': { color: tokens.ink },
          '&.Mui-selected': { color: '#fff' },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          'borderRadius': 16,
          'backgroundColor': tokens.surface,
          'transition': 'box-shadow 160ms',
          '& .MuiOutlinedInput-notchedOutline': { borderColor: tokens.line, transition: 'border-color 160ms' },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: tokens.inkFaint },
          '&.Mui-focused': { boxShadow: ringShadow },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: tokens.pine, borderWidth: 1 },
          '&.Mui-error.Mui-focused': { boxShadow: `0 0 0 3px ${alpha(tokens.danger, 0.2)}` },
        },
      },
    },
    MuiFormHelperText: {
      styleOverrides: {
        root: { marginInline: 4, marginTop: 6 },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          alignItems: 'center',
          variants: [
            {
              props: { variant: 'standard', severity: 'error' },
              style: { backgroundColor: '#FBECEA', color: '#7A1F18' },
            },
            {
              props: { variant: 'standard', severity: 'warning' },
              style: { backgroundColor: '#FBF3E2', color: '#6B4A0E' },
            },
            {
              props: { variant: 'filled', severity: 'success' },
              style: { backgroundColor: tokens.ink, color: '#fff' },
            },
          ],
        },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: 16,
          boxShadow: floatShadow,
          border: `1px solid ${tokens.line}`,
          minWidth: 180,
        },
        list: { padding: 6 },
      },
    },
    MuiMenuItem: {
      styleOverrides: {
        root: { borderRadius: 10, fontWeight: 600, minHeight: 42 },
      },
    },
    MuiAvatar: {
      styleOverrides: {
        root: {
          fontFamily: tokens.displayFont,
          fontWeight: 700,
        },
        colorDefault: {
          backgroundColor: tokens.pineTint,
          color: tokens.pine,
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          'borderRadius': 14,
          'marginInline': 6,
          'paddingBlock': 8,
          'transition': 'background-color 140ms',
          '&.Mui-selected': { backgroundColor: tokens.pineTint },
        },
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: {
          'backgroundColor': tokens.sunk,
          'border': `1px solid ${tokens.line}`,
          'borderRadius': 999,
          'padding': 3,
          'gap': 3,
          '& .MuiToggleButtonGroup-grouped': {
            border: 0,
            borderRadius: '999px !important',
            margin: 0,
          },
        },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          'color': tokens.inkSoft,
          'fontWeight': 600,
          'textTransform': 'none',
          '&.Mui-selected, &.Mui-selected:hover': {
            backgroundColor: tokens.surface,
            color: tokens.ink,
            boxShadow: `0 1px 2px ${alpha(tokens.ink, 0.12)}, 0 0 0 1px ${tokens.line}`,
          },
        },
      },
    },
    MuiSlider: {
      styleOverrides: {
        rail: { backgroundColor: tokens.line, opacity: 1 },
        thumb: {
          'backgroundColor': tokens.surface,
          'border': `2px solid ${tokens.pine}`,
          'width': 18,
          'height': 18,
          '&:hover, &.Mui-focusVisible': { boxShadow: ringShadow },
        },
        valueLabel: { backgroundColor: tokens.ink, borderRadius: 8, fontWeight: 600 },
      },
    },
    MuiSkeleton: {
      styleOverrides: {
        root: {
          backgroundColor: alpha(tokens.ink, 0.07),
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: { borderColor: tokens.line },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: tokens.ink,
          borderRadius: 8,
          fontSize: 12,
          fontWeight: 600,
          padding: '6px 10px',
        },
      },
    },
    MuiSnackbar: {
      styleOverrides: {
        root: {
          '@media (max-width: 599.95px)': { bottom: tokens.tabBarHeight + 16 },
        },
      },
    },
  },
});
