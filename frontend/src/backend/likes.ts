import type { User } from '../types/post';
import { getBackend } from './actor';
import { toUser } from './mappers';

type Result = { __kind__: 'Ok' } | { __kind__: 'Err'; Err: string };

function check(result: Result) {
  if (result.__kind__ === 'Err')
    throw new Error(result.Err);
}

export async function setPostLike(postId: string, like: boolean) {
  const id = BigInt(postId);
  check(like
    ? await getBackend().like_post(id)
    : await getBackend().unlike_post(id));
}

export async function setCommentLike(postId: string, commentId: string, like: boolean) {
  const [post, comment] = [
    BigInt(postId),
    BigInt(commentId),
  ];
  check(like
    ? await getBackend().like_comment(post, comment)
    : await getBackend().unlike_comment(post, comment));
}

export async function getPostLikers(postId: string): Promise<User[]> {
  return (await getBackend().get_post_likers(BigInt(postId))).map(toUser);
}

export async function getCommentLikers(postId: string, commentId: string): Promise<User[]> {
  return (await getBackend().get_comment_likers(BigInt(postId), BigInt(commentId))).map(toUser);
}
