use std::borrow::Cow;
use std::cell::RefCell;

use candid::{CandidType, Principal};
use ic_cdk::api::{msg_caller, time};
use ic_stable_structures::storable::Bound;
use ic_stable_structures::{StableBTreeMap, StableCell, Storable};
use serde::{Deserialize, Serialize};
use serde_bytes::ByteBuf;

use crate::follows;
use crate::interactions::{self, Comment};
use crate::memory::{self, Memory, IMAGES_MEMORY_ID, NEXT_POST_ID_MEMORY_ID, POST_COUNTS_MEMORY_ID, POSTS_BY_AUTHOR_MEMORY_ID, POSTS_MEMORY_ID};
use crate::users::{self, require_authenticated, User};

const MAX_CAPTION_CHARS: usize = 1_000;
const MAX_IMAGES_PER_POST: usize = 5;
const MAX_IMAGE_BYTES: usize = 1024 * 1024;
// A call is limited to 2 MB, and all the uploads of a post travel in one call
// (so a post is never saved with half its images). The frontend compresses
// each image so that five of them fit.
const MAX_UPLOAD_BYTES: usize = 1_800 * 1024;
// URLs this long are not real images: the limit bounds the storage of a post.
const MAX_IMAGE_URL_BYTES: usize = 2_048;
pub(crate) const MAX_AVATAR_BYTES: usize = 256 * 1024;
// A response is limited to 2 MB, so every list of posts is paginated.
const MAX_PAGE_SIZE: u32 = 20;
// The hot feed ranks the posts of the last 7 days (in nanoseconds, like `time()`).
const HOT_WINDOW_NS: u64 = 7 * 24 * 60 * 60 * 1_000_000_000;

// --- Types returned by the API ---

/// Where one of a post's images comes from.
#[derive(CandidType, Serialize, Deserialize, Clone, PartialEq, Debug)]
pub enum PostImage {
    /// An external image, shown from its URL.
    Url(String),
    /// Uploaded with the post: fetch it with `get_image(post id, its position)`.
    Stored,
}

/// One image of a new post: a link to an external image, or the file itself.
#[derive(CandidType, Deserialize)]
pub enum ImageInput {
    Url(String),
    /// JPEG, PNG or WebP, at most 1 MB.
    Upload(ByteBuf),
}

#[derive(CandidType, Deserialize, Clone)]
pub struct Post {
    id: u64,
    author: User,
    /// Zero to 5 images, in the order they are shown.
    images: Vec<PostImage>,
    caption: String,
    likes: u64,
    /// Whether the caller likes this post.
    liked_by_me: bool,
    comment_count: u64,
    /// The latest 3 comments, oldest first: `get_comments` returns all of them.
    comments: Vec<Comment>,
    /// Nanoseconds since the Unix epoch.
    created_at: u64,
}

#[derive(CandidType, Deserialize)]
pub struct CreatePostInput {
    images: Vec<ImageInput>,
    caption: String,
}

// --- Types saved in stable memory ---
// Authors are saved as principals, not usernames: the API looks up the
// current profile when it builds a response.

#[derive(Serialize, Deserialize, Clone)]
struct StoredPost {
    id: u64,
    author: Principal,
    images: Vec<PostImage>,
    caption: String,
    // Kept up to date by interactions.rs, so reading them doesn't require counting.
    likes: u64,
    comment_count: u64,
    created_at: u64,
}

// Stable memory only holds bytes: a post is saved encoded as CBOR.
// Unbounded means no maximum size, so adding a field later stays possible.
impl Storable for StoredPost {
    const BOUND: Bound = Bound::Unbounded;

    fn to_bytes(&self) -> Cow<'_, [u8]> {
        Cow::Owned(encode(self))
    }

    fn into_bytes(self) -> Vec<u8> {
        encode(&self)
    }

    fn from_bytes(bytes: Cow<'_, [u8]>) -> Self {
        ciborium::from_reader(bytes.as_ref()).expect("failed to decode a Post")
    }
}

