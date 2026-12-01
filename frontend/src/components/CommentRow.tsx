import type { Comment } from '../types/post';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import Favorite from '@mui/icons-material/Favorite';
import FavoriteBorder from '@mui/icons-material/FavoriteBorder';
import { Box, ButtonBase, IconButton, Stack } from '@mui/material';
import { useCallback, useState } from 'react';
import { getCommentLikers, setCommentLike } from '../backend/likes';
import { useLike } from '../hooks/useLike';
import { usePostRefresh } from '../postRefresh';
import { tokens } from '../theme';
import { AuthoredText } from './AuthoredText';
import { LikersDialog } from './LikersDialog';

interface CommentRowProps {
  postId: string;
  comment: Comment;
  /** The logged-in user: undefined when logged out. */
  viewerUsername?: string;
  onLogIn: () => void;
  onDelete: () => void;
}

export function CommentRow({ postId, comment, viewerUsername, onLogIn, onDelete }: CommentRowProps) {
  const refreshPosts = usePostRefresh();
  const like = useLike(comment.likedByMe, comment.likes, liked => setCommentLike(postId, comment.id, liked), refreshPosts);
  const [showingLikers, setShowingLikers] = useState(false);
  const loadLikers = useCallback(() => getCommentLikers(postId, comment.id), [postId, comment.id]);
  const own = comment.author.username === viewerUsername;

  return (
    <Stack
      direction="row"
      spacing={0.5}
      sx={{
        '&:hover .comment-delete': { opacity: 1 },
        'alignItems': 'flex-start',
      }}
    >
      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        <AuthoredText username={comment.author.username} text={comment.text} />
      </Box>
      {own && (
        <IconButton
          aria-label="Delete comment"
          className="comment-delete"
          onClick={onDelete}
          size="small"
          sx={{
            mt: -0.5,
            opacity: { xs: 1, md: 0.35 },
            transition: 'opacity 150ms',
          }}
        >
          <CloseOutlined sx={{ fontSize: 16 }} />
        </IconButton>
      )}
      {/* The heart, with its count right beside it: the count opens who liked */}
      <Stack direction="row" sx={{ alignItems: 'center', flexShrink: 0, mt: -0.5 }}>
        <IconButton
          aria-label={like.liked ? 'Unlike comment' : 'Like comment'}
          aria-pressed={like.liked}
          onClick={() => viewerUsername
            ? void like.toggle()
            : onLogIn()}
          size="small"
          sx={{
            color: like.liked ? tokens.heart : 'text.secondary',
            p: 0.5,
          }}
        >
          {like.liked
            ? <Favorite sx={{ fontSize: 14 }} />
            : <FavoriteBorder sx={{ fontSize: 14 }} />}
        </IconButton>
        <ButtonBase
          aria-label={`${like.likes} likes: see who liked this comment`}
          disabled={like.likes === 0}
          onClick={() => setShowingLikers(true)}
          sx={{
            borderRadius: 0.5,
            color: 'text.secondary',
            fontSize: 11,
            fontVariantNumeric: 'tabular-nums',
            fontWeight: 600,
            minWidth: 14,
            // Keeps its place when the count is 0, so the heart doesn't move.
            visibility: like.likes > 0
              ? 'visible'
              : 'hidden',
          }}
        >
          {like.likes.toLocaleString()}
        </ButtonBase>
      </Stack>

      {showingLikers && (
        <LikersDialog
          onClose={() => setShowingLikers(false)}
          load={loadLikers}
          total={like.likes}
        />
      )}
    </Stack>
  );
}
