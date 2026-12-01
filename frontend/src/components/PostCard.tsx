import type { Post } from '../types/post';
import ChatBubbleOutlineOutlined from '@mui/icons-material/ChatBubbleOutlineOutlined';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import Favorite from '@mui/icons-material/Favorite';
import FavoriteBorder from '@mui/icons-material/FavoriteBorder';
import MoreHoriz from '@mui/icons-material/MoreHoriz';
import { alpha, Box, ButtonBase, Card, CardActions, CardContent, CardHeader, IconButton, Link, ListItemIcon, ListItemText, Menu, MenuItem, Typography } from '@mui/material';
import { useCallback, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router';
import { getPostLikers, setPostLike } from '../backend/likes';
import { useLike } from '../hooks/useLike';
import { profilePath } from '../paths';
import { usePostRefresh } from '../postRefresh';
import { tokens } from '../theme';
import { AuthoredText } from './AuthoredText';
import { CommentSection } from './CommentSection';
import { ConfirmDialog } from './ConfirmDialog';
import { LikersDialog } from './LikersDialog';
import { PostImages } from './PostImages';
import { UserAvatar } from './UserAvatar';

interface PostCardProps {
  post: Post;
  /** Given only for the user's own posts. Resolves to an error message on failure. */
  onDelete?: () => Promise<string | undefined>;
  /** The logged-in user: undefined when logged out. */
  viewerUsername?: string;
  onLogIn: () => void;
}

export function PostCard({ post, onDelete, viewerUsername, onLogIn }: PostCardProps) {
  const { author } = post;
  const hasImages = post.images.length > 0;
  const refreshPosts = usePostRefresh();
  const like = useLike(post.likedByMe, post.likes, liked => setPostLike(post.id, liked), refreshPosts);
  const [showingLikers, setShowingLikers] = useState(false);
  const loadLikers = useCallback(() => getPostLikers(post.id), [post.id]);
  const commentInputRef = useRef<HTMLTextAreaElement>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <Card
      component="article"
      sx={{
        bgcolor: tokens.surface,
        p: { xs: 0.75, sm: 1 },
      }}
    >
      <CardHeader
        avatar={(
          <IconButton
            component={RouterLink}
            to={profilePath(author.username)}
            aria-label={`View ${author.username}'s profile`}
            sx={{
              boxShadow: `0 0 0 2px ${tokens.surface}, 0 0 0 3.5px ${tokens.line}`,
              p: 0,
            }}
          >
            {/* Without an image, the Avatar shows its children: the initial of the username */}
            <UserAvatar username={author.username} avatarUrl={author.avatarUrl} sx={{ height: 38, width: 38 }} />
          </IconButton>
        )}
        title={(
          <Link component={RouterLink} to={profilePath(author.username)} color="inherit" underline="hover">
            {author.username}
          </Link>
        )}
        slotProps={{
          title: {
            sx: { fontSize: '0.95rem', fontWeight: 700, letterSpacing: '-0.005em' },
          },
          action: {
            sx: { alignSelf: 'center', m: 0 },
          },
        }}
        sx={{ px: 1.25, py: 1.25 }}
        action={onDelete && (
          <IconButton aria-label="More options" onClick={event => setMenuAnchor(event.currentTarget)} sx={{ color: 'text.secondary' }}>
            <MoreHoriz />
          </IconButton>
        )}
      />
      {onDelete && (
        <Menu
          anchorEl={menuAnchor}
          open={menuAnchor !== null}
          onClose={() => setMenuAnchor(null)}
          anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
          transformOrigin={{ horizontal: 'right', vertical: 'top' }}
        >
          <MenuItem
            onClick={() => {
              setMenuAnchor(null);
              setConfirmingDelete(true);
            }}
            sx={{ color: 'error.main' }}
          >
            <ListItemIcon sx={{ color: 'inherit' }}><DeleteOutlined fontSize="small" /></ListItemIcon>
            <ListItemText>Delete</ListItemText>
          </MenuItem>
        </Menu>
      )}
      {onDelete && (
        <ConfirmDialog
          open={confirmingDelete}
          title="Delete post?"
          message="It will be removed for everyone, with its likes and comments. This can't be undone."
          confirmLabel="Delete"
          onClose={() => setConfirmingDelete(false)}
          onConfirm={onDelete}
        />
      )}

      {hasImages
        ? (
            /* The print: the image sits inside the card's white mat. */
            <Box sx={{
              borderRadius: { xs: '18px', sm: '20px' },
              isolation: 'isolate',
              overflow: 'hidden',
            }}
            >
              <PostImages post={post} />
            </Box>
          )
        : (
            <Box
              sx={{
                alignItems: 'center',
                background: `linear-gradient(135deg, ${tokens.pineTint}, ${tokens.sunk})`,
                border: `1px solid ${alpha(tokens.pine, 0.14)}`,
                borderRadius: { xs: '18px', sm: '20px' },
                display: 'flex',
                minHeight: { xs: 152, sm: 184 },
                px: { xs: 2.25, sm: 3 },
                py: { xs: 2.5, sm: 3 },
              }}
            >
              <Typography
                component="p"
                sx={{
                  fontFamily: tokens.displayFont,
                  fontSize: { xs: '1.3rem', sm: '1.55rem' },
                  fontWeight: 550,
                  letterSpacing: '-0.025em',
                  lineHeight: 1.25,
                  m: 0,
                  overflowWrap: 'anywhere',
                  whiteSpace: 'pre-line',
                }}
              >
                {post.caption}
              </Typography>
            </Box>
          )}

      <CardActions disableSpacing sx={{ gap: 0.25, px: 0.5, pb: 0.5, pt: 1 }}>
        <IconButton
          aria-label={like.liked ? 'Unlike' : 'Like'}
          aria-pressed={like.liked}
          onClick={() => viewerUsername
            ? void like.toggle()
            : onLogIn()}
          sx={{
            '@keyframes like-pop': {
              '0%': { transform: 'scale(1)' },
              '40%': { transform: 'scale(1.3)' },
              '100%': { transform: 'scale(1)' },
            },
            'color': like.liked ? tokens.heart : 'inherit',
            '&:hover': {
              bgcolor: alpha(tokens.heart, 0.08),
              color: tokens.heart,
            },
            '& svg': {
              animation: like.liked ? 'like-pop 300ms ease-out' : 'none',
            },
          }}
        >
          {like.liked
            ? <Favorite />
            : <FavoriteBorder />}
        </IconButton>
        <IconButton
          aria-label="Comment"
          onClick={() => viewerUsername
            ? commentInputRef.current?.focus()
            : onLogIn()}
        >
          <ChatBubbleOutlineOutlined />
        </IconButton>
        <ButtonBase
          disabled={like.likes === 0}
          onClick={() => setShowingLikers(true)}
          sx={{
            '&:hover': {
              bgcolor: alpha(tokens.ink, 0.05),
            },
            '&.Mui-disabled': { color: 'text.secondary' },
            'bgcolor': tokens.sunk,
            'borderRadius': 999,
            'fontSize': 13,
            'fontVariantNumeric': 'tabular-nums',
            'fontWeight': 700,
            'ml': 'auto',
            'px': 1.5,
            'py': 0.75,
            'transition': 'background-color 140ms',
          }}
        >
          {`${like.likes.toLocaleString()} ${like.likes === 1
            ? 'like'
            : 'likes'}`}
        </ButtonBase>
        {showingLikers && (
          <LikersDialog
            onClose={() => setShowingLikers(false)}
            load={loadLikers}
            total={like.likes}
          />
        )}
      </CardActions>

      <CardContent sx={{
        '&:last-child': { pb: 1.25 },
        'pt': 0.25,
        'px': 1.25,
      }}
      >
        {hasImages && <AuthoredText username={author.username} text={post.caption} />}
        <CommentSection
          post={post}
          viewerUsername={viewerUsername}
          onLogIn={onLogIn}
          inputRef={commentInputRef}
        />
      </CardContent>
    </Card>
  );
}