fn encode(post: &StoredPost) -> Vec<u8> {
    let mut bytes = Vec::new();
    ciborium::into_writer(post, &mut bytes).expect("failed to encode a Post");
    bytes
}

thread_local! {
    // Posts by id. Ids only grow, so the map is ordered from oldest to newest.
    static POSTS: RefCell<StableBTreeMap<u64, StoredPost, Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(POSTS_MEMORY_ID)));

    // (author, post id), ordered by id inside each author's range.
    static POSTS_BY_AUTHOR: RefCell<StableBTreeMap<(Principal, u64), (), Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(POSTS_BY_AUTHOR_MEMORY_ID)));

    // Kept alongside the index so profile headers never need to count posts.
    static POST_COUNTS: RefCell<StableBTreeMap<Principal, u64, Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(POST_COUNTS_MEMORY_ID)));

    // Uploaded images by (post id, position in the post). Kept apart from the
    // posts, so that reading posts never loads image bytes.
    static IMAGES: RefCell<StableBTreeMap<(u64, u8), Vec<u8>, Memory>> =
        RefCell::new(StableBTreeMap::init(memory::get(IMAGES_MEMORY_ID)));

    // The id the next post will get.
    static NEXT_POST_ID: RefCell<StableCell<u64, Memory>> =
        RefCell::new(StableCell::init(memory::get(NEXT_POST_ID_MEMORY_ID), 1));
}

fn allocate_post_id() -> u64 {
    NEXT_POST_ID.with(|cell| {
        let mut cell = cell.borrow_mut();
        let id = *cell.get();
        cell.set(id + 1);
        id
    })
}

fn insert_post(post: StoredPost) {
    let author = post.author.clone();
    let id = post.id;
    POSTS.with(|posts| posts.borrow_mut().insert(id, post));
    POSTS_BY_AUTHOR.with(|index| index.borrow_mut().insert((author, id), ()));
    POST_COUNTS.with(|counts| {
        let mut counts = counts.borrow_mut();
        let count = counts.get(&author).unwrap_or(0);
        counts.insert(author, count + 1);
    });
}

fn remove_from_author_index(author: Principal, id: u64) {
    POSTS_BY_AUTHOR.with(|index| index.borrow_mut().remove(&(author, id)));
    POST_COUNTS.with(|counts| {
        let mut counts = counts.borrow_mut();
        let count = counts.get(&author).unwrap_or(0).saturating_sub(1);
        counts.insert(author, count);
    });
}

/// Builds the author index for posts that were saved before the index existed.
/// Called after an upgrade; normal post creation keeps the index current.
pub fn rebuild_author_index() {
    let index_is_empty = POSTS_BY_AUTHOR.with(|index| index.borrow().is_empty());
    if !index_is_empty {
        return;
    }

    let entries: Vec<(Principal, u64)> = POSTS.with(|posts| {
        posts.borrow().iter().map(|entry| (entry.value().author.clone(), *entry.key())).collect()
    });
    for (author, id) in entries {
        POSTS_BY_AUTHOR.with(|index| index.borrow_mut().insert((author, id), ()));
        POST_COUNTS.with(|counts| {
            let mut counts = counts.borrow_mut();
            let count = counts.get(&author).unwrap_or(0);
            counts.insert(author, count + 1);
        });
    }
}

// Users cannot delete their account yet, so every author should exist.
// The placeholder keeps the feed working if that ever changes.
fn author(principal: &Principal) -> User {
    users::get_user(principal).unwrap_or_else(|| User {
        username: "unknown".to_string(),
        avatar_url: None,
    })
}

fn to_api(post: StoredPost, viewer: Principal) -> Post {
    Post {
        id: post.id,
        author: author(&post.author),
        images: post.images,
        caption: post.caption,
        likes: post.likes,
        liked_by_me: interactions::is_liked(post.id, viewer),
        comment_count: post.comment_count,
        comments: interactions::latest_comments(post.id, viewer),
        created_at: post.created_at,
    }
}

