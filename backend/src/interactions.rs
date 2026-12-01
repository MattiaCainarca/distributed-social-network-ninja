//! Likes and comments on posts, and likes on comments.
//!
//! They live in their own maps, not inside the posts: a popular post would
//! otherwise grow without limit. Posts and comments keep only counters, updated
//! in the same call, so reading a feed never has to count.

use std::borrow::Cow;
use std::cell::RefCell;

use candid::{CandidType, Principal};
use ic_cdk::api::{msg_caller, time};
use ic_stable_structures::storable::Bound;
use ic_stable_structures::{StableBTreeMap, StableCell, Storable};
use serde::{Deserialize, Serialize};

use crate::memory::{
    self, Memory, COMMENTS_MEMORY_ID, COMMENT_LIKES_MEMORY_ID, LIKES_MEMORY_ID, NEXT_COMMENT_ID_MEMORY_ID,
};
use crate::posts;
use crate::users::{self, require_authenticated, User};

const MAX_COMMENT_CHARS: usize = 500;
/// How many comments `get_posts` returns with each post.
const LATEST_COMMENTS: usize = 3;
/// The most likers a call returns: responses are limited to 2 MB.
const MAX_LIKERS: usize = 500;

#[derive(CandidType, Deserialize, Clone)]
pub struct Comment {
    id: u64,
    author: User,
    text: String,
    likes: u64,
    /// Whether the caller likes this comment.
    liked_by_me: bool,
    /// Nanoseconds since the Unix epoch.
    created_at: u64,
}

#[derive(Serialize, Deserialize, Clone)]
struct StoredComment {
    id: u64,
    author: Principal,
    text: String,
    likes: u64,
    created_at: u64,
}

impl Storable for StoredComment {
    const BOUND: Bound = Bound::Unbounded;

    fn to_bytes(&self) -> Cow<'_, [u8]> {
        Cow::Owned(encode(self))
    }

    fn into_bytes(self) -> Vec<u8> {
        encode(&self)
    }

    fn from_bytes(bytes: Cow<'_, [u8]>) -> Self {
        ciborium::from_reader(bytes.as_ref()).expect("failed to decode a Comment")
    }
}

fn encode(comment: &StoredComment) -> Vec<u8> {
    let mut bytes = Vec::new();
    ciborium::into_writer(comment, &mut bytes).expect("failed to encode a Comment");
    bytes
}

thread_local! {
    // Who liked which post: (post id, principal). Sorted by post, so the
    // likes of a post are next to each other.
    static LIKES: RefCell<StableBTreeMap<(u64, Principal), (), Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(LIKES_MEMORY_ID)));

    // Comments by (post id, comment id). Comment ids only grow, so the
    // comments of a post are ordered from oldest to newest.
    static COMMENTS: RefCell<StableBTreeMap<(u64, u64), StoredComment, Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(COMMENTS_MEMORY_ID)));

    // Who liked which comment: (post id, comment id, principal).
    static COMMENT_LIKES: RefCell<StableBTreeMap<(u64, u64, Principal), (), Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(COMMENT_LIKES_MEMORY_ID)));

    static NEXT_COMMENT_ID: RefCell<StableCell<u64, Memory>> =
        RefCell::new(StableCell::init(memory::get(NEXT_COMMENT_ID_MEMORY_ID), 1));
}

/// The smallest principal: where a range over all the principals starts.
fn first_principal() -> Principal {
    Principal::from_slice(&[])
}

fn allocate_comment_id() -> u64 {
    NEXT_COMMENT_ID.with(|cell| {
        let mut cell = cell.borrow_mut();
        let id = *cell.get();
        cell.set(id + 1);
        id
    })
}

fn user(principal: &Principal) -> User {
    users::get_user(principal).unwrap_or_else(|| User {
        username: "unknown".to_string(),
        avatar_url: None,
    })
}

fn comment_liked(post_id: u64, comment_id: u64, viewer: Principal) -> bool {
    COMMENT_LIKES.with(|likes| likes.borrow().contains_key(&(post_id, comment_id, viewer)))
}

