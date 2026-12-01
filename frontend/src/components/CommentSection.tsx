import type { Ref } from 'react';
import type { Comment, Post } from '../types/post';
import { Button, CircularProgress, Dialog, DialogContent, DialogTitle, Divider, InputBase, Stack, Typography } from '@mui/material';
import { useState } from 'react';
import { getBackend } from '../backend/actor';
import { toComment } from '../backend/mappers';
import { errorMessage } from '../errorMessage';
import { useNotice } from '../notice';
import { usePostRefresh } from '../postRefresh';
import { tokens } from '../theme';
import { CommentRow } from './CommentRow';
import { ConfirmDialog } from './ConfirmDialog';

// Same limit as the backend, which counts characters, not UTF-16 units.
const maxCommentChars = 500;
// How many comments a closed section shows: the latest ones.
const collapsedCount = 3;

interface CommentSectionProps {
  post: Post;
  /** The logged-in user: undefined when logged out. */
  viewerUsername?: string;
  onLogIn: () => void;
  /** The comment field, so the card's comment icon can focus it. */
  inputRef?: Ref<HTMLTextAreaElement>;
}

export function CommentSection({ post, viewerUsername, onLogIn, inputRef }: CommentSectionProps) {
  const notify = useNotice();
  const refreshPosts = usePostRefresh();
  const [comments, setComments] = useState<Comment[]>(post.comments);
  const [count, setCount] = useState(post.commentCount);
  const [loadingAll, setLoadingAll] = useState(false);
  // Open after "View all": every comment, in a scrollable box.
  const [expanded, setExpanded] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  // The comment waiting for the user to confirm its deletion.
  const [toDelete, setToDelete] = useState<Comment>();
  const [error, setError] = useState<string>();

  // A reloaded feed brings the backend's comments.
  const [source, setSource] = useState(post);
  if (source !== post) {
    setSource(post);
    setComments(post.comments);
    setCount(post.commentCount);
    setExpanded(false);
  }

  const tooLong = [...text].length > maxCommentChars;
  const canSend = !sending && text.trim() !== '' && !tooLong;

  async function showAll() {
    setError(undefined);
    setLoadingAll(true);
    try {
      const all = await getBackend().get_comments(BigInt(post.id));
      setComments(all.map(toComment));
      setCount(all.length);
      setExpanded(true);
    }
    catch (err) {
      setError(errorMessage(err));
    }
    finally {
      setLoadingAll(false);
    }
  }

  async function send() {
    if (!canSend)
      return;
    setError(undefined);
    setSending(true);
    try {
      const result = await getBackend().add_comment(BigInt(post.id), text);
      if (result.__kind__ === 'Err') {
        setError(result.Err);
        return;
      }
      setComments(current => [
        ...current,
        toComment(result.Ok),
      ]);
      setCount(current => current + 1);
      setText('');
      refreshPosts();
    }
    catch (err) {
      setError(errorMessage(err));
    }
    finally {
      setSending(false);
    }
  }

  async function remove(comment: Comment): Promise<string | undefined> {
    try {
      const result = await getBackend().delete_comment(BigInt(post.id), BigInt(comment.id));
      if (result.__kind__ === 'Err')
        return result.Err;
      setComments(current => current.filter(candidate => candidate.id !== comment.id));
      setCount(current => Math.max(0, current - 1));
      notify('Comment deleted');
      refreshPosts();
      return undefined;
    }
    catch (err) {
      return errorMessage(err);
    }
  }

  // The card stays compact: the full list lives in a dialog.
  const shown = comments.slice(-collapsedCount);
  const hidden = count - shown.length;

  const rows = shown.map(comment => (
    <CommentRow
      key={comment.id}
      postId={post.id}
      comment={comment}
      viewerUsername={viewerUsername}
      onLogIn={onLogIn}
      onDelete={() => setToDelete(comment)}
    />
  ));

  return (
    <>
      {hidden > 0 && (
        <Button
          color="inherit"
          disabled={loadingAll}
          onClick={() => expanded
            ? setExpanded(false)
            : void showAll()}
          size="small"
          sx={{
            '&:hover': { bgcolor: 'transparent', color: 'text.primary' },
            'color': 'text.secondary',
            'fontWeight': 500,
            'justifyContent': 'flex-start',
            'minWidth': 0,
            'mt': 0.5,
            'px': 0,
          }}
        >
          {loadingAll
            ? 'Loading comments…'
            : `View all ${count.toLocaleString()} comments`}
        </Button>
      )}
      {shown.length > 0 && (
        <Stack
          spacing={0.75}
          sx={{
            mt: hidden > 0
              ? 0.5
              : 1,
          }}
        >
          {rows}
        </Stack>
      )}

      <Dialog fullWidth maxWidth="sm" open={expanded} onClose={() => setExpanded(false)}>
        <DialogTitle sx={{ px: 3 }}>{`${count.toLocaleString()} comments`}</DialogTitle>
        <DialogContent
          dividers
          onClick={(event) => {
            if ((event.target as HTMLElement).closest('a')) {
              setExpanded(false);
              window.dispatchEvent(new Event('post-profile-link'));
            }
          }}
        >
          <Stack
            spacing={1.25}
            sx={{
              maxHeight: '60vh',
              overflowY: 'auto',
              pr: 1,
              py: 0.5,
            }}
          >
            {comments.map(comment => (
              <CommentRow
                key={comment.id}
                postId={post.id}
                comment={comment}
                viewerUsername={viewerUsername}
                onLogIn={onLogIn}
                onDelete={() => setToDelete(comment)}
              />
            ))}
          </Stack>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== undefined}
        title="Delete comment?"
        message="It will be removed for everyone. This can't be undone."
        confirmLabel="Delete"
        onClose={() => setToDelete(undefined)}
        onConfirm={() => toDelete
          ? remove(toDelete)
          : Promise.resolve(undefined)}
      />

      {error && (
        <Typography variant="caption" sx={{ color: 'error.main', display: 'block', mt: 1 }}>
          {error}
        </Typography>
      )}

      <Divider sx={{ mt: 1.5, mx: -1.25 }} />
      {viewerUsername
        ? (
            <Stack
              component="form"
              direction="row"
              spacing={1}
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
              sx={{
                'alignItems': 'center',
                'bgcolor': tokens.sunk,
                'border': 1,
                'borderColor': 'transparent',
                'borderRadius': '20px',
                'mt': 1.25,
                'pl': 2,
                'pr': 0.5,
                'py': 0.5,
                'transition': 'border-color 160ms, background-color 160ms',
                '&:focus-within': { bgcolor: tokens.surface, borderColor: tokens.pine },
              }}
            >
              <InputBase
                disabled={sending}
                fullWidth
                inputRef={inputRef}
                maxRows={4}
                multiline
                onChange={event => setText(event.target.value)}
                onKeyDown={(event) => {
                  // Enter sends, Shift+Enter starts a new line.
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    void send();
                  }
                }}
                placeholder="Add a comment…"
                value={text}
                inputProps={{ 'aria-label': 'Add a comment' }}
                sx={{ fontSize: 14, py: 0.5 }}
              />
              {tooLong && (
                <Typography variant="caption" sx={{ color: 'error.main', whiteSpace: 'nowrap' }}>
                  {`${[...text].length}/${maxCommentChars}`}
                </Typography>
              )}
              <Button disabled={!canSend} size="small" type="submit" variant="contained" sx={{ flexShrink: 0, minWidth: 56 }}>
                {sending
                  ? <CircularProgress color="inherit" size={16} />
                  : 'Post'}
              </Button>
            </Stack>
          )
        : (
            <Button onClick={onLogIn} size="small" sx={{ fontWeight: 700, mt: 1, px: 1.25 }}>
              Log in to like and comment
            </Button>
          )}
    </>
  );
}
