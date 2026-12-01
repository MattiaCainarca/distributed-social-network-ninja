import type { ImageInput } from '../backend/api/backend';
import type { Crop } from '../images/crop';
import type { Post } from '../types/post';
import AddOutlined from '@mui/icons-material/AddOutlined';
import ArrowBackOutlined from '@mui/icons-material/ArrowBackOutlined';
import BrokenImageOutlined from '@mui/icons-material/BrokenImageOutlined';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import FileUploadOutlined from '@mui/icons-material/FileUploadOutlined';
import ImageOutlined from '@mui/icons-material/ImageOutlined';
import LinkOutlined from '@mui/icons-material/LinkOutlined';
import TuneOutlined from '@mui/icons-material/TuneOutlined';
import {
  Alert,
  alpha,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Dialog,
  Divider,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { getBackend } from '../backend/actor';
import { toPost } from '../backend/mappers';
import { errorMessage } from '../errorMessage';
import { defaultCrop } from '../images/crop';
import { prepareImage } from '../images/prepareImage';
import { tokens } from '../theme';
import { ImageCropper } from './ImageCropper';
import { UserAvatar } from './UserAvatar';

// Same limits as the backend, which counts characters, not UTF-16 units.
const maxCaptionChars = 1000;
const maxImages = 5;
const acceptedTypes = 'image/jpeg,image/png,image/webp';

interface CreatePostDialogProps {
  open: boolean;
  username: string;
  avatarUrl?: string;
  onClose: () => void;
  onCreated: (_post: Post) => void;
}

/** An image of the post being written: a file from the device, or a link. */
type DraftImage
  = | {
    id: number;
    kind: 'upload';
    /** The file as chosen: edits are always drawn from it, at full quality. */
    file: File;
    /** The image before any edit, shown in the editor. */
    originalUrl: string;
    /** What will be uploaded, and its preview. */
    blob: Blob;
    previewUrl: string;
    crop?: Crop;
  }
  | { id: number; kind: 'url'; url: string; broken: boolean };

type Source = 'upload' | 'link';

function isHttpsUrl(url: string) {
  return url.startsWith('https://') && url.length > 'https://'.length;
}

function previewOf(image: DraftImage) {
  return image.kind === 'upload'
    ? image.previewUrl
    : image.url;
}

function revoke(image: DraftImage) {
  if (image.kind === 'upload') {
    URL.revokeObjectURL(image.previewUrl);
    URL.revokeObjectURL(image.originalUrl);
  }
}

async function toImageInput(image: DraftImage): Promise<ImageInput> {
  return image.kind === 'upload'
    ? {
        __kind__: 'Upload',
        Upload: new Uint8Array(await image.blob.arrayBuffer()),
      }
    : { __kind__: 'Url', Url: image.url };
}

interface ThumbnailProps {
  image: DraftImage;
  index: number;
  disabled: boolean;
  onRemove: () => void;
  onBroken: () => void;
  /** Opens the editor: only uploaded images can be zoomed and framed. */
  onEdit?: () => void;
}

function Thumbnail({ image, index, disabled, onRemove, onBroken, onEdit }: ThumbnailProps) {
  const broken = image.kind === 'url' && image.broken;
  return (
    <Box
      sx={{
        aspectRatio: '1 / 1',
        bgcolor: 'grey.100',
        border: broken ? 2 : 0,
        borderColor: 'error.main',
        borderRadius: 2,
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {broken
        ? (
            <Stack sx={{
              alignItems: 'center',
              color: 'error.main',
              height: '100%',
              justifyContent: 'center',
            }}
            >
              <BrokenImageOutlined />
            </Stack>
          )
        : (
            <ButtonBase
              aria-label={`Adjust image ${index + 1}`}
              disabled={disabled || !onEdit}
              onClick={onEdit}
              sx={{ display: 'block', height: '100%', width: '100%' }}
            >
              <Box
                component="img"
                src={previewOf(image)}
                alt={`Image ${index + 1}`}
                onError={onBroken}
                sx={{
                  display: 'block',
                  height: '100%',
                  objectFit: 'cover',
                  width: '100%',
                }}
              />
              {onEdit && (
                <Box
                  sx={{
                    alignItems: 'center',
                    bgcolor: alpha('#000', 0.65),
                    borderRadius: '50%',
                    bottom: 4,
                    color: '#fff',
                    display: 'flex',
                    height: 22,
                    justifyContent: 'center',
                    left: 4,
                    position: 'absolute',
                    width: 22,
                  }}
                >
                  <TuneOutlined sx={{ fontSize: 14 }} />
                </Box>
              )}
            </ButtonBase>
          )}
      <IconButton
        aria-label={`Remove image ${index + 1}`}
        disabled={disabled}
        onClick={onRemove}
        size="small"
        sx={{
          'bgcolor': alpha('#000', 0.65),
          'color': '#fff',
          'height': 22,
          'p': 0,
          'position': 'absolute',
          'right': 4,
          'top': 4,
          'width': 22,
          '&:hover': {
            bgcolor: alpha('#000', 0.85),
          },
        }}
      >
        <CloseOutlined sx={{ fontSize: 14 }} />
      </IconButton>
    </Box>
  );
}

export function CreatePostDialog({ open, username, avatarUrl, onClose, onCreated }: CreatePostDialogProps) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nextIdRef = useRef(0);

  const [images, setImages] = useState<DraftImage[]>([]);
  const [source, setSource] = useState<Source>('upload');
  const [link, setLink] = useState('');
  const [caption, setCaption] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  // The uploaded image being zoomed and framed, with the crop not applied yet.
  const [editing, setEditing] = useState<{ id: number; crop: Crop }>();

  const captionChars = [...caption].length;
  const captionTooLong = captionChars > maxCaptionChars;
  const hasCaption = caption.trim().length > 0;
  const full = images.length >= maxImages;
  const busy = submitting || preparing;
  const trimmedLink = link.trim();
  const linkInvalid = trimmedLink !== '' && !isHttpsUrl(trimmedLink);
  const hasBrokenLink = images.some(image => image.kind === 'url' && image.broken);
  const canPublish = !busy && (images.length > 0 || hasCaption) && !hasBrokenLink && !captionTooLong;

  // Frees the previews' memory when the dialog unmounts.
  const imagesRef = useRef(images);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);
  useEffect(() => () => imagesRef.current.forEach(revoke), []);

  async function addFiles(files: File[]) {
    setError(undefined);
    const room = maxImages - images.length;
    if (files.length > room)
      setError(`A post can have up to ${maxImages} images: only the first ${room} were added.`);

    setPreparing(true);
    try {
      for (const file of files.slice(0, room)) {
        try {
          const blob = await prepareImage(file);
          const image: DraftImage = {
            id: nextIdRef.current++,
            kind: 'upload',
            file,
            originalUrl: URL.createObjectURL(blob),
            blob,
            previewUrl: URL.createObjectURL(blob),
          };
          setImages(current => [...current, image]);
        }
        catch (err) {
          setError(errorMessage(err));
        }
      }
    }
    finally {
      setPreparing(false);
    }
  }

  function addLink() {
    if (!isHttpsUrl(trimmedLink) || full)
      return;
    setError(undefined);
    const image: DraftImage = {
      id: nextIdRef.current++,
      kind: 'url',
      url: trimmedLink,
      broken: false,
    };
    setImages(current => [...current, image]);
    setLink('');
  }

  function remove(id: number) {
    const image = images.find(candidate => candidate.id === id);
    if (image)
      revoke(image);
    setImages(images.filter(candidate => candidate.id !== id));
  }

  const editingImage = editing && images.find(image => image.id === editing.id);

  // Draws the image again from the original file, framed as chosen.
  async function applyEdit() {
    if (!editing || editingImage?.kind !== 'upload')
      return;
    setError(undefined);
    setPreparing(true);
    try {
      const blob = await prepareImage(editingImage.file, editing.crop);
      const previewUrl = URL.createObjectURL(blob);
      URL.revokeObjectURL(editingImage.previewUrl);
      setImages(current => current.map(image =>
        image.id === editing.id && image.kind === 'upload'
          ? {
              ...image,
              blob,
              previewUrl,
              crop: editing.crop,
            }
          : image,
      ));
      setEditing(undefined);
    }
    catch (err) {
      setError(errorMessage(err));
    }
    finally {
      setPreparing(false);
    }
  }

  function markBroken(id: number) {
    setImages(current => current.map(image =>
      image.id === id && image.kind === 'url'
        ? { ...image, broken: true }
        : image,
    ));
  }

  function reset() {
    images.forEach(revoke);
    setImages([]);
    setEditing(undefined);
    setSource('upload');
    setLink('');
    setCaption('');
    setError(undefined);
  }

  function close() {
    if (submitting)
      return;
    reset();
    onClose();
  }

  function pickFiles() {
    fileInputRef.current?.click();
  }

  async function publish() {
    if (!canPublish)
      return;
    setError(undefined);
    setSubmitting(true);
    try {
      const inputs = await Promise.all(images.map(toImageInput));
      const result = await getBackend().create_post({ images: inputs, caption });
      if (result.__kind__ === 'Err') {
        setError(result.Err);
        return;
      }
      onCreated(toPost(result.Ok));
      reset();
      onClose();
    }
    catch (err) {
      setError(errorMessage(err));
    }
    finally {
      setSubmitting(false);
    }
  }

  const emptySlots = Math.max(0, maxImages - images.length);

  return (
    <Dialog
      open={open}
      onClose={close}
      fullScreen={fullScreen}
      fullWidth
      maxWidth="sm"
      slotProps={{
        paper: {
          sx: {
            borderRadius: fullScreen ? 0 : 4,
          },
        },
      }}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept={acceptedTypes}
        multiple
        hidden
        onChange={(event) => {
          const files = [
            ...(event.target.files ?? []),
          ];
          // Cleared so that choosing the same file again still fires onChange.
          event.target.value = '';
          if (files.length > 0)
            void addFiles(files);
        }}
      />

      {editingImage?.kind === 'upload' && editing
        ? (
            <>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 1.5, py: 1.5 }}>
                <IconButton aria-label="Back without applying" disabled={preparing} onClick={() => setEditing(undefined)}>
                  <ArrowBackOutlined />
                </IconButton>
                <Typography component="h2" variant="h6" sx={{ fontSize: '1.3rem' }}>Adjust image</Typography>
              </Stack>
              <Divider />
              <Box sx={{ overflowY: 'auto', px: 3, py: 2.5 }}>
                <Box sx={{ maxWidth: 440, mx: 'auto' }}>
                  <ImageCropper
                    src={editingImage.originalUrl}
                    crop={editing.crop}
                    onChange={crop => setEditing({ id: editing.id, crop })}
                  />
                  {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
                </Box>
              </Box>
              <Divider />
              <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', px: 3, py: 1.5 }}>
                <Button color="inherit" disabled={preparing} onClick={() => setEditing(undefined)} size="large">
                  Cancel
                </Button>
                <Button
                  disabled={preparing}
                  onClick={() => void applyEdit()}
                  size="large"
                  variant="contained"
                  sx={{ minWidth: 128 }}
                >
                  {preparing
                    ? <CircularProgress color="inherit" size={22} />
                    : 'Apply'}
                </Button>
              </Stack>
            </>
          )
        : (
            <>
              {/* Header */}
              <Stack
                direction="row"
                sx={{
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  pl: 3,
                  pr: 1.5,
                  py: 1.5,
                }}
              >
                <Typography component="h2" variant="h6" sx={{ fontSize: '1.3rem' }}>Create a new post</Typography>
                <IconButton aria-label="Close" disabled={submitting} onClick={close}>
                  <CloseOutlined />
                </IconButton>
              </Stack>
              <Divider />

              <Stack spacing={2.5} sx={{ overflowY: 'auto', px: 3, py: 2.5 }}>
                {/* Author */}
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <UserAvatar username={username} avatarUrl={avatarUrl} sx={{ height: 48, width: 48 }} />
                  <Box>
                    <Typography sx={{ fontWeight: 700, lineHeight: 1.3 }}>{username}</Typography>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>{`@${username}`}</Typography>
                  </Box>
                </Stack>

                {/* Caption, with the counter inside the field */}
                <Box sx={{ position: 'relative' }}>
                  <TextField
                    disabled={submitting}
                    error={captionTooLong}
                    fullWidth
                    minRows={4}
                    multiline
                    onChange={event => setCaption(event.target.value)}
                    placeholder="Write a description for your post…"
                    value={caption}
                    slotProps={{
                      htmlInput: { 'aria-label': 'Description' },
                      input: {
                        sx: { borderRadius: 4, pb: 4 },
                      },
                    }}
                  />
                  <Typography
                    variant="caption"
                    sx={{
                      bottom: 10,
                      color: captionTooLong ? 'error.main' : 'text.secondary',
                      position: 'absolute',
                      right: 14,
                    }}
                  >
                    {`${captionChars.toLocaleString()} / ${maxCaptionChars.toLocaleString()}`}
                  </Typography>
                </Box>

                {/* Images */}
                <Stack spacing={1.5}>
                  <Typography sx={{ fontWeight: 700 }}>{`Add images (optional, max ${maxImages})`}</Typography>

                  <ToggleButtonGroup
                    exclusive
                    fullWidth
                    value={source}
                    onChange={(_, value: Source | null) => value && setSource(value)}
                    sx={{
                      '& .MuiToggleButton-root': {
                        gap: 1,
                        py: 1,
                      },
                    }}
                  >
                    <ToggleButton value="upload">
                      <FileUploadOutlined fontSize="small" />
                      Upload images
                    </ToggleButton>
                    <ToggleButton value="link">
                      <LinkOutlined fontSize="small" />
                      Insert link
                    </ToggleButton>
                  </ToggleButtonGroup>

                  {/* The zone: drop files, or paste a link */}
                  <Box
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (!full && !busy)
                        setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(event) => {
                      event.preventDefault();
                      setDragging(false);
                      if (!full && !busy)
                        void addFiles([...event.dataTransfer.files]);
                    }}
                    sx={{
                      bgcolor: dragging
                        ? alpha(theme.palette.primary.main, 0.06)
                        : tokens.sunk,
                      border: '1.5px dashed',
                      borderColor: dragging ? 'primary.main' : 'divider',
                      borderRadius: 3,
                      px: 2.5,
                      py: 2.5,
                      transition: 'background-color 150ms, border-color 150ms',
                    }}
                  >
                    {source === 'upload'
                      ? (
                          <Stack spacing={1.25} sx={{ alignItems: 'center', textAlign: 'center' }}>
                            {preparing
                              ? (
                                  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minHeight: 72 }}>
                                    <CircularProgress size={22} />
                                    <Typography variant="body2">Preparing your images…</Typography>
                                  </Stack>
                                )
                              : (
                                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: 'center' }}>
                                    <ImageOutlined sx={{ color: 'text.secondary', fontSize: 36 }} />
                                    <Stack spacing={1} sx={{ alignItems: 'center' }}>
                                      <Typography variant="body2">
                                        {dragging ? 'Drop to add them' : 'Drag your images here, or'}
                                      </Typography>
                                      <Button
                                        disabled={busy || full}
                                        onClick={pickFiles}
                                        size="small"
                                        variant="outlined"
                                        sx={{ px: 2.5 }}
                                      >
                                        Browse files
                                      </Button>
                                    </Stack>
                                  </Stack>
                                )}
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                              {`Supported formats: JPG, PNG, WebP • Up to ${maxImages} images`}
                            </Typography>
                          </Stack>
                        )
                      : (
                          <TextField
                            autoFocus
                            disabled={busy || full}
                            error={linkInvalid}
                            fullWidth
                            helperText={full
                              ? `You've reached ${maxImages} images.`
                              : linkInvalid
                                ? 'The link must start with https://'
                                : 'Paste the link of an image, then press Add.'}
                            onChange={event => setLink(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                addLink();
                              }
                            }}
                            placeholder="https://…"
                            size="small"
                            type="url"
                            value={link}
                            slotProps={{
                              input: {
                                sx: { borderRadius: 999, pr: 0.5 },
                                startAdornment: (
                                  <InputAdornment position="start">
                                    <LinkOutlined fontSize="small" />
                                  </InputAdornment>
                                ),
                                endAdornment: (
                                  <InputAdornment position="end">
                                    <Button disabled={!isHttpsUrl(trimmedLink) || full} onClick={addLink} size="small">
                                      Add
                                    </Button>
                                  </InputAdornment>
                                ),
                              },
                            }}
                          />
                        )}
                  </Box>

                  {/* Five slots: the images, then empty ones that open the file picker */}
                  <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: `repeat(${maxImages}, 1fr)` }}>
                    {images.map((image, index) => (
                      <Thumbnail
                        key={image.id}
                        image={image}
                        index={index}
                        disabled={submitting}
                        onRemove={() => remove(image.id)}
                        onBroken={() => markBroken(image.id)}
                        onEdit={image.kind === 'upload'
                          ? () => setEditing({ id: image.id, crop: image.crop ?? defaultCrop })
                          : undefined}
                      />
                    ))}
                    {Array.from({ length: emptySlots }, (_, slot) => (
                      <ButtonBase
                        key={`empty-${slot}`}
                        aria-label="Add images from your device"
                        disabled={busy}
                        onClick={pickFiles}
                        sx={{
                          'aspectRatio': '1 / 1',
                          'border': '1.5px dashed',
                          'borderColor': 'divider',
                          'borderRadius': 2,
                          'color': 'text.secondary',
                          'transition': 'border-color 150ms, color 150ms',
                          '&:hover': { borderColor: 'primary.main', color: 'primary.main' },
                        }}
                      >
                        <AddOutlined />
                      </ButtonBase>
                    ))}
                  </Box>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {`${images.length} / ${maxImages} images`}
                  </Typography>

                  {hasBrokenLink && <Alert severity="warning">A link doesn't load an image: remove it to publish.</Alert>}
                  {error && <Alert severity="error">{error}</Alert>}
                </Stack>
              </Stack>

              <Divider />
              <Stack direction="row" sx={{ justifyContent: 'flex-end', px: 3, py: 1.5 }}>
                <Button
                  disabled={!canPublish}
                  onClick={() => void publish()}
                  size="large"
                  variant="contained"
                  sx={{ minWidth: 128 }}
                >
                  {submitting
                    ? <CircularProgress color="inherit" size={22} />
                    : 'Publish'}
                </Button>
              </Stack>
            </>
          )}
    </Dialog>
  );
}
