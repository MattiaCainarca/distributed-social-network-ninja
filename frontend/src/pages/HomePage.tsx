import type { FeedKind } from '../hooks/useFeed';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import LocalFireDepartmentOutlined from '@mui/icons-material/LocalFireDepartmentOutlined';
import PeopleOutlined from '@mui/icons-material/PeopleOutlined';
import { Alert, alpha, Box, Button, CircularProgress, Stack, Tab, Tabs } from '@mui/material';
import { useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { PostCard } from '../components/PostCard';
import { useFeed } from '../hooks/useFeed';
import { tokens } from '../theme';

const feedWidth = 520;

interface HomePageProps {
  /** The logged-in user, who starts on Following and can delete their own posts. */
  currentUsername?: string;
  /** Changes when the feed should be loaded again, e.g. after a new post. */
  refreshKey: number;
  onDeletePost: (_id: string) => Promise<string | undefined>;
  /** Logged-out users are asked to log in to like, comment and see Following. */
  onLogIn: () => void;
}

export function HomePage(props: HomePageProps) {
  const [kind, setKind] = useState<FeedKind>(props.currentUsername
    ? 'following'
    : 'new');

  return (
    <Stack
      spacing={{ xs: 2, sm: 2.5 }}
      sx={{
        maxWidth: feedWidth,
        mx: 'auto',
        pb: 6,
        pt: { xs: 0, sm: 3 },
        px: { xs: 1.25, sm: 2 },
      }}
    >
      {/* The feed switch stays at hand while scrolling */}
      <Box
        sx={{
          backdropFilter: 'blur(14px)',
          background: `linear-gradient(${tokens.canvas} 55%, ${alpha(tokens.canvas, 0)})`,
          mx: { xs: -1.25, sm: -2 },
          position: 'sticky',
          px: { xs: 1.25, sm: 2 },
          py: 1.25,
          top: { xs: tokens.topBarHeight, sm: 0 },
          zIndex: 2,
        }}
      >
        <Tabs
          value={kind}
          onChange={(_, value: FeedKind) => setKind(value)}
          variant="fullWidth"
          sx={{ boxShadow: `0 6px 20px -12px ${alpha(tokens.ink, 0.35)}` }}
        >
          <Tab label="Following" value="following" />
          <Tab label="New" value="new" />
          <Tab label="Hot" value="hot" />
        </Tabs>
      </Box>
      {/* A new key per tab starts each feed from its first page. */}
      <Feed key={kind} kind={kind} {...props} />
    </Stack>
  );
}

function Feed({ kind, currentUsername, refreshKey, onDeletePost, onLogIn }: HomePageProps & { kind: FeedKind }) {
  const feed = useFeed(kind, currentUsername, refreshKey);

  if (kind === 'following' && !currentUsername) {
    return (
      <EmptyState
        icon={<PeopleOutlined />}
        action={<Button variant="contained" size="large" onClick={onLogIn}>Log in</Button>}
      >
        Log in to see posts from people you follow.
      </EmptyState>
    );
  }

  async function deletePost(id: string) {
    const error = await onDeletePost(id);
    if (!error)
      feed.removePost(id);
    return error;
  }

  return (
    <>
      {feed.error && <Alert severity="error">{feed.error}</Alert>}
      {!feed.loading && feed.posts.length === 0 && (
        <EmptyState
          icon={kind === 'following'
            ? <PeopleOutlined />
            : kind === 'hot'
              ? <LocalFireDepartmentOutlined />
              : <AutoAwesomeOutlined />}
        >
          {kind === 'following'
            ? 'No posts from people you follow yet. Try New, or find people in Search.'
            : kind === 'hot'
              ? 'No posts in the last 7 days.'
              : 'No posts yet.'}
        </EmptyState>
      )}
      {feed.posts.map(post => (
        <PostCard
          key={post.id}
          post={post}
          viewerUsername={currentUsername}
          onLogIn={onLogIn}
          onDelete={post.author.username === currentUsername
            ? () => deletePost(post.id)
            : undefined}
        />
      ))}
      {feed.loading && <CircularProgress sx={{ alignSelf: 'center', my: 3 }} />}
      {feed.hasMore && !feed.loading && (
        <Button onClick={() => void feed.loadMore()} size="large" sx={{ alignSelf: 'center' }} variant="outlined">
          Load more
        </Button>
      )}
    </>
  );
}
