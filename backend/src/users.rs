use std::borrow::Cow;
use std::cell::RefCell;

use candid::{CandidType, Principal};
use ic_cdk::api::msg_caller;
use ic_stable_structures::storable::{Bound, Storable};
use ic_stable_structures::StableBTreeMap;
use serde::{Deserialize, Serialize};
use serde_bytes::ByteBuf;

use crate::memory::{self, AVATARS_MEMORY_ID, Memory, PRINCIPALS_BY_USERNAME_MEMORY_ID, USERS_BY_PRINCIPAL_MEMORY_ID};
use crate::posts::{self, ImageInput};

const STORED_AVATAR_URL_PREFIX: &str = "icp-avatar:stored:";

#[derive(CandidType, Serialize, Deserialize, Clone)]
pub struct User {
    pub username: String,
    pub avatar_url: Option<String>,
}

impl Storable for User {
    const BOUND: Bound = Bound::Unbounded;

    fn to_bytes(&self) -> Cow<'_, [u8]> {
        Cow::Owned(encode(self))
    }

    fn into_bytes(self) -> Vec<u8> {
        encode(&self)
    }

    fn from_bytes(bytes: Cow<'_, [u8]>) -> Self {
        ciborium::from_reader(bytes.as_ref()).expect("failed to decode a User")
    }
}

fn encode(user: &User) -> Vec<u8> {
    let mut bytes = Vec::new();
    ciborium::into_writer(user, &mut bytes).expect("failed to encode a User");
    bytes
}

thread_local! {
    // The application profile belonging to each authenticated principal.
    static USERS_BY_PRINCIPAL: RefCell<StableBTreeMap<Principal, User, Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(USERS_BY_PRINCIPAL_MEMORY_ID)));

    // Reverse index for username uniqueness and future username lookups.
    static PRINCIPALS_BY_USERNAME: RefCell<StableBTreeMap<String, Principal, Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(PRINCIPALS_BY_USERNAME_MEMORY_ID)));

    // Uploaded avatars live apart from user records, so profile lookups stay small.
    static AVATARS: RefCell<StableBTreeMap<Principal, Vec<u8>, Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(AVATARS_MEMORY_ID)));
}

/// Guard for update methods: rejects the anonymous principal, which anyone can use.
pub(crate) fn require_authenticated() -> Result<(), String> {
    if msg_caller() == Principal::anonymous() {
        return Err("anonymous caller not allowed".to_string());
    }
    Ok(())
}

fn validate_username(username: &str) -> Result<(), String> {
    if !(3..=30).contains(&username.len()) {
        return Err("username must be between 3 and 30 characters".to_string());
    }

    if !username.bytes().all(|character| {
        character.is_ascii_lowercase()
            || character.is_ascii_digit()
            || matches!(character, b'.' | b'_' | b'-')
    }) {
        return Err("username may only contain lowercase letters, digits, '.', '_' and '-'".to_string());
    }

    Ok(())
}

/// Creates the caller's application profile. The principal is supplied by the
/// Internet Computer protocol and cannot be chosen by the frontend.
#[ic_cdk::update(guard = "require_authenticated")]
pub fn create_user(username: String) -> Result<User, String> {
    let caller = msg_caller();

    if USERS_BY_PRINCIPAL.with(|users| users.borrow().contains_key(&caller)) {
        return Err("an account already exists for this principal".to_string());
    }

    validate_username(&username)?;

    if PRINCIPALS_BY_USERNAME.with(|usernames| usernames.borrow().contains_key(&username)) {
        return Err("username is already taken".to_string());
    }

    let user = User { username: username.clone(), avatar_url: None };
    USERS_BY_PRINCIPAL.with(|users| users.borrow_mut().insert(caller, user.clone()));
    PRINCIPALS_BY_USERNAME.with(|usernames| usernames.borrow_mut().insert(username, caller));
    crate::demo::welcome_new_user(caller, ic_cdk::api::time());

    Ok(user)
}

/// Returns the profile of the given principal, if it has signed up.
pub(crate) fn get_user(principal: &Principal) -> Option<User> {
    USERS_BY_PRINCIPAL.with(|users| users.borrow().get(principal))
}

/// Resolves a username through the stable reverse index.
pub(crate) fn principal_for_username(username: &str) -> Option<Principal> {
    PRINCIPALS_BY_USERNAME.with(|usernames| usernames.borrow().get(&username.to_string()))
}

fn update_avatar(principal: Principal, avatar_url: Option<String>) -> Result<User, String> {
    USERS_BY_PRINCIPAL.with(|users| {
        let mut users = users.borrow_mut();
        let mut user = users.get(&principal).ok_or("sign up before changing your avatar")?;
        user.avatar_url = avatar_url;
        users.insert(principal, user.clone());
        Ok(user)
    })
}

