import AlternateEmailRounded from '@mui/icons-material/AlternateEmailRounded';
import { Alert, alpha, Box, Button, InputAdornment, Paper, Stack, TextField, Typography } from '@mui/material';
import { useState } from 'react';
import { BrandMark } from '../components/Brand';
import { tokens } from '../theme';

interface UsernameRegistrationPageProps {
  onCreateUser: (_username: string) => Promise<string | undefined>;
}

export function UsernameRegistrationPage({ onCreateUser }: UsernameRegistrationPageProps) {
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(undefined);
    setSubmitting(true);
    try {
      setError(await onCreateUser(username));
    }
    finally {
      setSubmitting(false);
    }
  }

  return (
    <Box
      sx={{
        display: 'grid',
        minHeight: { xs: `calc(100dvh - ${tokens.topBarHeight}px)`, sm: '100dvh' },
        p: 2,
        placeItems: 'center',
      }}
    >
      <Paper
        component="section"
        elevation={0}
        sx={{
          border: 1,
          borderColor: 'divider',
          borderRadius: '32px',
          boxShadow: `0 30px 60px -36px ${alpha(tokens.ink, 0.45)}`,
          maxWidth: 460,
          overflow: 'hidden',
          width: '100%',
        }}
      >
        {/* A pine band that welcomes the new member */}
        <Box
          sx={{
            background: `radial-gradient(circle at 85% 0%, ${alpha('#C9F0DD', 0.35)}, transparent 55%), ${tokens.pine}`,
            color: '#fff',
            px: { xs: 3, sm: 4 },
            py: { xs: 3, sm: 3.5 },
          }}
        >
          <Box sx={{
            borderRadius: '14px',
            boxShadow: `0 0 0 2px ${alpha('#fff', 0.35)}`,
            display: 'inline-flex',
            mb: 2.5,
          }}
          >
            <BrandMark size={44} />
          </Box>
          <Typography
            component="h1"
            sx={{
              fontFamily: tokens.displayFont,
              fontSize: { xs: '1.85rem', sm: '2.1rem' },
              fontVariationSettings: '"opsz" 96',
              fontWeight: 750,
              letterSpacing: '-0.035em',
              lineHeight: 1.05,
            }}
          >
            Choose your username
          </Typography>
          <Typography sx={{
            color: alpha('#fff', 0.8),
            mt: 1,
          }}
          >
            This name will identify you on Social network.
          </Typography>
        </Box>

        <Stack
          component="form"
          spacing={3}
          onSubmit={event => void submit(event)}
          sx={{
            p: { xs: 3, sm: 4 },
          }}
        >
          {error && <Alert severity="error">{error}</Alert>}

          <TextField
            autoComplete="username"
            autoFocus
            disabled={submitting}
            fullWidth
            helperText="3-30 lowercase characters: letters, digits, ., _ or -"
            label="Username"
            onChange={event => setUsername(event.target.value)}
            required
            value={username}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <AlternateEmailRounded fontSize="small" />
                  </InputAdornment>
                ),
              },
            }}
          />

          <Button disabled={submitting} size="large" type="submit" variant="contained">
            Create account
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
}
