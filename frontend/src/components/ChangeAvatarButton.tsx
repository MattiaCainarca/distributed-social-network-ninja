import type { User } from '../backend/api/backend';
import PhotoCameraOutlined from '@mui/icons-material/PhotoCameraOutlined';
import { Alert, Box, CircularProgress, Typography } from '@mui/material';
import { useRef, useState } from 'react';
import { getBackend } from '../backend/actor';
import { errorMessage } from '../errorMessage';
import { prepareImage } from '../images/prepareImage';
import { UserAvatar } from './UserAvatar';

const maxAvatarBytes = 256 * 1024;

interface ChangeAvatarButtonProps {
  username: string;
  avatarUrl?: string;
  onChanged: (_user: User) => void;
}

/** An avatar that opens the file picker when clicked or focused. */
export function ChangeAvatarButton({ username, avatarUrl, onChanged }: ChangeAvatarButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function changeAvatar(file: File) {
    setError(undefined);
    setPending(true);
    try {
      const image = await prepareImage(file, undefined, maxAvatarBytes);
      const result = await getBackend().set_avatar({
        __kind__: 'Upload',
        Upload: new Uint8Array(await image.arrayBuffer()),
      });
      if (result.__kind__ === 'Err')
        throw new Error(result.Err);
      onChanged(result.Ok);
    }
    catch (cause) {
      setError(errorMessage(cause));
    }
    finally {
      setPending(false);
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        accept="image/jpeg,image/png,image/webp"
        hidden
        type="file"
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          event.target.value = '';
          if (file)
            void changeAvatar(file);
        }}
      />
      <Box
        aria-label="Change avatar"
        aria-busy={pending}
        role="button"
        tabIndex={0}
        onClick={() => !pending && inputRef.current?.click()}
        onKeyDown={(event) => {
          if (!pending && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault();
            inputRef.current?.click();
          }
        }}
        sx={{
          'borderRadius': '50%',
          'cursor': pending ? 'wait' : 'pointer',
          'flexShrink': 0,
          'height': 120,
          'outline': 0,
          'overflow': 'hidden',
          'position': 'relative',
          'width': 120,
          '&:focus-visible': {
            boxShadow: theme => `0 0 0 4px ${theme.palette.primary.light}`,
          },
          '&:hover .avatar-edit': { opacity: 1 },
        }}
      >
        <UserAvatar username={username} avatarUrl={avatarUrl} sx={{ height: '100%', width: '100%' }} />
        <Box
          className="avatar-edit"
          sx={{
            alignItems: 'center',
            bgcolor: 'rgba(10, 66, 53, 0.62)',
            color: 'common.white',
            display: 'flex',
            flexDirection: 'column',
            inset: 0,
            justifyContent: 'center',
            opacity: pending ? 1 : 0,
            position: 'absolute',
            transition: 'opacity 160ms ease',
          }}
        >
          {pending
            ? <CircularProgress color="inherit" size={28} />
            : <PhotoCameraOutlined />}
          <Typography variant="caption" sx={{ color: 'inherit', fontWeight: 700, mt: 0.5 }}>Edit</Typography>
        </Box>
      </Box>
      {/* Under the portrait, which sits in a fixed-size frame */}
      {error && (
        <Alert
          severity="error"
          sx={{
            left: 0,
            mt: 1.5,
            position: 'absolute',
            top: '100%',
            width: 280,
            zIndex: 1,
          }}
        >
          {error}
        </Alert>
      )}
    </>
  );
}
