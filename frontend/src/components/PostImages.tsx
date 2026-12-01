import type { Post, PostImage } from '../types/post';
import { Box, Skeleton } from '@mui/material';
import { useState } from 'react';
import { useImageSrc } from '../hooks/useImageSrc';
import { ImageCarousel } from './ImageCarousel';

interface SlideProps {
  postId: string;
  image: PostImage;
  alt: string;
}

function Slide({ postId, image, alt }: SlideProps) {
  const src = useImageSrc(postId, image);
  if (!src)
    return <Skeleton variant="rectangular" sx={{ height: '100%', width: '100%' }} />;
  return (
    <Box
      component="img"
      src={src}
      alt={alt}
      draggable={false}
      sx={{
        display: 'block',
        height: '100%',
        objectFit: 'cover',
        width: '100%',
      }}
    />
  );
}

/** The images of a post, in a carousel when there are several. */
export function PostImages({ post }: { post: Post }) {
  const [index, setIndex] = useState(0);
  const count = post.images.length;

  return (
    <ImageCarousel
      count={count}
      index={index}
      onIndexChange={setIndex}
      renderSlide={slide => (
        <Slide
          postId={post.id}
          image={post.images[slide]!}
          alt={count > 1
            ? `Post by ${post.author.username}, image ${slide + 1} of ${count}`
            : `Post by ${post.author.username}`}
        />
      )}
    />
  );
}
