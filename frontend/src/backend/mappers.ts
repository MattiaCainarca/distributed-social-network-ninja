import type { Comment, Post, PostImage, User } from '../types/post';
import type { Comment as ApiComment, Post as ApiPost, PostImage as ApiPostImage, Profile as ApiProfile, User as ApiUser } from './api/backend';

export function toUser(user: ApiUser): User {
  return { username: user.username, avatarUrl: user.avatar_url };
}

export interface Profile {
  username: string;
  avatarUrl?: string;
  postCount: number;
  followers: number;
  following: number;
  followedByMe: boolean;
}

export function toProfile(profile: ApiProfile): Profile {
  return {
    username: profile.username,
    avatarUrl: profile.avatar_url,
    postCount: Number(profile.post_count),
    followers: Number(profile.followers),
    following: Number(profile.following),
    followedByMe: profile.followed_by_me,
  };
}

export function toComment(comment: ApiComment): Comment {
  return {
    id: comment.id.toString(),
    author: toUser(comment.author),
    text: comment.text,
    likes: Number(comment.likes),
    likedByMe: comment.liked_by_me,
  };
}

function toPostImage(image: ApiPostImage, position: number): PostImage {
  return image.__kind__ === 'Url'
    ? { kind: 'url', url: image.Url }
    : { kind: 'stored', position };
}

export function toPost(post: ApiPost): Post {
  return {
    id: post.id.toString(),
    author: toUser(post.author),
    images: post.images.map(toPostImage),
    caption: post.caption,
    likes: Number(post.likes),
    likedByMe: post.liked_by_me,
    commentCount: Number(post.comment_count),
    comments: post.comments.map(toComment),
  };
}
