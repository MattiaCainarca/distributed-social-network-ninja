import type { ReactNode } from 'react';
import AccountCircle from '@mui/icons-material/AccountCircle';
import AccountCircleOutlined from '@mui/icons-material/AccountCircleOutlined';
import AddRounded from '@mui/icons-material/AddRounded';
import Home from '@mui/icons-material/Home';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import Login from '@mui/icons-material/Login';
import Logout from '@mui/icons-material/Logout';
import Search from '@mui/icons-material/Search';
import { alpha, Box, Button, ButtonBase, IconButton, Tooltip, Typography, useMediaQuery, useTheme } from '@mui/material';
import { NavLink, useMatch } from 'react-router';
import { tokens } from '../theme';
import { Brand } from './Brand';
import { UserAvatar } from './UserAvatar';

interface NavItem {
  text: string;
  path: string;
  icon: ReactNode;
  iconFill: ReactNode;
}

const navItems: NavItem[] = [
  {
    text: 'Home',
    path: '/',
    icon: <HomeOutlined />,
    iconFill: <Home />,
  },
  {
    text: 'Search',
    path: '/search',
    icon: <Search />,
    iconFill: <Search />,
  },
];

interface SidebarProps {
  /** The Internet Identity principal shown before the user chooses a username. */
  principal?: string;
  authPending?: boolean;
  registrationRequired?: boolean;
  onLogIn?: () => void;
  onLogOut?: () => void;
  /** Supplied after username sign-up is implemented. */
  username?: string;
  /** Opens the post creation dialog when that feature is available. */
  onCreate?: () => void;
}

/** A row of the rail. Between the tablet and desktop widths only its icon shows. */
function RailLink({ item, compact }: { item: NavItem; compact: boolean }) {
  const isSelected = useMatch({ path: item.path, end: true }) !== null;

  return (
    <Tooltip title={compact ? item.text : ''} placement="right">
      <ButtonBase
        component={NavLink}
        to={item.path}
        aria-label={compact ? item.text : undefined}
        sx={{
          '& svg': { fontSize: 26 },
          'alignItems': 'center',
          'bgcolor': isSelected ? tokens.pineTint : 'transparent',
          'borderRadius': 999,
          'color': isSelected ? tokens.pine : tokens.ink,
          'display': 'flex',
          'gap': 2,
          'height': 50,
          'justifyContent': compact ? 'center' : 'flex-start',
          'px': compact ? 0 : 2,
          'transition': 'background-color 160ms, color 160ms',
          'width': compact ? 50 : '100%',
          '&:hover': {
            bgcolor: isSelected
              ? tokens.pineTint
              : alpha(tokens.ink, 0.05),
          },
          '&.Mui-focusVisible': { boxShadow: `0 0 0 3px ${alpha(tokens.pine, 0.28)}` },
        }}
      >
        {isSelected ? item.iconFill : item.icon}
        {!compact && (
          <Typography
            component="span"
            sx={{
              fontSize: '1rem',
              fontWeight: isSelected ? 700 : 500,
            }}
          >
            {item.text}
          </Typography>
        )}
      </ButtonBase>
    </Tooltip>
  );
}

/** A tab of the phone tab bar. */
function TabLink({ item }: { item: NavItem }) {
  const isSelected = useMatch({ path: item.path, end: true }) !== null;

  return (
    <ButtonBase
      component={NavLink}
      to={item.path}
      aria-label={item.text}
      sx={{
        '& svg': { fontSize: 26 },
        'alignItems': 'center',
        'borderRadius': 999,
        'color': isSelected ? tokens.pine : tokens.inkSoft,
        'display': 'flex',
        'flex': 1,
        'flexDirection': 'column',
        'gap': 0.25,
        'height': 52,
        'position': 'relative',
        '&::after': {
          bgcolor: tokens.pine,
          borderRadius: 999,
          bottom: 2,
          content: '""',
          height: 4,
          opacity: isSelected ? 1 : 0,
          position: 'absolute',
          transform: isSelected ? 'scaleX(1)' : 'scaleX(0.3)',
          transition: `transform 240ms ${tokens.ease}, opacity 200ms`,
          width: 4,
        },
      }}
    >
      {isSelected ? item.iconFill : item.icon}
    </ButtonBase>
  );
}

