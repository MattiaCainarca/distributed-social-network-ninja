import { getBackend } from './actor';

type Result = { __kind__: 'Ok' } | { __kind__: 'Err'; Err: string };

function check(result: Result) {
  if (result.__kind__ === 'Err')
    throw new Error(result.Err);
}

/** Follows or unfollows a user. Throws when the canister rejects the request. */
export async function setFollow(username: string, follow: boolean) {
  check(follow
    ? await getBackend().follow(username)
    : await getBackend().unfollow(username));
}