fn to_api(post_id: u64, comment: StoredComment, viewer: Principal) -> Comment {
    Comment {
        id: comment.id,
        author: user(&comment.author),
        liked_by_me: comment_liked(post_id, comment.id, viewer),
        likes: comment.likes,
        text: comment.text,
        created_at: comment.created_at,
    }
}

fn require_signed_up(caller: Principal) -> Result<(), String> {
    if users::get_user(&caller).is_none() {
        return Err("sign up to like and comment".to_string());
    }
    Ok(())
}

fn require_post(post_id: u64) -> Result<(), String> {
    if !posts::exists(post_id) {
        return Err("post not found".to_string());
    }
    Ok(())
}

fn update_comment(post_id: u64, comment_id: u64, change: impl FnOnce(&mut StoredComment)) -> Result<(), String> {
    COMMENTS.with(|comments| {
        let mut comments = comments.borrow_mut();
        let mut comment = comments.get(&(post_id, comment_id)).ok_or("comment not found")?;
        change(&mut comment);
        comments.insert((post_id, comment_id), comment);
        Ok(())
    })
}

/// Removes the likes of a comment, or of all the comments of a post.
fn remove_comment_likes(post_id: u64, comment_id: Option<u64>) {
    COMMENT_LIKES.with(|likes| {
        let mut likes = likes.borrow_mut();
        let (first, last) = comment_id.map_or((0, u64::MAX), |id| (id, id));
        let keys: Vec<_> = likes
            .range((post_id, first, first_principal())..)
            .take_while(|entry| {
                let (post, comment, _) = *entry.key();
                post == post_id && comment <= last
            })
            .map(|entry| *entry.key())
            .collect();
        for key in keys {
            likes.remove(&key);
        }
    });
}

// --- Used by posts.rs ---

pub(crate) fn is_liked(post_id: u64, user: Principal) -> bool {
    LIKES.with(|likes| likes.borrow().contains_key(&(post_id, user)))
}

/// The latest comments of a post, oldest first.
pub(crate) fn latest_comments(post_id: u64, viewer: Principal) -> Vec<Comment> {
    let mut latest: Vec<Comment> = COMMENTS.with(|comments| {
        comments
            .borrow()
            .range((post_id, 0)..=(post_id, u64::MAX))
            .rev()
            .take(LATEST_COMMENTS)
            .map(|entry| to_api(post_id, entry.value(), viewer))
            .collect()
    });
    latest.reverse();
    latest
}

/// Removes the likes and comments of a deleted post.
pub(crate) fn remove_post_data(post_id: u64) {
    LIKES.with(|likes| {
        let mut likes = likes.borrow_mut();
        let keys: Vec<_> = likes
            .range((post_id, first_principal())..)
            .take_while(|entry| entry.key().0 == post_id)
            .map(|entry| *entry.key())
            .collect();
        for key in keys {
            likes.remove(&key);
        }
    });
    COMMENTS.with(|comments| {
        let mut comments = comments.borrow_mut();
        let keys: Vec<_> = comments
            .range((post_id, 0)..=(post_id, u64::MAX))
            .map(|entry| *entry.key())
            .collect();
        for key in keys {
            comments.remove(&key);
        }
    });
    remove_comment_likes(post_id, None);
}

/// Adds an example like. Only for the seed data.
pub(crate) fn insert_seed_like(post_id: u64, liker: Principal) {
    LIKES.with(|likes| likes.borrow_mut().insert((post_id, liker), ()));
    posts::adjust_likes(post_id, 1);
}

/// Adds example likes to a post, updating its counter once. Only for the seed data.
pub(crate) fn insert_seed_likes(post_id: u64, likers: &[Principal]) {
    let added = LIKES.with(|likes| {
        let mut likes = likes.borrow_mut();
        likers.iter().filter(|liker| likes.insert((post_id, **liker), ()).is_none()).count()
    });
    posts::adjust_likes(post_id, added as i64);
}

/// Adds an example comment and returns its id. Only for the seed data.
pub(crate) fn insert_seed_comment(post_id: u64, author: Principal, text: &str, now: u64) -> u64 {
    let id = allocate_comment_id();
    let comment = StoredComment { id, author, text: text.to_string(), likes: 0, created_at: now };
    COMMENTS.with(|comments| comments.borrow_mut().insert((post_id, id), comment));
    posts::adjust_comment_count(post_id, 1);
    id
}

