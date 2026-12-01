import { Link, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router';
import { profilePath } from '../paths';

interface AuthoredTextProps {
  username: string;
  text: string;
}

// A line of text preceded by its author in bold, used for the caption and the comments
export function AuthoredText({ username, text }: AuthoredTextProps) {
  return (
    <Typography variant="body2" sx={{ overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>
      <Link
        component={RouterLink}
        to={profilePath(username)}
        color="inherit"
        underline="hover"
        sx={{ fontWeight: 700 }}
      >
        {username}
      </Link>
      {' '}
      {text}
    </Typography>
  );
}
