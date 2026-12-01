import type { SlideProps } from '@mui/material';
import type { User } from './backend/api/backend';
import type { Post } from './types/post';
import { AuthClient } from '@icp-sdk/auth/client';
import { Alert, Box, CircularProgress, Slide, Snackbar } from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { Route, Routes } from 'react-router';
import { getBackend, setBackendIdentity } from './backend/actor';
import { CreatePostDialog } from './components/CreatePostDialog';
import { Sidebar } from './components/Sidebar';
import { errorMessage } from './errorMessage';
import { NoticeContext } from './notice';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProfilePage } from './pages/ProfilePage';
import { SearchPage } from './pages/SearchPage';
import { UsernameRegistrationPage } from './pages/UsernameRegistrationPage';
import { PostRefreshContext } from './postRefresh';
import { tokens } from './theme';

// During local development HttpAgent otherwise resolves localhost, where the
// mainnet Internet Identity canister does not exist. The app actor still uses
// the local network through the `ic_env` cookie.
const INTERNET_IDENTITY_API_HOST = 'https://icp-api.io';

function SlideUp(props: SlideProps) {
  return <Slide {...props} direction="up" />;
}

export function App() {
  const [authClient] = useState(() => new AuthClient({
    agentOptions: { host: INTERNET_IDENTITY_API_HOST },
  }));
  const [principal, setPrincipal] = useState<string>();
  const [user, setUser] = useState<User | null>();
  const [authError, setAuthError] = useState<string>();
  const [authPending, setAuthPending] = useState(false);
  const [creatingPost, setCreatingPost] = useState(false);
  const [createdPost, setCreatedPost] = useState<Post>();
  // A short confirmation shown at the bottom of the screen.
  const [notice, setNotice] = useState<string>();
  const [postRefreshKey, setPostRefreshKey] = useState(0);

  const loadMyUser = useCallback(async (expectedPrincipal: string) => {
    setUser(undefined);
    try {
      const currentUser = await getBackend().get_my_user();
      if (authClient.getPrincipal()?.toText() === expectedPrincipal)
        setUser(currentUser);
    }
    catch (error) {
      if (authClient.getPrincipal()?.toText() === expectedPrincipal) {
        setUser(undefined);
        setAuthError(error instanceof Error
          ? error.message
          : String(error));
      }
    }
  }, [authClient]);

  useEffect(() => {
    let disposed = false;

    async function syncAuthentication() {
      if (!authClient.isAuthenticated()) {
        setBackendIdentity();
        if (!disposed) {
          setPrincipal(undefined);
          setUser(undefined);
        }
        return;
      }

      try {
        const identity = await authClient.getIdentity();
        setBackendIdentity(identity);
        if (!disposed) {
          const callerPrincipal = identity.getPrincipal().toText();
          setPrincipal(callerPrincipal);
          void loadMyUser(callerPrincipal);
        }
      }
      catch (error) {
        setBackendIdentity();
        if (!disposed) {
          setPrincipal(undefined);
          setUser(undefined);
          setAuthError(error instanceof Error
            ? error.message
            : String(error));
        }
      }
    }

    void syncAuthentication();
    const unsubscribe = authClient.subscribe(() => void syncAuthentication());
    return () => {
      disposed = true;
      unsubscribe();
    };
  }, [authClient, loadMyUser]);

  async function logIn() {
    setAuthError(undefined);
    setAuthPending(true);
    try {
      const identity = await authClient.signIn();
      setBackendIdentity(identity);
      const callerPrincipal = identity.getPrincipal().toText();
      setPrincipal(callerPrincipal);
      await loadMyUser(callerPrincipal);
    }
    catch (error) {
      setAuthError(error instanceof Error
        ? error.message
        : String(error));
    }
    finally {
      setAuthPending(false);
    }
  }

  async function logOut() {
    setAuthError(undefined);
    setAuthPending(true);
    try {
      await authClient.signOut();
      setBackendIdentity();
      setPrincipal(undefined);
      setUser(undefined);
    }
    catch (error) {
      setAuthError(error instanceof Error
        ? error.message
        : String(error));
    }
    finally {
      setAuthPending(false);
    }
  }

  async function createUser(username: string): Promise<string | undefined> {
    const signingPrincipal = principal;
    if (!signingPrincipal)
      return 'Your sign-in session has ended. Please log in again.';

    try {
      const result = await getBackend().create_user(username);
      if (result.__kind__ === 'Err')
        return result.Err;

      // Do not restore a profile if the user signed out while this request ran.
      if (authClient.getPrincipal()?.toText() !== signingPrincipal)
        return 'Your sign-in session changed. Please log in again.';

      setUser(result.Ok);
      return undefined;
    }
    catch (error) {
      return error instanceof Error
        ? error.message
        : String(error);
    }
  }

  async function deletePost(id: string): Promise<string | undefined> {
    try {
      const result = await getBackend().delete_post(BigInt(id));
      if (result.__kind__ === 'Err')
        return result.Err;
      setNotice('Post deleted');
      return undefined;
    }
    catch (error) {
      return errorMessage(error);
    }
  }

  const registrationRequired = principal !== undefined && user === null;
  const userLookupPending = principal !== undefined && user === undefined;

  return (
    <NoticeContext value={setNotice}>
      <PostRefreshContext value={() => setPostRefreshKey(current => current + 1)}>
        <Box sx={{ display: 'flex' }}>
          <Sidebar
            authPending={authPending}
            principal={principal}
            registrationRequired={registrationRequired || userLookupPending}
            username={user?.username}
            onLogIn={() => void logIn()}
            onLogOut={() => void logOut()}
            // Logged-out users are asked to log in first.
            onCreate={user
              ? () => setCreatingPost(true)
              : principal
                ? undefined
                : () => void logIn()}
          />
          {user && (
            <CreatePostDialog
              open={creatingPost}
              username={user.username}
              avatarUrl={user.avatar_url}
              onClose={() => setCreatingPost(false)}
              onCreated={(post) => {
                setPostRefreshKey(current => current + 1);
                setCreatedPost(post);
                setNotice('Post shared');
              }}
            />
          )}
          <Snackbar
            open={notice !== undefined}
            autoHideDuration={3000}
            onClose={() => setNotice(undefined)}
            anchorOrigin={{ horizontal: 'center', vertical: 'bottom' }}
            slots={{ transition: SlideUp }}
          >
            <Alert
              severity="success"
              variant="filled"
              onClose={() => setNotice(undefined)}
              sx={{
                '& .MuiAlert-icon': { color: '#8FE0BD' },
                'alignItems': 'center',
                'borderRadius': 999,
                'boxShadow': '0 18px 40px -14px rgba(20, 32, 27, 0.55)',
                'fontWeight': 600,
                'minWidth': 240,
                'px': 2.5,
              }}
            >
              {notice}
            </Alert>
          </Snackbar>
          <Box
            component="main"
            sx={{
              flexGrow: 1,
              minWidth: 0,
              // Room for the phone top bar and tab bar.
              pb: {
                xs: registrationRequired
                  ? 0
                  : `calc(${tokens.tabBarHeight}px + env(safe-area-inset-bottom))`,
                sm: 0,
              },
              pt: { xs: `${tokens.topBarHeight}px`, sm: 0 },
            }}
          >
            {authError && <Alert severity="error" sx={{ m: 2 }}>{authError}</Alert>}
            {registrationRequired
              ? <UsernameRegistrationPage onCreateUser={createUser} />
              : userLookupPending
                ? <Box sx={{ display: 'grid', minHeight: '80dvh', placeItems: 'center' }}><CircularProgress /></Box>
                : (
                    <Routes>
                      <Route
                        path="/"
                        element={(
                          <HomePage
                            currentUsername={user?.username}
                            refreshKey={postRefreshKey}
                            onDeletePost={deletePost}
                            onLogIn={() => void logIn()}
                          />
                        )}
                      />
                      <Route path="/search" element={<SearchPage />} />
                      <Route
                        path="/u/:username"
                        element={(
                          <ProfilePage
                            currentUser={user ?? undefined}
                            createdPost={createdPost}
                            onUserChanged={setUser}
                            onDeletePost={deletePost}
                            onLogIn={() => void logIn()}
                          />
                        )}
                      />
                      <Route path="*" element={<NotFoundPage />} />
                    </Routes>
                  )}
          </Box>
        </Box>
      </PostRefreshContext>
    </NoticeContext>
  );
}