fn update(id: u64, change: impl FnOnce(&mut StoredPost)) {
    POSTS.with(|posts| {
        let mut posts = posts.borrow_mut();
        if let Some(mut post) = posts.get(&id) {
            change(&mut post);
            posts.insert(id, post);
        }
    });
}

// --- Used by interactions.rs ---

pub(crate) fn exists(id: u64) -> bool {
    POSTS.with(|posts| posts.borrow().contains_key(&id))
}

pub(crate) fn adjust_likes(id: u64, delta: i64) {
    update(id, |post| post.likes = post.likes.saturating_add_signed(delta));
}

pub(crate) fn adjust_comment_count(id: u64, delta: i64) {
    update(id, |post| post.comment_count = post.comment_count.saturating_add_signed(delta));
}

#[cfg(test)]
pub(crate) fn insert_test_post(author: Principal) -> u64 {
    let id = allocate_post_id();
    insert_post(StoredPost {
        id,
        author,
        images: vec![PostImage::Url("https://example.com/a.jpg".to_string())],
        caption: String::new(),
        likes: 0,
        comment_count: 0,
        created_at: 0,
    });
    id
}

#[cfg(test)]
pub(crate) fn likes_of(id: u64) -> u64 {
    POSTS.with(|posts| posts.borrow().get(&id).map_or(0, |post| post.likes))
}

#[cfg(test)]
pub(crate) fn comment_count_of(id: u64) -> u64 {
    POSTS.with(|posts| posts.borrow().get(&id).map_or(0, |post| post.comment_count))
}

/// Recognizes the format from the file's first bytes (its "magic number"),
/// never from what the client claims.
pub(crate) fn is_supported_image(bytes: &[u8]) -> bool {
    let jpeg = bytes.starts_with(&[0xFF, 0xD8, 0xFF]);
    let png = bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A]);
    let webp = bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP";
    jpeg || png || webp
}

fn validate_image_url(url: &str) -> Result<(), String> {
    if !url.starts_with("https://") || url.len() == "https://".len() {
        return Err("image links must start with https://".to_string());
    }
    if url.len() > MAX_IMAGE_URL_BYTES {
        return Err(format!("image links must be at most {MAX_IMAGE_URL_BYTES} characters"));
    }
    Ok(())
}

fn validate_upload(bytes: &[u8], max_bytes: usize, label: &str) -> Result<(), String> {
    if bytes.len() > max_bytes {
        return Err(format!("{label} must be at most {} KB", max_bytes / 1024));
    }
    if !is_supported_image(bytes) {
        return Err("images must be JPEG, PNG or WebP files".to_string());
    }
    Ok(())
}

fn validate_image(image: &ImageInput) -> Result<(), String> {
    match image {
        ImageInput::Url(url) => validate_image_url(url),
        ImageInput::Upload(bytes) => validate_upload(bytes, MAX_IMAGE_BYTES, "each image"),
    }
}

/// Avatar inputs use the same accepted formats and URLs as post images, with
/// a smaller upload limit so user records stay inexpensive to serve.
pub(crate) fn validate_avatar_input(image: &ImageInput) -> Result<(), String> {
    match image {
        ImageInput::Url(url) => validate_image_url(url),
        ImageInput::Upload(bytes) => validate_upload(bytes, MAX_AVATAR_BYTES, "avatars"),
    }
}