/// Adds example likes to a comment, updating its counter once. Only for the seed data.
pub(crate) fn insert_seed_comment_likes(post_id: u64, comment_id: u64, likers: &[Principal]) {
    let added = COMMENT_LIKES.with(|likes| {
        let mut likes = likes.borrow_mut();
        likers.iter().filter(|liker| likes.insert((post_id, comment_id, **liker), ()).is_none()).count()
    });
    let _ = update_comment(post_id, comment_id, |comment| comment.likes += added as u64);
}

// --- Logic, with the caller and the time as arguments so tests can run it ---

fn like_as(caller: Principal, post_id: u64) -> Result<(), String> {
    require_signed_up(caller)?;
    require_post(post_id)?;
    let new = LIKES.with(|likes| likes.borrow_mut().insert((post_id, caller), ()).is_none());
    if new {
        posts::adjust_likes(post_id, 1);
    }
    Ok(())
}

fn unlike_as(caller: Principal, post_id: u64) -> Result<(), String> {
    require_signed_up(caller)?;
    require_post(post_id)?;
    let removed = LIKES.with(|likes| likes.borrow_mut().remove(&(post_id, caller)).is_some());
    if removed {
        posts::adjust_likes(post_id, -1);
    }
    Ok(())
}

fn like_comment_as(caller: Principal, post_id: u64, comment_id: u64) -> Result<(), String> {
    require_signed_up(caller)?;
    // Checked first, so a missing comment never gets a like.
    update_comment(post_id, comment_id, |_| {})?;
    let new = COMMENT_LIKES.with(|likes| likes.borrow_mut().insert((post_id, comment_id, caller), ()).is_none());
    if new {
        update_comment(post_id, comment_id, |comment| comment.likes += 1)?;
    }
    Ok(())
}

fn unlike_comment_as(caller: Principal, post_id: u64, comment_id: u64) -> Result<(), String> {
    require_signed_up(caller)?;
    update_comment(post_id, comment_id, |_| {})?;
    let removed = COMMENT_LIKES.with(|likes| likes.borrow_mut().remove(&(post_id, comment_id, caller)).is_some());
    if removed {
        update_comment(post_id, comment_id, |comment| comment.likes = comment.likes.saturating_sub(1))?;
    }
    Ok(())
}

fn add_comment_as(caller: Principal, post_id: u64, text: String, now: u64) -> Result<Comment, String> {
    require_signed_up(caller)?;
    require_post(post_id)?;
    let text = text.trim().to_string();
    if text.is_empty() {
        return Err("write something first".to_string());
    }
    if text.chars().count() > MAX_COMMENT_CHARS {
        return Err(format!("comments must be at most {MAX_COMMENT_CHARS} characters"));
    }

    let comment = StoredComment { id: allocate_comment_id(), author: caller, text, likes: 0, created_at: now };
    COMMENTS.with(|comments| comments.borrow_mut().insert((post_id, comment.id), comment.clone()));
    posts::adjust_comment_count(post_id, 1);
    Ok(to_api(post_id, comment, caller))
}

fn delete_comment_as(caller: Principal, post_id: u64, comment_id: u64) -> Result<(), String> {
    COMMENTS.with(|comments| {
        let mut comments = comments.borrow_mut();
        let comment = comments.get(&(post_id, comment_id)).ok_or("comment not found")?;
        if comment.author != caller {
            return Err("only the author can delete this comment".to_string());
        }
        comments.remove(&(post_id, comment_id));
        Ok::<(), String>(())
    })?;
    remove_comment_likes(post_id, Some(comment_id));
    posts::adjust_comment_count(post_id, -1);
    Ok(())
}

fn comments_of(post_id: u64, viewer: Principal) -> Vec<Comment> {
    COMMENTS.with(|comments| {
        comments
            .borrow()
            .range((post_id, 0)..=(post_id, u64::MAX))
            .map(|entry| to_api(post_id, entry.value(), viewer))
            .collect()
    })
}

