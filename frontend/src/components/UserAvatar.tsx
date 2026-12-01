import type { SxProps, Theme } from '@mui/material/styles';
import { Avatar } from '@mui/material';
import { useAvatarSrc } from '../hooks/useAvatarSrc';

interface UserAvatarProps {
  username: string;
  avatarUrl?: string;
  alt?: string;
  sx?: SxProps<Theme>;
}

/** Shows external and canister-stored avatars through the same Avatar UI. */
export function UserAvatar({ username, avatarUrl, alt = username, sx }: UserAvatarProps) {
  const src = useAvatarSrc(username, avatarUrl);
  return (
    <Avatar src={src} alt={alt} sx={sx}>
      {username.charAt(0).toUpperCase()}
    </Avatar>
  );
}