fn validate_input(input: &CreatePostInput) -> Result<(), String> {
    if input.images.len() > MAX_IMAGES_PER_POST {
        return Err(format!("a post can have at most {MAX_IMAGES_PER_POST} images"));
    }
    if input.images.is_empty() && input.caption.trim().is_empty() {
        return Err("a post needs a caption or an image".to_string());
    }
    for image in &input.images {
        validate_image(image)?;
    }
    let uploaded: usize = input
        .images
        .iter()
        .map(|image| match image {
            ImageInput::Upload(bytes) => bytes.len(),
            ImageInput::Url(_) => 0,
        })
        .sum();
    if uploaded > MAX_UPLOAD_BYTES {
        return Err("the images of a post must be at most 1.8 MB in total".to_string());
    }
    if input.caption.chars().count() > MAX_CAPTION_CHARS {
        return Err(format!("caption must be at most {MAX_CAPTION_CHARS} characters"));
    }
    Ok(())
}

fn create_post_as(caller: Principal, input: CreatePostInput, now: u64) -> Result<Post, String> {
    if users::get_user(&caller).is_none() {
        return Err("sign up before creating a post".to_string());
    }
    validate_input(&input)?;

    // The post and its images are saved in the same call: never one without the other.
    let id = allocate_post_id();
    let mut images = Vec::with_capacity(input.images.len());
    for (position, image) in input.images.into_iter().enumerate() {
        images.push(match image {
            ImageInput::Url(url) => PostImage::Url(url),
            ImageInput::Upload(bytes) => {
                IMAGES.with(|stored| stored.borrow_mut().insert((id, position as u8), bytes.into_vec()));
                PostImage::Stored
            }
        });
    }

    let post = StoredPost {
        id,
        author: caller,
        images,
        caption: input.caption,
        likes: 0,
        comment_count: 0,
        created_at: now,
    };
    insert_post(post.clone());
    Ok(to_api(post, caller))
}

fn delete_post_as(caller: Principal, id: u64) -> Result<(), String> {
    let post = POSTS.with(|posts| {
        let mut posts = posts.borrow_mut();
        let post = posts.get(&id).ok_or("post not found")?;
        if post.author != caller {
            return Err("only the author can delete this post".to_string());
        }
        posts.remove(&id);
        Ok::<StoredPost, String>(post)
    })?;
    remove_from_author_index(post.author.clone(), id);
    IMAGES.with(|images| {
        let mut images = images.borrow_mut();
        for position in 0..post.images.len() {
            images.remove(&(id, position as u8));
        }
    });
    interactions::remove_post_data(id);
    Ok(())
}

/// Publishes a post written by the caller, who must have signed up.
#[ic_cdk::update(guard = "require_authenticated")]
fn create_post(input: CreatePostInput) -> Result<Post, String> {
    create_post_as(msg_caller(), input, time())
}

/// Deletes one of the caller's posts.
#[ic_cdk::update(guard = "require_authenticated")]
fn delete_post(id: u64) -> Result<(), String> {
    delete_post_as(msg_caller(), id)
}

/// Returns an uploaded image: the one at `position` (from 0) in the post's images.
/// Images are fetched one at a time, because a response is limited to 2 MB.
#[ic_cdk::query]
fn get_image(post_id: u64, position: u8) -> Option<ByteBuf> {
    IMAGES.with(|images| images.borrow().get(&(post_id, position))).map(ByteBuf::from)
}

/// Posts older than `cursor` (the id of the last post already loaded), newest first,
/// keeping only those `keep` accepts.
fn newest_posts(cursor: Option<u64>, page_size: u32, viewer: Principal, keep: impl Fn(&StoredPost) -> bool) -> Vec<Post> {
    let limit = page_size.min(MAX_PAGE_SIZE) as usize;
    POSTS.with(|posts| {
        posts
            .borrow()
            .range(..cursor.unwrap_or(u64::MAX))
            .rev()
            .map(|entry| entry.value())
            .filter(|post| keep(post))
            .take(limit)
            .map(|post| to_api(post, viewer))
            .collect()
    })
}

/// Interactions divided by a penalty that grows with age: posts with many recent likes
/// and comments rise, and every post sinks as it gets older. A comment counts as two
/// likes, since it takes more effort.
fn hot_score(post: &StoredPost, now: u64) -> f64 {
    let age_hours = now.saturating_sub(post.created_at) as f64 / 3_600e9;
    (post.likes + 2 * post.comment_count) as f64 / (age_hours + 2.0).powf(1.5)
}

