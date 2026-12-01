import type { User } from '../backend/api/backend';
import type { Profile } from '../backend/mappers';
import type { Post } from '../types/post';
import GridViewOutlined from '@mui/icons-material/GridViewOutlined';
import PersonOffOutlined from '@mui/icons-material/PersonOffOutlined';
import PhotoCameraOutlined from '@mui/icons-material/PhotoCameraOutlined';
import { Alert, alpha, Box, Button, CircularProgress, Dialog, DialogContent, Stack, Typography } from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { getBackend } from '../backend/actor';
import { toPost, toProfile } from '../backend/mappers';
import { ChangeAvatarButton } from '../components/ChangeAvatarButton';
import { EmptyState } from '../components/EmptyState';
import { FollowButton } from '../components/FollowButton';
import { FollowListDialog } from '../components/FollowListDialog';
import { ImageCarousel } from '../components/ImageCarousel';
import { PostCard } from '../components/PostCard';
import { UserAvatar } from '../components/UserAvatar';
import { errorMessage } from '../errorMessage';
import { useImageSrc } from '../hooks/useImageSrc';
import { tokens } from '../theme';

const pageSize = 20;

// Scrolls without showing a scrollbar: a tall post can still be scrolled
// with the wheel, touch or keyboard.
const hiddenScrollbar = {
  '&::-webkit-scrollbar': { display: 'none' },
  'scrollbarWidth': 'none',
} as const;

interface ProfilePageProps {
  currentUser?: User;
  createdPost?: Post;
  onUserChanged: (_user: User) => void;
  onDeletePost: (_id: string) => Promise<string | undefined>;
  onLogIn: () => void;
}

function Stat({ value, label, onClick }: { value: number; label: string; onClick?: () => void }) {
  return (
    <Box
      onClick={onClick}
      sx={{
        'borderRadius': 4,
        'cursor': onClick ? 'pointer' : 'default',
        'flex': { xs: 1, sm: '0 0 auto' },
        'minWidth': { sm: 112 },
        'px': { xs: 1, sm: 2 },
        'py': 1.25,
        'textAlign': { xs: 'center', sm: 'left' },
        'transition': 'background-color 140ms',
        '&:hover': onClick
          ? {
              bgcolor: alpha(tokens.ink, 0.045),
            }
          : undefined,
      }}
    >
      <Typography
        sx={{
          fontFamily: tokens.displayFont,
          fontSize: { xs: '1.35rem', sm: '1.6rem' },
          fontVariantNumeric: 'tabular-nums',
          fontWeight: 700,
          letterSpacing: '-0.03em',
          lineHeight: 1.1,
        }}
      >
        {value.toLocaleString()}
      </Typography>
      <Typography color="text.secondary" variant="body2" sx={{ fontWeight: 500 }}>{label}</Typography>
    </Box>
  );
}

function TileImage({ post, position }: { post: Post; position: number }) {
  const image = post.images[position]!;
  const src = useImageSrc(post.id, image);
  return (
    <Box
      component="img"
      src={src}
      alt={post.caption || `Post by ${post.author.username}`}
      sx={{
        display: 'block',
        height: '100%',
        objectFit: 'cover',
        transition: `transform 420ms ${tokens.ease}`,
        width: '100%',
      }}
    />
  );
}

function PostTile({ post, onClick }: { post: Post; onClick: () => void }) {
  const [imageIndex, setImageIndex] = useState(0);
  const hasImages = post.images.length > 0;
  return (
    <Box
      onClick={(event) => {
        if (!(event.target as HTMLElement).closest('button'))
          onClick();
      }}
      sx={{
        'bgcolor': tokens.surface,
        'aspectRatio': '1 / 1',
        'borderRadius': { xs: '10px', sm: '16px' },
        'cursor': 'pointer',
        'isolation': 'isolate',
        'overflow': 'hidden',
        'position': 'relative',
        '&::after': {
          borderRadius: 'inherit',
          boxShadow: `inset 0 0 0 1px ${alpha(tokens.ink, 0.08)}`,
          content: '""',
          inset: 0,
          pointerEvents: 'none',
          position: 'absolute',
        },
        '&:hover img': hasImages
          ? { transform: 'scale(1.04)' }
          : undefined,
      }}
    >
      {hasImages
        ? (
            <ImageCarousel
              count={post.images.length}
              index={imageIndex}
              onIndexChange={setImageIndex}
              renderSlide={position => <TileImage post={post} position={position} />}
            />
          )
        : (
            <Stack
              spacing={1}
              sx={{
                background: `linear-gradient(145deg, ${tokens.pineTint}, ${tokens.sunk})`,
                height: '100%',
                justifyContent: 'space-between',
                p: { xs: 1.25, sm: 2 },
              }}
            >
              <Typography
                sx={{
                  display: '-webkit-box',
                  fontFamily: tokens.displayFont,
                  fontSize: { xs: '0.9rem', sm: '1.1rem' },
                  fontWeight: 600,
                  letterSpacing: '-0.025em',
                  lineHeight: 1.24,
                  overflow: 'hidden',
                  overflowWrap: 'anywhere',
                  WebkitBoxOrient: 'vertical',
                  WebkitLineClamp: { xs: 5, sm: 6 },
                  whiteSpace: 'pre-line',
                }}
              >
                {post.caption}
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
                Text post
              </Typography>
            </Stack>
          )}
    </Box>
  );
}

