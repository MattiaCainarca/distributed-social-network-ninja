import type { Crop } from '../images/crop';
import CropOutlined from '@mui/icons-material/CropOutlined';
import FitScreenOutlined from '@mui/icons-material/FitScreenOutlined';
import ZoomInOutlined from '@mui/icons-material/ZoomInOutlined';
import ZoomOutOutlined from '@mui/icons-material/ZoomOutOutlined';
import { alpha, Box, Button, IconButton, Slider, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { clampCrop, defaultCrop, maxZoom, placement } from '../images/crop';

interface ImageCropperProps {
  src: string;
  crop: Crop;
  onChange: (_crop: Crop) => void;
}

const zoomStep = 0.25;

/**
 * A square frame where the image is zoomed and moved by dragging ("fill"),
 * or shown whole ("fit"). What the frame shows is what the post will show.
 */
export function ImageCropper({ src, crop, onChange }: ImageCropperProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const [frame, setFrame] = useState(0);
  const [natural, setNatural] = useState<{ width: number; height: number }>();
  const [dragging, setDragging] = useState(false);

  // The frame's size in pixels, kept up to date when the dialog resizes.
  useEffect(() => {
    const element = frameRef.current;
    if (!element)
      return;
    const observer = new ResizeObserver(([entry]) => setFrame(entry!.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function update(next: Crop) {
    if (natural)
      onChange(clampCrop(natural.width, natural.height, next));
  }

  const area = natural && frame > 0
    ? placement(natural.width, natural.height, frame, crop)
    : undefined;
  const fill = crop.mode === 'fill';

  return (
    <Stack spacing={2}>
      <Box
        ref={frameRef}
        onPointerDown={(event) => {
          if (!fill)
            return;
          dragRef.current = { x: event.clientX, y: event.clientY, crop };
          setDragging(true);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const start = dragRef.current;
          if (!start || !area)
            return;
          update({
            ...start.crop,
            x: start.crop.x + (event.clientX - start.x) / area.width,
            y: start.crop.y + (event.clientY - start.y) / area.height,
          });
        }}
        onPointerUp={() => {
          dragRef.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setDragging(false);
        }}
        sx={{
          aspectRatio: '1 / 1',
          bgcolor: '#fff',
          border: 1,
          borderColor: 'divider',
          borderRadius: 5,
          cursor: fill
            ? (dragging ? 'grabbing' : 'grab')
            : 'default',
          overflow: 'hidden',
          position: 'relative',
          touchAction: 'none',
          userSelect: 'none',
          width: '100%',
        }}
      >
        <Box
          component="img"
          src={src}
          alt="Image to adjust"
          draggable={false}
          onLoad={event => setNatural({
            width: event.currentTarget.naturalWidth,
            height: event.currentTarget.naturalHeight,
          })}
          sx={{
            maxWidth: 'none',
            position: 'absolute',
            visibility: area ? 'visible' : 'hidden',
            ...(area && {
              height: area.height,
              left: area.left,
              top: area.top,
              width: area.width,
            }),
          }}
        />
        {/* Rule-of-thirds grid while moving the image */}
        {dragging && (
          <Box
            sx={theme => ({
              backgroundImage: `linear-gradient(to right, ${alpha('#fff', 0.7)} 1px, transparent 1px), linear-gradient(to bottom, ${alpha('#fff', 0.7)} 1px, transparent 1px)`,
              backgroundPosition: '-1px -1px',
              backgroundSize: '33.333% 33.333%',
              boxShadow: `inset 0 0 0 1px ${alpha(theme.palette.common.white, 0.7)}`,
              inset: 0,
              pointerEvents: 'none',
              position: 'absolute',
            })}
          />
        )}
      </Box>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{
          alignItems: { sm: 'center' },
        }}
      >
        <ToggleButtonGroup
          exclusive
          size="small"
          value={crop.mode}
          onChange={(_, mode: Crop['mode'] | null) => mode && update({ ...crop, mode })}
          sx={{
            '& .MuiToggleButton-root': { gap: 0.75, px: 1.5, textTransform: 'none' },
          }}
        >
          <ToggleButton value="fill" aria-label="Fill the square">
            <CropOutlined fontSize="small" />
            Fill
          </ToggleButton>
          <ToggleButton value="fit" aria-label="Show the whole image">
            <FitScreenOutlined fontSize="small" />
            Fit
          </ToggleButton>
        </ToggleButtonGroup>

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexGrow: 1 }}>
          <IconButton aria-label="Zoom out" disabled={!fill || crop.zoom <= 1} onClick={() => update({ ...crop, zoom: crop.zoom - zoomStep })} size="small">
            <ZoomOutOutlined fontSize="small" />
          </IconButton>
          <Slider
            aria-label="Zoom"
            disabled={!fill}
            max={maxZoom}
            min={1}
            onChange={(_, zoom) => update({ ...crop, zoom: zoom as number })}
            step={0.01}
            value={crop.zoom}
            valueLabelDisplay="auto"
            valueLabelFormat={zoom => `${zoom.toFixed(1)}×`}
          />
          <IconButton aria-label="Zoom in" disabled={!fill || crop.zoom >= maxZoom} onClick={() => update({ ...crop, zoom: crop.zoom + zoomStep })} size="small">
            <ZoomInOutlined fontSize="small" />
          </IconButton>
        </Stack>

        <Button
          color="inherit"
          onClick={() => update(defaultCrop)}
          size="small"
          sx={{
            alignSelf: { xs: 'flex-start', sm: 'center' },
          }}
        >
          Reset
        </Button>
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {fill
          ? 'Drag the image to choose what the post shows, and zoom in or out.'
          : 'The whole image is shown, with white margins where it isn\'t square.'}
      </Typography>
    </Stack>
  );
}
