import type { ReactNode } from 'react';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import { alpha, Box, IconButton, Stack } from '@mui/material';
import { useRef, useState } from 'react';

interface ImageCarouselProps {
  count: number;
  index: number;
  onIndexChange: (_index: number) => void;
  renderSlide: (_index: number) => ReactNode;
  /** Drawn over the slides, e.g. a remove button. */
  overlay?: ReactNode;
}

// How far (as a share of the width) a drag must go to change slide.
const swipeThreshold = 0.18;

/**
 * Square slides that change with the arrows, by dragging with the mouse or
 * by swiping on a touch screen.
 */
export function ImageCarousel({ count, index, onIndexChange, renderSlide, overlay }: ImageCarouselProps) {
  const dragStartRef = useRef<number | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const several = count > 1;

  function endDrag(width: number) {
    if (dragStartRef.current === null)
      return;
    if (offset < -width * swipeThreshold && index < count - 1)
      onIndexChange(index + 1);
    else if (offset > width * swipeThreshold && index > 0)
      onIndexChange(index - 1);
    dragStartRef.current = null;
    setDragging(false);
    setOffset(0);
  }

  const arrowSx = {
    'backdropFilter': 'blur(8px)',
    'bgcolor': alpha('#fff', 0.82),
    'boxShadow': `0 4px 14px -4px ${alpha('#000', 0.35)}`,
    'color': 'text.primary',
    'position': 'absolute',
    'top': '50%',
    'transform': 'translateY(-50%)',
    '&:hover': { bgcolor: '#fff' },
    '&:active': { transform: 'translateY(-50%) scale(0.92)' },
  } as const;

  return (
    <Box
      sx={{
        aspectRatio: '1 / 1',
        bgcolor: 'grey.100',
        cursor: several
          ? (dragging ? 'grabbing' : 'grab')
          : 'default',
        overflow: 'hidden',
        position: 'relative',
        // Vertical swipes still scroll the page.
        touchAction: 'pan-y',
        userSelect: 'none',
        width: '100%',
      }}
      onPointerDown={(event) => {
        // Drags that start on a button are clicks on that button.
        if (!several || (event.target as HTMLElement).closest('button'))
          return;
        dragStartRef.current = event.clientX;
        setDragging(true);
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (dragStartRef.current === null)
          return;
        let distance = event.clientX - dragStartRef.current;
        // Resists past the first and the last slide.
        if ((index === 0 && distance > 0) || (index === count - 1 && distance < 0))
          distance /= 3;
        setOffset(distance);
      }}
      onPointerUp={event => endDrag(event.currentTarget.clientWidth)}
      onPointerCancel={event => endDrag(event.currentTarget.clientWidth)}
    >
      <Box
        sx={{
          display: 'flex',
          height: '100%',
          transform: `translateX(calc(${-index * 100}% + ${offset}px))`,
          transition: dragging ? 'none' : 'transform 300ms cubic-bezier(0.2, 0, 0, 1)',
        }}
      >
        {Array.from({ length: count }, (_, slide) => (
          <Box key={slide} sx={{ flex: '0 0 100%', height: '100%' }}>
            {renderSlide(slide)}
          </Box>
        ))}
      </Box>

      {several && (
        <>
          <Box
            sx={{
              backdropFilter: 'blur(8px)',
              bgcolor: alpha('#000', 0.5),
              borderRadius: 999,
              color: '#fff',
              fontSize: 12,
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 600,
              position: 'absolute',
              px: 1.25,
              py: 0.5,
              right: 12,
              top: 12,
            }}
          >
            {index + 1}
            /
            {count}
          </Box>
          {index > 0 && (
            <IconButton aria-label="Previous image" size="small" onClick={() => onIndexChange(index - 1)} sx={{ ...arrowSx, left: 12 }}>
              <ChevronLeft fontSize="small" />
            </IconButton>
          )}
          {index < count - 1 && (
            <IconButton aria-label="Next image" size="small" onClick={() => onIndexChange(index + 1)} sx={{ ...arrowSx, right: 12 }}>
              <ChevronRight fontSize="small" />
            </IconButton>
          )}
          <Stack
            direction="row"
            spacing={0.625}
            sx={{
              alignItems: 'center',
              backdropFilter: 'blur(8px)',
              bgcolor: alpha('#000', 0.28),
              borderRadius: 999,
              bottom: 12,
              px: 0.875,
              py: 0.625,
              left: '50%',
              position: 'absolute',
              transform: 'translateX(-50%)',
            }}
          >
            {Array.from({ length: count }, (_, dot) => (
              <Box
                key={dot}
                sx={{
                  bgcolor: dot === index
                    ? '#fff'
                    : alpha('#fff', 0.5),
                  borderRadius: 999,
                  height: 6,
                  transition: 'background-color 200ms, width 240ms cubic-bezier(0.2, 0, 0, 1)',
                  width: dot === index
                    ? 16
                    : 6,
                }}
              />
            ))}
          </Stack>
        </>
      )}
      {overlay}
    </Box>
  );
}
