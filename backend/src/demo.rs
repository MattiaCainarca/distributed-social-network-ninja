//! A made-up community, so the app looks lived-in during development.
//!
//! `seed` runs on the first install (and on `--mode reinstall`): it creates
//! `DEMO_USERS` users with posts, follows, likes and comments spread over the
//! last 30 days. When someone signs up, `welcome_new_user` makes a few demo
//! users follow them.
//!
//! Demo principals are made-up bytes: no key can sign for them, so nobody can
//! act as these users. The data comes from a fixed seed, so every install
//! produces the same community (only the dates move with the install time).

use std::collections::BTreeSet;

use candid::Principal;

use crate::follows;
use crate::interactions;
use crate::posts::{self, PostImage};
use crate::users::{self, User};

pub const DEMO_USERS: usize = 1_000;
const DAY_NS: u64 = 24 * 60 * 60 * 1_000_000_000;
const HISTORY_DAYS: u64 = 30;
/// How many demo users follow someone who has just signed up.
const WELCOME_FOLLOWERS: (usize, usize) = (8, 30);

/// A small, deterministic pseudo-random generator (SplitMix64).
/// Canisters have no synchronous randomness, and the data doesn't need it.
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    /// A number in `0.0..1.0`.
    fn unit(&mut self) -> f64 {
        (self.next() >> 11) as f64 / (1u64 << 53) as f64
    }

    /// A number in `low..=high`.
    fn between(&mut self, low: usize, high: usize) -> usize {
        low + (self.next() % (high - low + 1) as u64) as usize
    }

    fn pick<'a, T>(&mut self, items: &'a [T]) -> &'a T {
        &items[self.next() as usize % items.len()]
    }

    fn chance(&mut self, probability: f64) -> bool {
        self.unit() < probability
    }

    /// A user index skewed towards low indices, so a few users become popular.
    fn popular_user(&mut self) -> usize {
        ((self.unit().powf(2.2)) * DEMO_USERS as f64) as usize
    }

    /// `count` distinct user indices, never `except`.
    fn distinct_users(&mut self, count: usize, except: usize, popular: bool) -> Vec<usize> {
        let count = count.min(DEMO_USERS - 1);
        let mut chosen = BTreeSet::new();
        while chosen.len() < count {
            let user = if popular { self.popular_user() } else { self.between(0, DEMO_USERS - 1) };
            if user != except {
                chosen.insert(user);
            }
        }
        chosen.into_iter().collect()
    }
}

pub fn demo_principal(index: usize) -> Principal {
    Principal::from_slice(format!("demo:{index}").as_bytes())
}

const FIRST_NAMES: &[&str] = &[
    "giulia", "marco", "sofia", "luca", "chiara", "matteo", "elena", "davide", "sara", "andrea",
    "francesca", "alessandro", "martina", "lorenzo", "valentina", "simone", "anna", "federico",
    "giorgia", "riccardo", "alice", "tommaso", "beatrice", "gabriele", "aurora", "emma", "noah",
    "olivia", "liam", "mia", "lucas", "lea", "hugo", "nora", "felix", "ines", "leo", "zoe",
    "mateo", "lucia", "pablo", "clara", "jonas", "hannah", "yuki", "aiko", "omar", "layla",
    "ravi", "priya", "kofi", "amara", "ivan", "nadia",
];

const LAST_NAMES: &[&str] = &[
    "rossi", "russo", "ferrari", "esposito", "bianchi", "romano", "colombo", "ricci", "marino",
    "greco", "bruno", "gallo", "conti", "deluca", "mancini", "costa", "giordano", "rizzo",
    "lombardi", "moretti", "barbieri", "fontana", "santoro", "mariani", "rinaldi", "caruso",
    "ferrara", "galli", "martini", "leone", "smith", "garcia", "muller", "martin", "dubois",
    "silva", "santos", "novak", "kowalski", "jensen", "tanaka", "sato", "kim", "nguyen",
    "patel", "khan", "okafor", "mensah", "petrov", "larsen",
];

