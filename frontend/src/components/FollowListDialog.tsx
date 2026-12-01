import type { User } from '../types/post';
import { Button, Dialog, DialogContent, DialogTitle, List, ListItemButton, ListItemText } from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { getBackend } from '../backend/actor';
import { toUser } from '../backend/mappers';
import { errorMessage } from '../errorMessage';
import { profilePath } from '../paths';
import { UserAvatar } from './UserAvatar';

interface FollowListDialogProps {
  username: string;
  kind: 'followers' | 'following';
  onClose: () => void;
}

export function FollowListDialog({ username, kind, onClose }: FollowListDialogProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(async (cursor: string | null) => {
    try {
      const result = kind === 'followers'
        ? await getBackend().get_followers(username, cursor, 100)
        : await getBackend().get_following(username, cursor, 100);
      const page = (result ?? []).map(toUser);
      setUsers(current => cursor
        ? [
            ...current,
            ...page,
          ]
        : page);
      setHasMore(page.length === 100);
    }
    catch (cause) {
      setError(errorMessage(cause));
    }
  }, [kind, username]);

  useEffect(() => {
    void load(null);
  }, [load]);
  const title = kind === 'followers'
    ? 'Followers'
    : 'Following';

  return (
    <Dialog
      fullWidth
      maxWidth="xs"
      open
      onClose={onClose}
      slotProps={{
        paper: {
          sx: { maxWidth: 400 },
        },
      }}
    >
      <DialogTitle sx={{ textAlign: 'center' }}>{title}</DialogTitle>
      <DialogContent dividers sx={{ maxHeight: '60vh', p: 0 }}>
        {error && <ListItemText primary={error} sx={{ color: 'error.main', px: 3, py: 1 }} />}
        <List sx={{ py: 0.75 }}>
          {users.map(user => (
            <ListItemButton key={user.username} component={RouterLink} to={profilePath(user.username)} onClick={onClose}>
              <UserAvatar username={user.username} avatarUrl={user.avatarUrl} sx={{ height: 42, mr: 1.75, width: 42 }} />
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
        {hasMore && <Button fullWidth onClick={() => void load(users.at(-1)?.username ?? null)} sx={{ borderRadius: 0, py: 1.5 }}>Load more</Button>}
      </DialogContent>
    </Dialog>
  );
}
