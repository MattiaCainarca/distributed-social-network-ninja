import { Alert, Box, Button, CircularProgress, Dialog, Stack, Typography } from '@mui/material';
import { useState } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  /** The label of the red button, e.g. "Delete". */
  confirmLabel: string;
  onClose: () => void;
  /** Runs the action. Resolves to an error message on failure, shown in the dialog. */
  onConfirm: () => Promise<string | undefined>;
}

/** Asks before an action that can't be undone, such as deleting something. */
export function ConfirmDialog({ open, title, message, confirmLabel, onClose, onConfirm }: ConfirmDialogProps) {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string>();

  function close() {
    if (running)
      return;
    setError(undefined);
    onClose();
  }

  async function confirm() {
    setError(undefined);
    setRunning(true);
    const failure = await onConfirm();
    setRunning(false);
    if (failure)
      setError(failure);
    else
      onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      fullWidth
      maxWidth="xs"
      slotProps={{
        paper: {
          sx: { maxWidth: 380, textAlign: 'center' },
        },
      }}
    >
      <Box sx={{ pb: 2.5, pt: 3.5, px: 3.5 }}>
        <Typography component="h2" variant="h6" sx={{ fontSize: '1.3rem' }}>{title}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>{message}</Typography>
        {error && <Alert severity="error" sx={{ mt: 2, textAlign: 'left' }}>{error}</Alert>}
      </Box>
      <Stack spacing={1} sx={{ pb: 2.5, px: 2.5 }}>
        <Button
          color="error"
          disabled={running}
          disableElevation
          onClick={() => void confirm()}
          size="large"
          variant="contained"
          sx={{ fontWeight: 700 }}
        >
          {running
            ? <CircularProgress color="inherit" size={22} />
            : confirmLabel}
        </Button>
        <Button
          color="inherit"
          disabled={running}
          onClick={close}
          size="large"
          sx={{ color: 'text.secondary', fontWeight: 600 }}
        >
          Cancel
        </Button>
      </Stack>
    </Dialog>
  );
}
