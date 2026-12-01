import type { ReactNode } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { tokens } from '../theme';

interface EmptyStateProps {
  icon: ReactNode;
  children: ReactNode;
  /** A button or link shown under the message. */
  action?: ReactNode;
}

/** A quiet message for an empty list, with an icon on a tinted disc. */
export function EmptyState({ icon, children, action }: EmptyStateProps) {
  return (
    <Stack
      spacing={2}
      sx={{
        alignItems: 'center',
        px: 2,
        py: 6,
        textAlign: 'center',
      }}
    >
      <Box
        sx={{
          '& svg': { fontSize: 28 },
          'alignItems': 'center',
          'bgcolor': tokens.pineTint,
          'borderRadius': '50%',
          'color': tokens.pine,
          'display': 'flex',
          'height': 64,
          'justifyContent': 'center',
          'width': 64,
        }}
      >
        {icon}
      </Box>
      <Typography sx={{ color: 'text.secondary', maxWidth: 340 }}>{children}</Typography>
      {action}
    </Stack>
  );
}