fn post_likers(post_id: u64) -> Vec<User> {
    LIKES.with(|likes| {
        likes
            .borrow()
            .range((post_id, first_principal())..)
            .take_while(|entry| entry.key().0 == post_id)
            .take(MAX_LIKERS)
            .map(|entry| user(&entry.key().1))
            .collect()
    })
}

fn comment_likers(post_id: u64, comment_id: u64) -> Vec<User> {
    COMMENT_LIKES.with(|likes| {
        likes
            .borrow()
            .range((post_id, comment_id, first_principal())..)
            .take_while(|entry| entry.key().0 == post_id && entry.key().1 == comment_id)
            .take(MAX_LIKERS)
            .map(|entry| user(&entry.key().2))
            .collect()
    })
}

// --- Endpoints ---

/// Likes a post. Liking it again changes nothing, so a retry is safe.
#[ic_cdk::update(guard = "require_authenticated")]
fn like_post(post_id: u64) -> Result<(), String> {
    like_as(msg_caller(), post_id)
}

/// Removes the caller's like. Safe to retry, like `like_post`.
#[ic_cdk::update(guard = "require_authenticated")]
fn unlike_post(post_id: u64) -> Result<(), String> {
    unlike_as(msg_caller(), post_id)
}

/// Likes a comment. Safe to retry.
#[ic_cdk::update(guard = "require_authenticated")]
fn like_comment(post_id: u64, comment_id: u64) -> Result<(), String> {
    like_comment_as(msg_caller(), post_id, comment_id)
}

/// Removes the caller's like from a comment. Safe to retry.
#[ic_cdk::update(guard = "require_authenticated")]
fn unlike_comment(post_id: u64, comment_id: u64) -> Result<(), String> {
    unlike_comment_as(msg_caller(), post_id, comment_id)
}

/// Adds a comment written by the caller: 1 to 500 characters.
#[ic_cdk::update(guard = "require_authenticated")]
fn add_comment(post_id: u64, text: String) -> Result<Comment, String> {
    add_comment_as(msg_caller(), post_id, text, time())
}

/// Deletes one of the caller's comments, and its likes.
#[ic_cdk::update(guard = "require_authenticated")]
fn delete_comment(post_id: u64, comment_id: u64) -> Result<(), String> {
    delete_comment_as(msg_caller(), post_id, comment_id)
}

/// Returns all the comments of a post, oldest first.
#[ic_cdk::query]
fn get_comments(post_id: u64) -> Vec<Comment> {
    comments_of(post_id, msg_caller())
}

/// Returns who liked a post (at most 500 users).
#[ic_cdk::query]
fn get_post_likers(post_id: u64) -> Vec<User> {
    post_likers(post_id)
}