export function Sidebar({ principal, authPending = false, registrationRequired = false, onLogIn, onLogOut, username, onCreate }: SidebarProps) {
  const theme = useTheme();
  // Icons only between the tablet and the desktop widths.
  const compact = useMediaQuery(theme.breakpoints.between('sm', 'lg'));

  const profileItem = username
    ? {
        text: 'Profile',
        path: `/u/${encodeURIComponent(username)}`,
        icon: <AccountCircleOutlined />,
        iconFill: <AccountCircle />,
      }
    : undefined;
  const items = profileItem
    ? [...navItems, profileItem]
    : navItems;
  const identity = username ?? principal;
  const authLabel = principal ? 'Log out' : 'Log in';
  const authAction = principal ? onLogOut : onLogIn;
  const authIcon = principal
    ? <Logout />
    : <Login />;

  return (
    <>
      {/* Tablet and desktop: a rail on the left */}
      <Box
        component="aside"
        sx={{
          alignItems: compact ? 'center' : 'stretch',
          borderColor: 'divider',
          borderRight: `1px solid ${tokens.line}`,
          display: { xs: 'none', sm: 'flex' },
          flexDirection: 'column',
          flexShrink: 0,
          height: '100dvh',
          position: 'sticky',
          px: compact ? 1 : 2,
          py: 3,
          top: 0,
          width: tokens.railWidth,
        }}
      >
        <Box sx={{
          mb: 4,
          px: compact ? 0 : 1,
        }}
        >
          <Brand compact={compact} size={compact ? 40 : 36} />
        </Box>

        {!registrationRequired && (
          <Box
            component="nav"
            aria-label="Main navigation"
            sx={{
              alignItems: compact ? 'center' : 'stretch',
              display: 'flex',
              flexDirection: 'column',
              gap: 0.75,
            }}
          >
            {navItems.map(item => <RailLink key={item.path} item={item} compact={compact} />)}
            {profileItem && <RailLink item={profileItem} compact={compact} />}
            <Tooltip title={compact ? 'Create' : ''} placement="right">
              {compact
                ? (
                    <IconButton
                      aria-label="Create"
                      onClick={onCreate}
                      sx={{
                        '&:hover': { bgcolor: tokens.pineDeep },
                        'bgcolor': tokens.pine,
                        'color': '#fff',
                        'height': 50,
                        'mt': 2,
                        'width': 50,
                      }}
                    >
                      <AddRounded />
                    </IconButton>
                  )
                : (
                    <Button
                      onClick={onCreate}
                      size="large"
                      startIcon={<AddRounded />}
                      variant="contained"
                      sx={{ fontSize: '1rem', height: 50, mt: 2 }}
                    >
                      Create
                    </Button>
                  )}
            </Tooltip>
          </Box>
        )}

        <Box
          sx={{
            alignItems: 'center',
            bgcolor: compact ? 'transparent' : tokens.surface,
            border: compact ? 0 : 1,
            borderColor: 'divider',
            borderRadius: 999,
            display: 'flex',
            flexDirection: compact ? 'column' : 'row',
            gap: 1,
            mt: 'auto',
            p: compact ? 0 : 0.75,
          }}
        >
          {identity && (
            <Tooltip title={compact ? identity : ''} placement="right">
              <Box sx={{
                alignItems: 'center',
                display: 'flex',
                flex: 1,
                gap: 1.25,
                minWidth: 0,
              }}
              >
                <UserAvatar username={identity} sx={{ fontSize: 15, height: 38, width: 38 }} />
                {!compact && (
                  <Typography
                    title={identity}
                    variant="body2"
                    sx={{
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {identity}
                  </Typography>
                )}
              </Box>
            </Tooltip>
          )}
          {compact || identity
            ? (
                <Tooltip title={authLabel} placement={compact ? 'right' : 'top'}>
                  <span>
                    <IconButton aria-label={authLabel} disabled={authPending} onClick={authAction} sx={{ color: 'text.secondary' }}>
                      {authIcon}
                    </IconButton>
                  </span>
                </Tooltip>
              )
            : (
                <Button
                  disabled={authPending}
                  fullWidth
                  onClick={authAction}
                  startIcon={authIcon}
                  sx={{ color: 'text.primary', justifyContent: 'flex-start', py: 1 }}
                >
                  {authLabel}
                </Button>
              )}
        </Box>
      </Box>

      {/* Phone: a top bar with the brand and the account button */}
      <Box
        component="header"
        sx={{
          alignItems: 'center',
          backdropFilter: 'saturate(1.6) blur(14px)',
          bgcolor: alpha(tokens.canvas, 0.86),
          borderBottom: `1px solid ${tokens.line}`,
          borderColor: 'divider',
          display: { xs: 'flex', sm: 'none' },
          height: tokens.topBarHeight,
          justifyContent: 'space-between',
          left: 0,
          pl: 2,
          pr: 1,
          position: 'fixed',
          right: 0,
          top: 0,
          zIndex: theme.zIndex.appBar,
        }}
      >
        <Brand size={30} />
        {principal
          ? (
              <Box sx={{
                alignItems: 'center',
                display: 'flex',
                gap: 0.5,
                minWidth: 0,
              }}
              >
                {identity && (
                  <Typography
                    title={identity}
                    variant="body2"
                    sx={{
                      color: 'text.secondary',
                      fontWeight: 600,
                      maxWidth: 120,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {identity}
                  </Typography>
                )}
                <IconButton aria-label="Log out" disabled={authPending} onClick={onLogOut}>
                  <Logout />
                </IconButton>
              </Box>
            )
          : (
              <Button disabled={authPending} onClick={onLogIn} size="small" startIcon={<Login />} variant="contained">
                Log in
              </Button>
            )}
      </Box>

      {/* Phone: a tab bar at the bottom */}
      {!registrationRequired && (
        <Box
          component="nav"
          aria-label="Main navigation"
          sx={{
            alignItems: 'center',
            backdropFilter: 'saturate(1.6) blur(14px)',
            bgcolor: alpha(tokens.surface, 0.9),
            borderColor: 'divider',
            borderTop: `1px solid ${tokens.line}`,
            bottom: 0,
            display: { xs: 'flex', sm: 'none' },
            height: `calc(${tokens.tabBarHeight}px + env(safe-area-inset-bottom))`,
            left: 0,
            pb: 'env(safe-area-inset-bottom)',
            position: 'fixed',
            px: 1,
            right: 0,
            zIndex: theme.zIndex.appBar,
          }}
        >
          {navItems.map(item => <TabLink key={item.path} item={item} />)}
          <Box sx={{ display: 'flex', flex: 1, justifyContent: 'center' }}>
            <IconButton
              aria-label="Create"
              onClick={onCreate}
              sx={{
                '&:hover': { bgcolor: tokens.pineDeep },
                'bgcolor': tokens.pine,
                'borderRadius': 4,
                'boxShadow': `0 6px 16px -6px ${alpha(tokens.pine, 0.7)}`,
                'color': '#fff',
                'height': 44,
                'width': 52,
              }}
            >
              <AddRounded />
            </IconButton>
          </Box>
          {items.slice(navItems.length).map(item => <TabLink key={item.path} item={item} />)}
        </Box>
      )}
    </>
  );
}