const POST_TOPICS: &[(&str, &[&str])] = &[
    ("travel", &[
        "Finally made it here ✈️", "Lost in the streets of this city", "Sunset from the rooftop 🌅",
        "Weekend escape", "Can't believe this view is real", "Another stamp in the passport",
    ]),
    ("food", &[
        "Sunday brunch done right 🥞", "Homemade pasta, nonna would be proud 🍝", "Best pizza in town, no debate",
        "Coffee first ☕", "Tried a new recipe tonight", "Street food tour 🌮",
    ]),
    ("nature", &[
        "Morning hike ⛰️", "Into the woods 🌲", "The sea never gets old 🌊",
        "Fresh air and no signal", "Golden hour at the lake", "Autumn colours 🍂",
    ]),
    ("city", &[
        "City lights 🌃", "Rainy days in the city", "Found this hidden corner",
        "Architecture appreciation post", "Night walk", "Downtown vibes",
    ]),
    ("life", &[
        "Good times with good people", "Throwback to this summer ☀️", "New chapter starts today",
        "Just a normal Tuesday", "Grateful for days like this", "Sunday mood",
    ]),
    ("work", &[
        "Late night coding session 💻", "Desk setup finally finished", "Shipped it 🚀",
        "Hackathon weekend", "Learning something new every day", "Coffee + code = ❤️",
    ]),
];

const HASHTAGS: &[&str] = &[
    "#photography", "#instagood", "#travel", "#foodie", "#nature", "#weekend", "#tbt",
    "#citylife", "#sunset", "#friends", "#coding", "#italy", "#vibes", "#explore", "#mood",
];

const COMMENTS: &[&str] = &[
    "Wow 😍", "Amazing shot!", "Love this!", "So beautiful 🔥", "Where is this?", "Take me with you next time!",
    "This is incredible", "Goals 🙌", "Stunning!", "Miss you!", "Need to go there asap", "Looks delicious 🤤",
    "Bellissimo!", "Che meraviglia 😍", "Great vibes", "Wish I was there", "Nice colours!", "👏👏👏",
    "So jealous right now", "This made my day", "Wait, when was this?", "Perfection", "🔥🔥",
    "Love the composition", "Okay this is art", "Classic you 😂", "Sending this to my mom", "Dream place",
];

fn username_for(rng: &mut Rng, taken: &mut BTreeSet<String>) -> String {
    loop {
        let first = rng.pick(FIRST_NAMES);
        let last = rng.pick(LAST_NAMES);
        let base = match rng.between(0, 4) {
            0 => format!("{first}.{last}"),
            1 => format!("{first}_{last}"),
            2 => format!("{first}{last}"),
            3 => format!("{first}.{}", &last[..1]),
            _ => format!("the.{first}"),
        };
        let name = if rng.chance(0.4) { format!("{base}{}", rng.between(1, 99)) } else { base };
        if taken.insert(name.clone()) {
            return name;
        }
    }
}

fn caption_for(rng: &mut Rng) -> (String, &'static str) {
    let (topic, captions) = rng.pick(POST_TOPICS);
    let mut caption = rng.pick(captions).to_string();
    for _ in 0..rng.between(0, 3) {
        caption.push(' ');
        caption.push_str(rng.pick(HASHTAGS));
    }
    (caption, topic)
}

