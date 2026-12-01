use candid::{CandidType, Principal};
use serde::Deserialize;

use crate::follows;
use crate::posts;
use crate::users;

/// The public data displayed in a user's profile header.
#[derive(CandidType, Deserialize)]
pub struct Profile {
    username: String,
    avatar_url: Option<String>,
    post_count: u64,
    followers: u64,
    following: u64,
    followed_by_me: bool,
}

fn profile_for(username: &str, viewer: Principal) -> Option<Profile> {
    let principal = users::principal_for_username(username)?;
    let user = users::get_user(&principal)?;
    let follow_info = follows::follow_info(username, viewer)?;
    Some(Profile {
        username: user.username,
        avatar_url: user.avatar_url,
        post_count: posts::post_count_for(principal),
        followers: follow_info.followers,
        following: follow_info.following,
        followed_by_me: follow_info.followed_by_me,
    })
}

/// Looks up a public profile by username.
#[ic_cdk::query]
fn get_profile(username: String) -> Option<Profile> {
    profile_for(&username, ic_cdk::api::msg_caller())
}
