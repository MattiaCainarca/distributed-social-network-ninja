use std::borrow::Cow;
use std::cell::RefCell;

use candid::{CandidType, Principal};
use ic_cdk::api::msg_caller;
use ic_stable_structures::storable::{Bound, Storable};
use ic_stable_structures::StableBTreeMap;
use serde::{Deserialize, Serialize};

use crate::memory::{self, FOLLOW_COUNTS_MEMORY_ID, FOLLOWERS_MEMORY_ID, FOLLOWING_MEMORY_ID, Memory};
use crate::users::{self, require_authenticated};

const MAX_FOLLOW_PAGE_SIZE: u32 = 100;

/// Follow data displayed by a user profile.
#[derive(CandidType, Serialize, Deserialize)]
pub struct FollowInfo {
    pub(crate) followers: u64,
    pub(crate) following: u64,
    pub(crate) followed_by_me: bool,
}

#[derive(Serialize, Deserialize, Clone, Default)]
struct FollowCounts {
    followers: u64,
    following: u64,
}

impl Storable for FollowCounts {
    const BOUND: Bound = Bound::Unbounded;

    fn to_bytes(&self) -> Cow<'_, [u8]> {
        Cow::Owned(encode(self))
    }

    fn into_bytes(self) -> Vec<u8> {
        encode(&self)
    }

    fn from_bytes(bytes: Cow<'_, [u8]>) -> Self {
        ciborium::from_reader(bytes.as_ref()).expect("failed to decode follow counts")
    }
}

fn encode(counts: &FollowCounts) -> Vec<u8> {
    let mut bytes = Vec::new();
    ciborium::into_writer(counts, &mut bytes).expect("failed to encode follow counts");
    bytes
}

thread_local! {
    // (follower, followed): used by the home feed.
    static FOLLOWING: RefCell<StableBTreeMap<(Principal, Principal), (), Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(FOLLOWING_MEMORY_ID)));

    // (followed, follower): used by profile followers.
    static FOLLOWERS: RefCell<StableBTreeMap<(Principal, Principal), (), Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(FOLLOWERS_MEMORY_ID)));

    static COUNTS: RefCell<StableBTreeMap<Principal, FollowCounts, Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(FOLLOW_COUNTS_MEMORY_ID)));
}

fn counts_of(user: Principal) -> FollowCounts {
    COUNTS.with(|counts| counts.borrow().get(&user).unwrap_or_default())
}

fn save_counts(user: Principal, counts: FollowCounts) {
    COUNTS.with(|all_counts| all_counts.borrow_mut().insert(user, counts));
}

fn require_signed_up(caller: Principal) -> Result<(), String> {
    if users::get_user(&caller).is_none() {
        return Err("sign up before following users".to_string());
    }
    Ok(())
}

fn target_for(caller: Principal, username: &str) -> Result<Principal, String> {
    let target = users::principal_for_username(username).ok_or("user not found")?;
    if target == caller {
        return Err("you cannot follow yourself".to_string());
    }
    Ok(target)
}

fn follow_as(caller: Principal, username: &str) -> Result<(), String> {
    require_signed_up(caller)?;
    let target = target_for(caller, username)?;
    let inserted = FOLLOWING.with(|following| following.borrow_mut().insert((caller, target), ()).is_none());
    if inserted {
        FOLLOWERS.with(|followers| followers.borrow_mut().insert((target, caller), ()));

        let mut caller_counts = counts_of(caller);
        caller_counts.following += 1;
        save_counts(caller, caller_counts);

        let mut target_counts = counts_of(target);
        target_counts.followers += 1;
        save_counts(target, target_counts);
    }
    Ok(())
}

fn unfollow_as(caller: Principal, username: &str) -> Result<(), String> {
    require_signed_up(caller)?;
    let target = target_for(caller, username)?;
    let removed = FOLLOWING.with(|following| following.borrow_mut().remove(&(caller, target)).is_some());
    if removed {
        FOLLOWERS.with(|followers| followers.borrow_mut().remove(&(target, caller)));

        let mut caller_counts = counts_of(caller);
        caller_counts.following = caller_counts.following.saturating_sub(1);
        save_counts(caller, caller_counts);

        let mut target_counts = counts_of(target);
        target_counts.followers = target_counts.followers.saturating_sub(1);
        save_counts(target, target_counts);
    }
    Ok(())
}