/// Returns who liked a comment (at most 500 users).
#[ic_cdk::query]
fn get_comment_likers(post_id: u64, comment_id: u64) -> Vec<User> {
    comment_likers(post_id, comment_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn signed_up(name: &str) -> Principal {
        let principal = Principal::from_slice(name.as_bytes());
        users::insert_seed_user(principal, User { username: name.to_string(), avatar_url: None });
        principal
    }

    fn names(users: Vec<User>) -> Vec<String> {
        let mut names: Vec<String> = users.into_iter().map(|user| user.username).collect();
        names.sort();
        names
    }

    #[test]
    fn likes_are_idempotent_and_counted_once() {
        let ada = signed_up("ada");
        let alan = signed_up("alan");
        let post = posts::insert_test_post(ada);

        assert!(like_as(ada, post).is_ok());
        assert!(like_as(ada, post).is_ok());
        assert!(like_as(alan, post).is_ok());
        assert_eq!(posts::likes_of(post), 2);
        assert!(is_liked(post, ada));
        assert_eq!(names(post_likers(post)), ["ada", "alan"]);

        assert!(unlike_as(ada, post).is_ok());
        assert!(unlike_as(ada, post).is_ok());
        assert_eq!(posts::likes_of(post), 1);
        assert!(!is_liked(post, ada));
        assert_eq!(names(post_likers(post)), ["alan"]);
    }

    #[test]
    fn only_signed_up_users_can_like_or_comment_existing_posts() {
        let ada = signed_up("ada");
        let post = posts::insert_test_post(ada);
        let stranger = Principal::from_slice(b"stranger");

        assert!(like_as(stranger, post).is_err());
        assert!(add_comment_as(stranger, post, "hi".to_string(), 0).is_err());
        assert!(like_as(ada, post + 1).is_err());
        assert!(add_comment_as(ada, post + 1, "hi".to_string(), 0).is_err());
    }

    #[test]
    fn validates_comment_text() {
        let ada = signed_up("ada");
        let post = posts::insert_test_post(ada);

        assert!(add_comment_as(ada, post, "   ".to_string(), 0).is_err());
        assert!(add_comment_as(ada, post, "a".repeat(501), 0).is_err());
        let comment = add_comment_as(ada, post, format!("  {}  ", "é".repeat(500)), 7).unwrap();
        assert_eq!(comment.text, "é".repeat(500));
        assert_eq!(comment.created_at, 7);
    }

    #[test]
    fn keeps_the_latest_comments_and_the_count() {
        let ada = signed_up("ada");
        let alan = signed_up("alan");
        let post = posts::insert_test_post(ada);
        let ids: Vec<u64> = (1..=5)
            .map(|n| add_comment_as(ada, post, format!("c{n}"), n).unwrap().id)
            .collect();

        let latest: Vec<String> = latest_comments(post, ada).into_iter().map(|c| c.text).collect();
        assert_eq!(latest, ["c3", "c4", "c5"]);
        assert_eq!(comments_of(post, ada).len(), 5);
        assert_eq!(posts::comment_count_of(post), 5);

        assert!(delete_comment_as(alan, post, ids[0]).is_err());
        assert!(delete_comment_as(ada, post, ids[0]).is_ok());
        assert!(delete_comment_as(ada, post, ids[0]).is_err());
        assert_eq!(posts::comment_count_of(post), 4);
    }

    #[test]
    fn comment_likes_are_idempotent_and_per_comment() {
        let ada = signed_up("ada");
        let alan = signed_up("alan");
        let post = posts::insert_test_post(ada);
        let first = add_comment_as(ada, post, "one".to_string(), 0).unwrap().id;
        let second = add_comment_as(ada, post, "two".to_string(), 0).unwrap().id;

        assert!(like_comment_as(alan, post, first).is_ok());
        assert!(like_comment_as(alan, post, first).is_ok());
        assert!(like_comment_as(ada, post, first).is_ok());
        assert!(like_comment_as(alan, post, second + 1).is_err());
        assert!(like_comment_as(Principal::from_slice(b"stranger"), post, first).is_err());

        let comments = comments_of(post, alan);
        assert_eq!((comments[0].likes, comments[0].liked_by_me), (2, true));
        assert_eq!((comments[1].likes, comments[1].liked_by_me), (0, false));
        assert_eq!(names(comment_likers(post, first)), ["ada", "alan"]);
        assert!(comment_likers(post, second).is_empty());

        assert!(unlike_comment_as(alan, post, first).is_ok());
        assert!(unlike_comment_as(alan, post, first).is_ok());
        assert_eq!(comments_of(post, alan)[0].likes, 1);

        // Deleting the comment removes its likes, not those of the others.
        like_comment_as(alan, post, second).unwrap();
        delete_comment_as(ada, post, first).unwrap();
        assert!(comment_likers(post, first).is_empty());
        assert_eq!(names(comment_likers(post, second)), ["alan"]);
    }

    #[test]
    fn deleting_a_post_removes_its_likes_and_comments() {
        let ada = signed_up("ada");
        let first = posts::insert_test_post(ada);
        let second = posts::insert_test_post(ada);
        for post in [first, second] {
            like_as(ada, post).unwrap();
            let comment = add_comment_as(ada, post, "hi".to_string(), 0).unwrap();
            like_comment_as(ada, post, comment.id).unwrap();
        }

        remove_post_data(first);
        assert!(!is_liked(first, ada) && comments_of(first, ada).is_empty());
        assert!(COMMENT_LIKES.with(|likes| likes.borrow().iter().all(|entry| entry.key().0 == second)));
        assert!(is_liked(second, ada) && comments_of(second, ada).len() == 1);
        assert_eq!(comments_of(second, ada)[0].likes, 1);
    }
}
