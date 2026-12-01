import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import HomeRounded from '@mui/icons-material/HomeRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { alpha, Box, Button, Stack, Typography } from '@mui/material';
import { Link as RouterLink, useNavigate } from 'react-router';
import { tokens } from '../theme';

export function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <Box
      sx={{
        display: 'grid',
        minHeight: { xs: `calc(100dvh - ${tokens.topBarHeight + tokens.tabBarHeight}px)`, sm: '100dvh' },
        placeItems: 'center',
        px: 3,
        py: 6,
      }}
    >
      <Stack spacing={2} sx={{ alignItems: 'center', maxWidth: 520, textAlign: 'center' }}>
        {/* The number as an empty print: outlined digits on a matted frame */}
        <Box
          aria-hidden
          sx={{
            bgcolor: tokens.surface,
            border: 1,
            borderColor: 'divider',
            borderRadius: '32px',
            boxShadow: `0 24px 50px -28px ${alpha(tokens.ink, 0.5)}`,
            mb: 2,
            p: 1.25,
            transform: 'rotate(-3deg)',
          }}
        >
          <Box
            sx={{
              alignItems: 'center',
              bgcolor: tokens.pineTint,
              borderRadius: '24px',
              display: 'flex',
              justifyContent: 'center',
              px: { xs: 3, sm: 4 },
              py: { xs: 2, sm: 2.5 },
            }}
          >
            <Typography
              sx={{
                color: tokens.pine,
                fontFamily: tokens.displayFont,
                fontSize: { xs: '6rem', sm: '8.5rem' },
                fontVariationSettings: '"opsz" 96',
                fontWeight: 800,
                letterSpacing: '-0.07em',
                lineHeight: 0.85,
                pr: '0.07em',
              }}
            >
              404
            </Typography>
          </Box>
        </Box>
        <Typography
          component="h1"
          variant="h4"
          sx={{
            fontSize: { xs: '1.8rem', sm: '2.2rem' },
          }}
        >
          This page wandered off
        </Typography>
        <Typography color="text.secondary">
          The link may be broken, the page may have moved, or it may never have existed.
          Let&apos;s get you back to the social network.
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ pt: 1 }}>
          <Button component={RouterLink} to="/" variant="contained" size="large" startIcon={<HomeRounded />}>
            Go to home
          </Button>
          <Button component={RouterLink} to="/search" variant="outlined" size="large" startIcon={<SearchRounded />}>
            Search posts
          </Button>
        </Stack>
        <Button color="inherit" startIcon={<ArrowBackRounded />} onClick={() => navigate(-1)} sx={{ color: 'text.secondary' }}>
          Go back
        </Button>
      </Stack>
    </Box>
  );
}