/// Replaces the caller's avatar. Uploaded bytes are retrieved separately so
/// they are never repeated in profile and post responses.
#[ic_cdk::update(guard = "require_authenticated")]
fn set_avatar(image: ImageInput) -> Result<User, String> {
    let caller = msg_caller();
    if get_user(&caller).is_none() {
        return Err("sign up before changing your avatar".to_string());
    }
    posts::validate_avatar_input(&image)?;
    match image {
        ImageInput::Url(url) => {
            AVATARS.with(|avatars| avatars.borrow_mut().remove(&caller));
            update_avatar(caller, Some(url))
        }
        ImageInput::Upload(bytes) => {
            AVATARS.with(|avatars| avatars.borrow_mut().insert(caller, bytes.into_vec()));
            update_avatar(caller, Some(format!("{STORED_AVATAR_URL_PREFIX}{}", ic_cdk::api::time())))
        }
    }
}

/// Returns an uploaded avatar. External avatar URLs are already in the user record.
#[ic_cdk::query]
fn get_avatar(username: String) -> Option<ByteBuf> {
    let principal = principal_for_username(&username)?;
    AVATARS.with(|avatars| avatars.borrow().get(&principal)).map(ByteBuf::from)
}

/// Registers an example user. Only for the seed data created on the first install.
pub(crate) fn insert_seed_user(principal: Principal, user: User) {
    PRINCIPALS_BY_USERNAME.with(|usernames| usernames.borrow_mut().insert(user.username.clone(), principal));
    USERS_BY_PRINCIPAL.with(|users| users.borrow_mut().insert(principal, user));
}

/// Returns the profile associated with the caller, if it has completed signup.
#[ic_cdk::query]
pub fn get_my_user() -> Option<User> {
    get_user(&msg_caller())
}

const MAX_SEARCH_LIMIT: usize = 20;

/// Returns users whose username starts with `query` (lowercased), up to `limit` (max 20).
/// Uses a range scan starting at the prefix over `PRINCIPALS_BY_USERNAME`.
/// An empty query returns an empty list.
#[ic_cdk::query]
pub fn search_users(query: String, limit: u32) -> Vec<User> {
    let prefix = query.trim().to_lowercase();
    if prefix.is_empty() {
        return Vec::new();
    }
    let limit = (limit as usize).min(MAX_SEARCH_LIMIT);
    if limit == 0 {
        return Vec::new();
    }

    PRINCIPALS_BY_USERNAME.with(|usernames| {
        usernames
            .borrow()
            .range(prefix.clone()..)
            .take_while(|entry| entry.key().starts_with(&prefix))
            .take(limit)
            .filter_map(|entry| get_user(&entry.value()))
            .collect()
    })
}

#[cfg(test)]
mod tests {
    use candid::Principal;
    use super::{validate_username, User};

    #[test]
    fn accepts_valid_usernames() {
        for username in ["abc", "ada.lovelace", "user_42", "a-b"] {
            assert!(validate_username(username).is_ok());
        }
    }

    #[test]
    fn rejects_invalid_usernames() {
        for username in ["ab", "Alicia", "hello world", "user!", &"a".repeat(31)] {
            assert!(validate_username(username).is_err());
        }
    }

    #[test]
    fn search_users_returns_matches_by_prefix() {
        let p1 = Principal::from_slice(b"p1");
        let p2 = Principal::from_slice(b"p2");
        let p3 = Principal::from_slice(b"p3");

        super::insert_seed_user(p1, User { username: "alice".to_string(), avatar_url: None });
        super::insert_seed_user(p2, User { username: "alicia".to_string(), avatar_url: Some("https://example.com/alicia.png".to_string()) });
        super::insert_seed_user(p3, User { username: "bob".to_string(), avatar_url: None });

        // Empty query returns empty list
        assert!(super::search_users("".to_string(), 10).is_empty());
        assert!(super::search_users("   ".to_string(), 10).is_empty());

        // Zero limit returns empty list
        assert!(super::search_users("al".to_string(), 0).is_empty());

        // Prefix match
        let results = super::search_users("al".to_string(), 10);
        let usernames: Vec<String> = results.iter().map(|u| u.username.clone()).collect();
        assert_eq!(usernames, vec!["alice", "alicia"]);
        assert_eq!(results[1].avatar_url, Some("https://example.com/alicia.png".to_string()));

        // Case-insensitive (lowercased)
        let results = super::search_users("AL".to_string(), 10);
        let usernames: Vec<String> = results.iter().map(|u| u.username.clone()).collect();
        assert_eq!(usernames, vec!["alice", "alicia"]);

        // Limit works
        let results = super::search_users("al".to_string(), 1);
        assert_eq!(results.len(), 1);
        assert_eq!(results[0].username, "alice");

        // Non-prefix substring does not match
        let results = super::search_users("lic".to_string(), 10);
        assert!(results.is_empty());

        // No matches
        let results = super::search_users("xyz".to_string(), 10);
        assert!(results.is_empty());
    }
}