fn hot_posts(offset: u32, page_size: u32, viewer: Principal, now: u64) -> Vec<Post> {
    let since = now.saturating_sub(HOT_WINDOW_NS);
    // Ids grow with time, so walking from the newest id we can stop at the first old post.
    let mut recent: Vec<StoredPost> = POSTS.with(|posts| {
        posts.borrow().iter().rev().map(|entry| entry.value()).take_while(|post| post.created_at >= since).collect()
    });
    // A stable sort: posts with the same score stay newest first.
    recent.sort_by(|a, b| hot_score(b, now).total_cmp(&hot_score(a, now)));
    let limit = page_size.min(MAX_PAGE_SIZE) as usize;
    recent.into_iter().skip(offset as usize).take(limit).map(|post| to_api(post, viewer)).collect()
}

pub(crate) fn post_count_for(author: Principal) -> u64 {
    POST_COUNTS.with(|counts| counts.borrow().get(&author).unwrap_or(0))
}

fn user_posts_for(author: Principal, cursor: Option<u64>, page_size: u32, viewer: Principal) -> Vec<Post> {
    let limit = page_size.min(MAX_PAGE_SIZE) as usize;
    if limit == 0 {
        return Vec::new();
    }
    let ids: Vec<u64> = POSTS_BY_AUTHOR.with(|index| {
        let index = index.borrow();
        match cursor {
            Some(cursor) => index
                .range((author, 0)..(author, cursor))
                .rev()
                .take(limit)
                .map(|entry| entry.key().1)
                .collect(),
            None => index
                .range((author, 0)..=(author, u64::MAX))
                .rev()
                .take(limit)
                .map(|entry| entry.key().1)
                .collect(),
        }
    });
    POSTS.with(|posts| {
        let posts = posts.borrow();
        ids.into_iter().filter_map(|id| posts.get(&id)).map(|post| to_api(post, viewer)).collect()
    })
}

/// Returns one user's posts, newest first, without scanning the global feed.
#[ic_cdk::query]
fn get_user_posts(username: String, cursor: Option<u64>, page_size: u32) -> Vec<Post> {
    let Some(author) = users::principal_for_username(&username) else {
        return Vec::new();
    };
    user_posts_for(author, cursor, page_size, msg_caller())
}

/// All posts, newest first. Pass the id of the last post loaded as `cursor` for the next page.
#[ic_cdk::query]
fn get_new_feed(cursor: Option<u64>, page_size: u32) -> Vec<Post> {
    newest_posts(cursor, page_size, msg_caller(), |_| true)
}

/// Posts of the users the caller follows, newest first, with the same cursor as `get_new_feed`.
/// Scanning all posts is fine at our scale. Anonymous callers follow nobody: they get no posts.
#[ic_cdk::query]
fn get_following_feed(cursor: Option<u64>, page_size: u32) -> Vec<Post> {
    let viewer = msg_caller();
    newest_posts(cursor, page_size, viewer, |post| follows::is_following(viewer, post.author))
}

/// Posts of the last 7 days, highest hot score first. Pages go by position (`offset`), not
/// by id, because the order changes over time.
#[ic_cdk::query]
fn get_hot_feed(offset: u32, page_size: u32) -> Vec<Post> {
    hot_posts(offset, page_size, msg_caller(), time())
}

/// Saves an example post and returns its id. Only for the seed data: the caller
/// must insert posts from oldest to newest, because the feeds expect ids to grow with time.
pub(crate) fn insert_seed_post(author: Principal, images: Vec<PostImage>, caption: String, created_at: u64) -> u64 {
    let id = allocate_post_id();
    insert_post(StoredPost { id, author, images, caption, likes: 0, comment_count: 0, created_at });
    id
}

