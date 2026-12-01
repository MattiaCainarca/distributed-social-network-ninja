import type { User } from '../types/post';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import { Alert, Avatar, Box, CircularProgress, Dialog, Divider, IconButton, List, ListItemAvatar, ListItemButton, ListItemText, Stack, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { errorMessage } from '../errorMessage';
import { profilePath } from '../paths';

interface LikersDialogProps {
  onClose: () => void;
  /** Loads the users who liked. Mount the dialog to open it: it loads on mount. */
  load: () => Promise<User[]>;
  /** The like count, to say how many are not listed (at most 500 are). */
  total: number;
}

/** "Who liked this", for a post or a comment. */
export function LikersDialog({ onClose, load, total }: LikersDialogProps) {
  const [users, setUsers] = useState<User[]>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    let ignore = false;
    load()
      .then((loaded) => {
        if (!ignore)
          setUsers(loaded);
      })
      .catch((err: unknown) => {
        if (!ignore)
          setError(errorMessage(err));
      });
    return () => {
      ignore = true;
    };
  }, [load]);

  const notListed = users
    ? total - users.length
    : 0;

  return (
    <Dialog
      open
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      slotProps={{
        paper: {
          sx: { maxWidth: 400 },
        },
      }}
    >
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          py: 2,
        }}
      >
        <Typography component="h2" variant="h6">Likes</Typography>
        <IconButton aria-label="Close" onClick={onClose} sx={{ position: 'absolute', right: 12 }}>
          <CloseOutlined />
        </IconButton>
      </Stack>
      <Divider />
      <Box sx={{
        maxHeight: 420,
        minHeight: 120,
        overflowY: 'auto',
        py: 0.5,
      }}
      >
        {error && <Alert severity="error" sx={{ m: 2 }}>{error}</Alert>}
        {!users && !error && (
          <Stack sx={{ alignItems: 'center', py: 4 }}><CircularProgress size={28} /></Stack>
        )}
        {users?.length === 0 && (
          <Typography sx={{ color: 'text.secondary', py: 4, textAlign: 'center' }}>No likes yet.</Typography>
        )}
        {users && users.length > 0 && (
          <List dense>
            {users.map(user => (
              <ListItemButton key={user.username} component={RouterLink} to={profilePath(user.username)} onClick={onClose}>
                <ListItemAvatar>
                  <Avatar src={user.avatarUrl} alt={user.username} sx={{ height: 42, width: 42 }}>{user.username.charAt(0).toUpperCase()}</Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={user.username}
                  slotProps={{
                    primary: {
                      sx: { fontWeight: 600 },
                    },
                  }}
                />
              </ListItemButton>
            ))}
          </List>
        )}
        {notListed > 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary', pb: 2, textAlign: 'center' }}>
            {`and ${notListed.toLocaleString()} more`}
          </Typography>
        )}
      </Box>
    </Dialog>
  );
}