export function ProfilePage(props: ProfilePageProps) {
  const { username } = useParams();

  if (!username)
    return <EmptyState icon={<PersonOffOutlined />}>User not found</EmptyState>;

  return (
    <ProfileContent
      key={`${username}:${props.currentUser?.username ?? ''}:${props.currentUser?.avatar_url ?? ''}`}
      username={username}
      {...props}
    />
  );
}

interface ProfileContentProps extends ProfilePageProps {
  username: string;
}

function ProfileContent({ username, currentUser, createdPost, onUserChanged, onDeletePost, onLogIn }: ProfileContentProps) {
  const [profile, setProfile] = useState<Profile | null>();
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string>();
  const [selectedPost, setSelectedPost] = useState<Post>();
  const [showingList, setShowingList] = useState<'followers' | 'following'>();
  const [postSource, setPostSource] = useState(createdPost);

  if (createdPost && createdPost.author.username === username && postSource?.id !== createdPost.id) {
    setPostSource(createdPost);
    setPosts(current => current.some(post => post.id === createdPost.id)
      ? current
      : [createdPost, ...current]);
    setProfile(current => current && { ...current, postCount: current.postCount + 1 });
  }

  useEffect(() => {
    const closePost = () => setSelectedPost(undefined);
    window.addEventListener('post-profile-link', closePost);
    return () => window.removeEventListener('post-profile-link', closePost);
  }, []);

  useEffect(() => {
    const requestedUsername = username;
    let disposed = false;

    async function load() {
      try {
        const loadedProfile = await getBackend().get_profile(requestedUsername);
        if (disposed)
          return;
        if (!loadedProfile) {
          setProfile(null);
          return;
        }
        const loadedPosts = await getBackend().get_user_posts(requestedUsername, null, pageSize);
        if (!disposed) {
          setProfile(toProfile(loadedProfile));
          setPosts(loadedPosts.map(toPost));
          setHasMore(loadedPosts.length === pageSize);
        }
      }
      catch (cause) {
        if (!disposed)
          setError(errorMessage(cause));
      }
      finally {
        if (!disposed)
          setLoading(false);
      }
    }

    void load();
    return () => {
      disposed = true;
    };
  }, [username]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || posts.length === 0)
      return;
    const requestedUsername = username;
    setLoadingMore(true);
    try {
      const cursor = BigInt(posts[posts.length - 1]!.id);
      const next = await getBackend().get_user_posts(requestedUsername, cursor, pageSize);
      setPosts(current => [
        ...current,
        ...next.map(toPost),
      ]);
      setHasMore(next.length === pageSize);
    }
    catch (cause) {
      setError(errorMessage(cause));
    }
    finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, posts, username]);

  if (loading)
    return <Box sx={{ display: 'grid', minHeight: '80dvh', placeItems: 'center' }}><CircularProgress /></Box>;

  if (error) {
    return (
      <Alert
        severity="error"
        sx={{
          m: { xs: 2, sm: 4 },
        }}
      >
        {error}
      </Alert>
    );
  }

  if (!profile)
    return <EmptyState icon={<PersonOffOutlined />}>User not found</EmptyState>;

  const isOwnProfile = currentUser?.username === profile.username;

  function updateFollow(following: boolean) {
    setProfile((current) => {
      if (!current || current.followedByMe === following)
        return current;
      return {
        ...current,
        followedByMe: following,
        followers: Math.max(0, current.followers + (following
          ? 1
          : -1)),
      };
    });
  }

  async function deleteSelectedPost() {
    if (!selectedPost)
      return undefined;
    const result = await onDeletePost(selectedPost.id);
    if (!result) {
      setPosts(current => current.filter(post => post.id !== selectedPost.id));
      setProfile(current => current && {
        ...current,
        postCount: Math.max(0, current.postCount - 1),
      });
      setSelectedPost(undefined);
    }
    return result;
  }

  return (
    <Stack
      spacing={{ xs: 3, sm: 4 }}
      sx={{
        maxWidth: 940,
        mx: 'auto',
        px: { xs: 1.25, sm: 3 },
        py: { xs: 2, sm: 5 },
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={{ xs: 2.5, sm: 4 }}
        // A gap, so the absolutely placed wash takes no room.
        useFlexGap
        sx={{
          alignItems: { xs: 'flex-start', sm: 'center' },
          bgcolor: tokens.surface,
          border: 1,
          borderColor: 'divider',
          borderRadius: { xs: '26px', sm: '32px' },
          p: { xs: 2.5, sm: 4 },
          position: 'relative',
        }}
      >
        {/* A soft pine wash behind the portrait */}
        <Box
          aria-hidden
          sx={{
            borderRadius: 'inherit',
            inset: 0,
            overflow: 'hidden',
            pointerEvents: 'none',
            position: 'absolute',
          }}
        >
          <Box
            sx={{
              background: `radial-gradient(closest-side, ${alpha(tokens.pine, 0.16)}, transparent)`,
              height: 420,
              left: -140,
              position: 'absolute',
              top: -170,
              width: 460,
            }}
          />
        </Box>
        {/* The portrait, matted like a print */}
        <Box
          sx={{
            'bgcolor': tokens.surface,
            'borderRadius': '50%',
            'boxShadow': `0 0 0 1px ${tokens.line}, 0 14px 30px -14px ${alpha(tokens.ink, 0.45)}`,
            'flexShrink': 0,
            'p': 0.75,
            'position': 'relative',
            '& > .MuiAvatar-root, & > [role="button"]': {
              fontSize: { xs: '2.25rem', sm: '3rem' },
              height: { xs: 96, sm: 136 },
              width: { xs: 96, sm: 136 },
            },
          }}
        >
          {isOwnProfile
            ? <ChangeAvatarButton username={profile.username} avatarUrl={profile.avatarUrl} onChanged={onUserChanged} />
            : <UserAvatar username={profile.username} avatarUrl={profile.avatarUrl} sx={{ height: 120, width: 120 }} />}
        </Box>
        <Stack
          spacing={{ xs: 1.5, sm: 2 }}
          sx={{
            flexGrow: 1,
            minWidth: 0,
            position: 'relative',
            width: { xs: '100%', sm: 'auto' },
          }}
        >
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography
              component="h1"
              sx={{
                fontFamily: tokens.displayFont,
                fontSize: { xs: '1.9rem', sm: '2.6rem' },
                fontVariationSettings: '"opsz" 96',
                fontWeight: 750,
                letterSpacing: '-0.04em',
                lineHeight: 1.02,
                minWidth: 0,
                overflowWrap: 'anywhere',
              }}
            >
              {profile.username}
            </Typography>
            {!isOwnProfile && (
              <FollowButton
                username={profile.username}
                followedByMe={profile.followedByMe}
                onChanged={updateFollow}
                onLogIn={currentUser ? undefined : onLogIn}
              />
            )}
          </Stack>
          <Stack
            direction="row"
            spacing={0.5}
            sx={{
              bgcolor: { xs: tokens.sunk, sm: 'transparent' },
              borderRadius: 5,
              mx: { sm: -2 },
              p: { xs: 0.5, sm: 0 },
            }}
          >
            <Stat value={profile.postCount} label="Posts" />
            <Stat value={profile.followers} label="Followers" onClick={() => setShowingList('followers')} />
            <Stat value={profile.following} label="Following" onClick={() => setShowingList('following')} />
          </Stack>
        </Stack>
      </Stack>

      <Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 2, px: 0.5 }}>
          <GridViewOutlined sx={{ color: 'text.secondary', fontSize: 20 }} />
          <Typography component="h2" variant="h6">Posts</Typography>
        </Stack>
        {posts.length === 0
          ? <EmptyState icon={<PhotoCameraOutlined />}>No posts yet.</EmptyState>
          : (
              <Box sx={{
                display: 'grid',
                gap: { xs: 0.5, sm: 1.5 },
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              }}
              >
                {posts.map(post => <PostTile key={post.id} post={post} onClick={() => setSelectedPost(post)} />)}
              </Box>
            )}
      </Box>

      {hasMore && (
        <Button disabled={loadingMore} onClick={() => void loadMore()} size="large" sx={{ alignSelf: 'center' }} variant="outlined">
          {loadingMore
            ? <CircularProgress size={20} />
            : 'Load more'}
        </Button>
      )}

      <Dialog
        fullWidth
        maxWidth="sm"
        open={selectedPost !== undefined}
        onClose={() => setSelectedPost(undefined)}
        slotProps={{
          paper: {
            // The post card floats on its own over the backdrop.
            sx: {
              ...hiddenScrollbar,
              bgcolor: 'transparent',
              borderRadius: '26px',
              boxShadow: 'none',
              maxWidth: 560,
              mx: 1.25,
              width: 'calc(100% - 20px)',
            },
          },
        }}
      >
        <DialogContent
          onClick={(event) => {
            if ((event.target as HTMLElement).closest('a'))
              setSelectedPost(undefined);
          }}
          sx={{
            ...hiddenScrollbar,
            p: 0,
          }}
        >
          {selectedPost && (
            <PostCard
              post={selectedPost}
              viewerUsername={currentUser?.username}
              onLogIn={onLogIn}
              onDelete={isOwnProfile ? deleteSelectedPost : undefined}
            />
          )}
        </DialogContent>
      </Dialog>
      {showingList && <FollowListDialog username={profile.username} kind={showingList} onClose={() => setShowingList(undefined)} />}
    </Stack>
  );
}