/// Inserts the example users and posts. Called from `#[init]`, so only on the first install.
pub fn seed() {
    // Made-up principals: no key can sign for them, so nobody can act as these users.
    let seed_user = |name: &str, avatar_url: Option<&str>| {
        let principal = Principal::from_slice(format!("seed:{name}").as_bytes());
        users::insert_seed_user(
            principal,
            User { username: name.to_string(), avatar_url: avatar_url.map(String::from) },
        );
        principal
    };
    let ada = seed_user("ada.lovelace", Some("https://picsum.photos/seed/ada/100/100"));
    let alan = seed_user("alan.turing", Some("https://picsum.photos/seed/alan/100/100"));
    let grace = seed_user("grace.hopper", None);

    let picsum = |name: &str| PostImage::Url(format!("https://picsum.photos/seed/{name}/600/600"));
    let examples = [
        (ada, "My first post!", vec![alan, grace], vec![picsum("post-1")]),
        (
            alan,
            "Weekend in the mountains.",
            vec![ada],
            vec![picsum("mountain-1"), picsum("mountain-2"), picsum("mountain-3")],
        ),
        (grace, "Found a bug. A real one.", vec![ada, alan, grace], vec![picsum("post-3")]),
        (ada, "Coffee and code.", vec![], vec![picsum("post-4")]),
    ];

    let now = time();
    for (author, caption, likers, images) in examples {
        let id = allocate_post_id();
        insert_post(StoredPost {
            id,
            author,
            images,
            caption: caption.to_string(),
            likes: 0,
            comment_count: 0,
            created_at: now,
        });
        for (commenter, text) in [(alan, "Love this!"), (grace, "Great shot."), (ada, "Thanks, both of you!")] {
            interactions::insert_seed_comment(id, commenter, text, now);
        }
        for liker in likers {
            interactions::insert_seed_like(id, liker);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PNG: &[u8] = &[0x89, b'P', b'N', b'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0];

    fn upload(bytes: &[u8]) -> ImageInput {
        ImageInput::Upload(ByteBuf::from(bytes.to_vec()))
    }

    fn url(link: &str) -> ImageInput {
        ImageInput::Url(link.to_string())
    }

    fn input(images: Vec<ImageInput>, caption: &str) -> CreatePostInput {
        CreatePostInput { images, caption: caption.to_string() }
    }

    fn signed_up(name: &str) -> Principal {
        let principal = Principal::from_slice(name.as_bytes());
        users::insert_seed_user(principal, User { username: name.to_string(), avatar_url: None });
        principal
    }

    #[test]
    fn recognizes_images_by_their_first_bytes() {
        assert!(is_supported_image(&[0xFF, 0xD8, 0xFF, 0xE0]));
        assert!(is_supported_image(PNG));
        assert!(is_supported_image(b"RIFF\x10\0\0\0WEBPVP8 "));

        assert!(!is_supported_image(b""));
        assert!(!is_supported_image(b"GIF89a"));
        assert!(!is_supported_image(b"<svg xmlns=..."));
        assert!(!is_supported_image(b"RIFF\x10\0\0\0WAVE"));
    }

    #[test]
    fn validates_images_and_caption() {
        assert!(validate_input(&input(vec![upload(PNG)], "")).is_ok());
        assert!(validate_input(&input(vec![url("https://example.com/a.jpg")], "")).is_ok());
        assert!(validate_input(&input(vec![], "Text-only posts are welcome.")).is_ok());
        assert!(validate_input(&input(vec![upload(PNG), url("https://example.com/a.jpg")], &"é".repeat(1_000))).is_ok());

        assert!(validate_input(&input(vec![], "")).is_err());
        assert!(validate_input(&input(vec![], "  \n\t")).is_err());
        assert!(validate_input(&input((0..6).map(|_| upload(PNG)).collect(), "")).is_err());
        assert!(validate_input(&input(vec![url("http://example.com/a.jpg")], "")).is_err());
        assert!(validate_input(&input(vec![url("https://")], "")).is_err());
        assert!(validate_input(&input(vec![url(&format!("https://{}", "a".repeat(2_048)))], "")).is_err());
        assert!(validate_input(&input(vec![upload(b"GIF89a")], "")).is_err());
        assert!(validate_input(&input(vec![upload(PNG)], &"a".repeat(1_001))).is_err());

        let mut big = PNG.to_vec();
        big.resize(MAX_IMAGE_BYTES + 1, 0);
        assert!(validate_input(&input(vec![upload(&big)], "")).is_err());
        // Two images under the per-image limit, but over the total.
        big.truncate(MAX_IMAGE_BYTES);
        assert!(validate_input(&input(vec![upload(&big), upload(&big)], "")).is_err());
    }

    #[test]
    fn only_signed_up_users_can_create_posts() {
        let stranger = Principal::from_slice(b"stranger");
        assert!(create_post_as(stranger, input(vec![upload(PNG)], "hi"), 0).is_err());

        let ada = signed_up("ada");
        let images = vec![url("https://example.com/a.jpg"), upload(PNG)];
        let post = create_post_as(ada, input(images, "hi"), 42).unwrap();
        assert_eq!(post.author.username, "ada");
        assert_eq!(post.images, vec![PostImage::Url("https://example.com/a.jpg".to_string()), PostImage::Stored]);
        assert_eq!((post.likes, post.comments.len(), post.created_at), (0, 0, 42));
        assert_eq!(newest_posts(None, 20, ada, |_| true).first().map(|p| p.id), Some(post.id));
        assert!(get_image(post.id, 0).is_none());
        assert_eq!(get_image(post.id, 1).map(|bytes| bytes.into_vec()), Some(PNG.to_vec()));

        let text_only = create_post_as(ada, input(vec![], "No image here."), 43).unwrap();
        assert!(text_only.images.is_empty());
        assert_eq!(text_only.caption, "No image here.");
    }

    #[test]
    fn only_the_author_can_delete_a_post_and_its_images() {
        let ada = signed_up("ada");
        let alan = signed_up("alan");
        let post = create_post_as(ada, input(vec![upload(PNG), upload(PNG)], "hi"), 0).unwrap();

        assert!(delete_post_as(alan, post.id).is_err());
        assert!(get_image(post.id, 1).is_some());
        assert!(delete_post_as(ada, post.id).is_ok());
        assert!(newest_posts(None, 20, ada, |_| true).is_empty());
        assert!(get_image(post.id, 0).is_none() && get_image(post.id, 1).is_none());
        assert!(delete_post_as(ada, post.id).is_err());
    }

    #[test]
    fn feeds_page_by_id_and_rank_by_hot_score() {
        const HOUR: u64 = 3_600 * 1_000_000_000;
        let ada = signed_up("ada");
        let post_at = |time| create_post_as(ada, input(vec![upload(PNG)], ""), time).unwrap().id;
        let (old, liked, quiet) = (post_at(0), post_at(10 * HOUR), post_at(10 * HOUR));
        adjust_likes(old, 1);
        adjust_likes(liked, 1);

        let ids = |posts: Vec<Post>| posts.iter().map(|post| post.id).collect::<Vec<_>>();
        assert_eq!(ids(newest_posts(None, 2, ada, |_| true)), vec![quiet, liked]);
        assert_eq!(ids(newest_posts(Some(liked), 2, ada, |_| true)), vec![old]);

        // At 10 h, the old post's like has faded but still beats no likes at all.
        assert_eq!(ids(hot_posts(0, 20, ada, 10 * HOUR)), vec![liked, old, quiet]);
        assert_eq!(ids(hot_posts(1, 1, ada, 10 * HOUR)), vec![old]);
        // Posts older than 7 days leave the hot feed.
        assert_eq!(ids(hot_posts(0, 20, ada, HOT_WINDOW_NS + 5 * HOUR)), vec![liked, quiet]);
    }
}
