import type { SxProps, Theme } from '@mui/material/styles';
import { Box, Typography } from '@mui/material';
import { tokens } from '../theme';

/** The logo: three linked nodes on a print, for a network with no centre. */
export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <Box
      component="svg"
      viewBox="0 0 40 40"
      aria-hidden
      sx={{
        display: 'block',
        flexShrink: 0,
        height: size,
        width: size,
      }}
    >
      <rect width="40" height="40" rx="12" fill={tokens.pine} />
      <rect x="5" y="5" width="30" height="30" rx="8" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="1.5" />
      <path d="M13 26.5 20 13.5 27 26.5Z" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx="20" cy="13.5" r="3.6" fill="#fff" />
      <circle cx="13" cy="26.5" r="3.6" fill="#fff" />
      <circle cx="27" cy="26.5" r="3.6" fill="#C9F0DD" />
    </Box>
  );
}

interface BrandProps {
  /** Hides the name, leaving the mark alone (tablet rail). */
  compact?: boolean;
  size?: number;
  sx?: SxProps<Theme>;
}

export function Brand({ compact = false, size = 34, sx }: BrandProps) {
  return (
    <Box sx={[
      {
        alignItems: 'center',
        display: 'flex',
        gap: 1.25,
        minWidth: 0,
      },
      ...(Array.isArray(sx)
        ? sx
        : [sx]),
    ]}
    >
      <BrandMark size={size} />
      {!compact && (
        <Typography
          component="span"
          sx={{
            fontFamily: tokens.displayFont,
            fontSize: size * 0.56,
            fontVariationSettings: '"opsz" 96',
            fontWeight: 700,
            letterSpacing: '-0.035em',
            lineHeight: 1,
            whiteSpace: 'nowrap',
          }}
        >
          Social network
        </Typography>
      )}
    </Box>
  );
}
