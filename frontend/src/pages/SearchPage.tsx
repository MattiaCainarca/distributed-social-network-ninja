import type { User } from '../types/post';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import PersonSearchOutlined from '@mui/icons-material/PersonSearchOutlined';
import Search from '@mui/icons-material/Search';
import TravelExploreOutlined from '@mui/icons-material/TravelExploreOutlined';
import {
  Box,
  CircularProgress,
  InputAdornment,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { getBackend } from '../backend/actor';
import { toUser } from '../backend/mappers';
import { EmptyState } from '../components/EmptyState';
import { UserAvatar } from '../components/UserAvatar';
import { errorMessage } from '../errorMessage';
import { profilePath } from '../paths';
import { tokens } from '../theme';

const maxContentWidth = 560;

export function SearchPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  function handleQueryChange(value: string) {
    setQuery(value);
    if (!value.trim()) {
      setResults([]);
      setError(undefined);
      setLoading(false);
    }
    else {
      setLoading(true);
    }
  }

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }

    let ignore = false;

    const timer = setTimeout(async () => {
      try {
        const users = await getBackend().search_users(trimmed, 20);
        if (!ignore) {
          setResults(users.map(toUser));
          setError(undefined);
        }
      }
      catch (cause) {
        if (!ignore) {
          setError(errorMessage(cause));
        }
      }
      finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [query]);

  const trimmed = query.trim();

  return (
    <Stack
      spacing={3}
      sx={{
        maxWidth: maxContentWidth,
        mx: 'auto',
        px: { xs: 1.5, sm: 2 },
        py: { xs: 3, sm: 6 },
        width: '100%',
      }}
    >
      <Typography
        component="h1"
        sx={{
          fontFamily: tokens.displayFont,
          fontSize: { xs: '2.2rem', sm: '3rem' },
          fontVariationSettings: '"opsz" 96',
          fontWeight: 750,
          letterSpacing: '-0.045em',
          lineHeight: 1,
          px: 0.5,
        }}
      >
        Search
      </Typography>

      <TextField
        autoFocus
        fullWidth
        placeholder="Search by username..."
        value={query}
        onChange={event => handleQueryChange(event.target.value)}
        slotProps={{
          input: {
            sx: {
              '& input': { py: 2 },
              'borderRadius': 999,
              'boxShadow': `0 10px 30px -18px rgba(20, 32, 27, 0.45)`,
              'fontSize': '1.05rem',
              'pl': 1,
            },
            startAdornment: (
              <InputAdornment position="start">
                <Search sx={{ color: tokens.pine, ml: 1 }} />
              </InputAdornment>
            ),
          },
        }}
      />

      {loading && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress size={32} />
        </Box>
      )}

      {error && (
        <Typography color="error" sx={{ py: 2, textAlign: 'center' }}>
          {error}
        </Typography>
      )}

      {!loading && !error && !trimmed && (
        <EmptyState icon={<TravelExploreOutlined />}>Type a username</EmptyState>
      )}

      {!loading && !error && trimmed && results.length === 0 && (
        <EmptyState icon={<PersonSearchOutlined />}>No users found</EmptyState>
      )}

      {!loading && results.length > 0 && (
        <Paper
          elevation={0}
          sx={{
            borderColor: 'divider',
            borderRadius: '24px',
            borderStyle: 'solid',
            borderWidth: 1,
            overflow: 'hidden',
          }}
        >
          <List sx={{ py: 0.75 }}>
            {results.map(user => (
              <ListItemButton
                key={user.username}
                component={RouterLink}
                to={profilePath(user.username)}
                sx={{
                  '& .search-chevron': { opacity: 0.35, transition: `opacity 160ms, transform 200ms ${tokens.ease}` },
                  '&:hover .search-chevron': { opacity: 1, transform: 'translateX(2px)' },
                  'py': 1.25,
                }}
              >
                <UserAvatar
                  username={user.username}
                  avatarUrl={user.avatarUrl}
                  sx={{ height: 46, mr: 2, width: 46 }}
                />
                <ListItemText
                  primary={user.username}
                  slotProps={{
                    primary: {
                      sx: {
                        fontSize: '1rem',
                        fontWeight: 650,
                      },
                    },
                  }}
                />
                <ChevronRightRounded className="search-chevron" sx={{ color: 'text.secondary' }} />
              </ListItemButton>
            ))}
          </List>
        </Paper>
      )}
    </Stack>
  );
}