/// Creates the demo community. Timestamps go back up to 30 days from `now`.
pub fn seed(now: u64) {
    let mut rng = Rng(0x50C1_A1_2026);
    let principals: Vec<Principal> = (0..DEMO_USERS).map(demo_principal).collect();

    // Users. Most have an avatar: faces for some, pictures for others.
    let mut taken = BTreeSet::new();
    for (index, principal) in principals.iter().enumerate() {
        let username = username_for(&mut rng, &mut taken);
        let avatar_url = match rng.between(0, 9) {
            0..=5 => Some(format!("https://i.pravatar.cc/150?img={}", rng.between(1, 70))),
            6..=7 => Some(format!("https://picsum.photos/seed/avatar-{index}/150/150")),
            _ => None,
        };
        users::insert_seed_user(*principal, User { username, avatar_url });
    }

    // Follows. Everyone follows a handful of popular users and a few random ones.
    let mut pairs = Vec::new();
    for follower in 0..DEMO_USERS {
        let popular = rng.between(5, 60);
        let random = rng.between(0, 15);
        for followed in rng.distinct_users(popular, follower, true).into_iter().chain(rng.distinct_users(random, follower, false)) {
            pairs.push((principals[follower], principals[followed]));
        }
    }
    follows::insert_seed_follows(&pairs);
    let mut followers = vec![0usize; DEMO_USERS];
    for (_, followed) in &pairs {
        // Demo principals are "demo:<index>".
        let index: usize = std::str::from_utf8(&followed.as_slice()[5..]).unwrap().parse().unwrap();
        followers[index] += 1;
    }

    // Posts: 0 to 8 per user, dated in the last 30 days and inserted oldest first,
    // because the feeds expect post ids to grow with time.
    let mut planned = Vec::new();
    for author in 0..DEMO_USERS {
        for _ in 0..rng.between(0, 8) {
            // Skewed towards recent days, so the hot feed (last 7 days) has plenty.
            let age = (rng.unit().powf(1.6) * (HISTORY_DAYS * DAY_NS) as f64) as u64;
            planned.push((now.saturating_sub(age), author));
        }
    }
    planned.sort();

    for (number, (created_at, author)) in planned.into_iter().enumerate() {
        let (caption, topic) = caption_for(&mut rng);
        let images = (0..rng.between(1, 4).min(rng.between(1, 4)))
            .map(|position| PostImage::Url(format!("https://picsum.photos/seed/{topic}-{number}-{position}/800/800")))
            .collect();
        let post_id = posts::insert_seed_post(principals[author], images, caption, created_at);

        // Likes grow with the author's audience.
        let audience = followers[author];
        let like_count = (audience as f64 * (0.1 + 0.5 * rng.unit())) as usize + rng.between(0, 8);
        let likers: Vec<Principal> =
            rng.distinct_users(like_count, author, false).into_iter().map(|user| principals[user]).collect();
        interactions::insert_seed_likes(post_id, &likers);

        // Comments, in chronological order, sometimes with a reply from the author.
        let comment_count = rng.between(0, 6).min(rng.between(0, 6) + audience / 60);
        let mut times: Vec<u64> = (0..comment_count)
            .map(|_| created_at + (rng.unit().powf(3.0) * now.saturating_sub(created_at) as f64) as u64)
            .collect();
        times.sort();
        for time in times {
            let commenter = if rng.chance(0.15) { author } else { rng.popular_user() };
            let text = if commenter == author { "Thank you all! ❤️" } else { rng.pick(COMMENTS) };
            let comment_id = interactions::insert_seed_comment(post_id, principals[commenter], text, time);
            let comment_like_count = rng.between(0, 5);
            let comment_likers: Vec<Principal> = rng
                .distinct_users(comment_like_count, commenter, false)
                .into_iter()
                .map(|user| principals[user])
                .collect();
            interactions::insert_seed_comment_likes(post_id, comment_id, &comment_likers);
        }
    }
}

/// Makes some demo users follow someone who has just signed up, so a new
/// account doesn't start empty. Does nothing if the demo data isn't there.
pub fn welcome_new_user(user: Principal, now: u64) {
    if users::get_user(&demo_principal(0)).is_none() {
        return;
    }
    let mut seed = now;
    for byte in user.as_slice() {
        seed = seed.rotate_left(8) ^ *byte as u64;
    }
    let mut rng = Rng(seed);
    let count = rng.between(WELCOME_FOLLOWERS.0, WELCOME_FOLLOWERS.1);
    let pairs: Vec<(Principal, Principal)> = rng
        .distinct_users(count, DEMO_USERS, false)
        .into_iter()
        .map(|follower| (demo_principal(follower), user))
        .collect();
    follows::insert_seed_follows(&pairs);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn welcome_does_nothing_without_demo_data() {
        let user = Principal::from_slice(b"newcomer");
        users::insert_seed_user(user, User { username: "newcomer".to_string(), avatar_url: None });
        welcome_new_user(user, 0);
        assert_eq!(follows::follow_info("newcomer", user).unwrap().followers, 0);
    }

    #[test]
    fn seed_builds_a_community_and_welcomes_newcomers() {
        let now = 100 * DAY_NS;
        seed(now);
        let popular = users::get_user(&demo_principal(0)).unwrap();
        let info = follows::follow_info(&popular.username, demo_principal(0)).unwrap();
        assert!(info.followers > 100, "{}", info.followers);
        assert!(posts::post_count_for(demo_principal(0)) <= 8);

        let user = Principal::from_slice(b"newcomer");
        users::insert_seed_user(user, User { username: "newcomer".to_string(), avatar_url: None });
        welcome_new_user(user, now);
        let followers = follows::follow_info("newcomer", user).unwrap().followers;
        assert!((WELCOME_FOLLOWERS.0..=WELCOME_FOLLOWERS.1).contains(&(followers as usize)));
    }

    #[test]
    fn usernames_are_valid_and_unique() {
        let mut rng = Rng(1);
        let mut taken = BTreeSet::new();
        for _ in 0..DEMO_USERS {
            let name = username_for(&mut rng, &mut taken);
            assert!((3..=30).contains(&name.len()), "{name}");
            assert!(name.bytes().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || b"._-".contains(&c)), "{name}");
        }
        assert_eq!(taken.len(), DEMO_USERS);
    }
}
