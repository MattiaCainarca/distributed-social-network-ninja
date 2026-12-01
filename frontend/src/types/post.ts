export interface User {
  username: string;
  avatarUrl?: string;
}

export interface Comment {
  id: string;
  author: User;
  text: string;
  likes: number;
  /** Whether the logged-in user likes this comment. */
  likedByMe: boolean;
}

/** An external image, or one uploaded with the post (fetched by its position). */
export type PostImage
  = | { kind: 'url'; url: string }
    | { kind: 'stored'; position: number };

export interface Post {
  id: string;
  author: User;
  /** Zero to 5 images, in the order they are shown. */
  images: PostImage[];
  caption: string;
  likes: number;
  /** Whether the logged-in user likes this post. */
  likedByMe: boolean;
  commentCount: number;
  /** The latest comments (up to 3), oldest first. */
  comments: Comment[];
}