pub(crate) fn is_following(follower: Principal, followed: Principal) -> bool {
    FOLLOWING.with(|following| following.borrow().contains_key(&(follower, followed)))
}

pub(crate) fn follow_info(username: &str, viewer: Principal) -> Option<FollowInfo> {
    let user = users::principal_for_username(username)?;
    let counts = counts_of(user);
    let followed_by_me = is_following(viewer, user);
    Some(FollowInfo { followers: counts.followers, following: counts.following, followed_by_me })
}

fn users_in_relation(username: &str, cursor: Option<String>, page_size: u32, followers: bool) -> Option<Vec<users::User>> {
    let user = users::principal_for_username(username)?;
    let limit = page_size.min(MAX_FOLLOW_PAGE_SIZE) as usize;
    let first = Principal::from_slice(&[]);
    let after = cursor.as_deref().and_then(users::principal_for_username);
    let start = after.clone().unwrap_or(first);
    let principals: Vec<Principal> = if followers {
        FOLLOWERS.with(|relations| relations.borrow()
            .range((user, start.clone())..)
            .filter(|entry| entry.key().0 == user && after.as_ref().map_or(true, |after| entry.key().1 > after.clone()))
            .take(limit)
            .map(|entry| entry.key().1)
            .collect())
    }
    else {
        FOLLOWING.with(|relations| relations.borrow()
            .range((user, start)..)
            .filter(|entry| entry.key().0 == user && after.as_ref().map_or(true, |after| entry.key().1 > after.clone()))
            .take(limit)
            .map(|entry| entry.key().1)
            .collect())
    };
    Some(principals.into_iter().filter_map(|principal| users::get_user(&principal)).collect())
}

/// Adds example follow relations, writing each user's counts once. Only for the seed data.
pub(crate) fn insert_seed_follows(pairs: &[(Principal, Principal)]) {
    let mut deltas: std::collections::BTreeMap<Principal, FollowCounts> = std::collections::BTreeMap::new();
    for &(follower, followed) in pairs {
        if follower == followed {
            continue;
        }
        let inserted = FOLLOWING.with(|following| following.borrow_mut().insert((follower, followed), ()).is_none());
        if inserted {
            FOLLOWERS.with(|followers| followers.borrow_mut().insert((followed, follower), ()));
            deltas.entry(follower).or_default().following += 1;
            deltas.entry(followed).or_default().followers += 1;
        }
    }
    for (user, delta) in deltas {
        let mut counts = counts_of(user);
        counts.followers += delta.followers;
        counts.following += delta.following;
        save_counts(user, counts);
    }
}

/// Follows a user by username. Repeating the call leaves the relation unchanged.
#[ic_cdk::update(guard = "require_authenticated")]
fn follow(username: String) -> Result<(), String> {
    follow_as(msg_caller(), &username)
}

/// Stops following a user by username. Repeating the call leaves the relation unchanged.
#[ic_cdk::update(guard = "require_authenticated")]
fn unfollow(username: String) -> Result<(), String> {
    unfollow_as(msg_caller(), &username)
}

/// Returns profile follow counts and whether the caller follows this user.
#[ic_cdk::query]
fn get_follow_info(username: String) -> Option<FollowInfo> {
    follow_info(&username, msg_caller())
}

/// Followers of a user, ordered by principal and paginated with an exclusive cursor.
#[ic_cdk::query]
fn get_followers(username: String, cursor: Option<String>, page_size: u32) -> Option<Vec<users::User>> {
    users_in_relation(&username, cursor, page_size, true)
}

/// Users followed by a user, ordered by principal and paginated with an exclusive cursor.
#[ic_cdk::query]
fn get_following(username: String, cursor: Option<String>, page_size: u32) -> Option<Vec<users::User>> {
    users_in_relation(&username, cursor, page_size, false)
}

