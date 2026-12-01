import { Button } from '@mui/material';
import { setFollow } from '../backend/follows';
import { useFollow } from '../hooks/useFollow';

interface FollowButtonProps {
  username: string;
  followedByMe: boolean;
  onChanged?: (_following: boolean) => void;
  /** Logged-out visitors are sent to sign-in instead of issuing an update call. */
  onLogIn?: () => void;
}

/** A button for another user's profile. Its state rolls back if the update fails. */
export function FollowButton({ username, followedByMe, onChanged, onLogIn }: FollowButtonProps) {
  const follow = useFollow(followedByMe, following => setFollow(username, following), onChanged);

  return (
    <Button
      variant={follow.isFollowing ? 'outlined' : 'contained'}
      onClick={() => onLogIn
        ? onLogIn()
        : void follow.toggle()}
      aria-pressed={follow.isFollowing}
    >
      {follow.isFollowing ? 'Following' : 'Follow'}
    </Button>
  );
}
