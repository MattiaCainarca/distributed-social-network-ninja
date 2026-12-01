//! Stable memory layout of the canister.
//!
//! Stable memory survives upgrades. The `MemoryManager` splits it into
//! independent regions, one per stable structure, each identified by a `MemoryId`.
//!
//! Every `MemoryId` in use is listed here. Never reuse or renumber an ID:
//! two structures on the same ID overwrite each other's data, and changing
//! an ID makes a structure lose the data it saved before the upgrade.
//! To add a structure, add a new constant with the next free number.

use std::cell::RefCell;

use ic_stable_structures::memory_manager::{MemoryId, MemoryManager, VirtualMemory};
use ic_stable_structures::DefaultMemoryImpl;

pub type Memory = VirtualMemory<DefaultMemoryImpl>;

pub const POSTS_MEMORY_ID: MemoryId = MemoryId::new(0);
pub const NEXT_POST_ID_MEMORY_ID: MemoryId = MemoryId::new(1);
pub const USERS_BY_PRINCIPAL_MEMORY_ID: MemoryId = MemoryId::new(2);
pub const PRINCIPALS_BY_USERNAME_MEMORY_ID: MemoryId = MemoryId::new(3);
pub const IMAGES_MEMORY_ID: MemoryId = MemoryId::new(4);
pub const LIKES_MEMORY_ID: MemoryId = MemoryId::new(5);
pub const COMMENTS_MEMORY_ID: MemoryId = MemoryId::new(6);
pub const NEXT_COMMENT_ID_MEMORY_ID: MemoryId = MemoryId::new(7);
pub const COMMENT_LIKES_MEMORY_ID: MemoryId = MemoryId::new(8);
// A follow relation is indexed in both directions. Counts are separate so a
// profile lookup never needs to scan either relation.
pub const FOLLOWING_MEMORY_ID: MemoryId = MemoryId::new(9);
pub const FOLLOWERS_MEMORY_ID: MemoryId = MemoryId::new(10);
pub const FOLLOW_COUNTS_MEMORY_ID: MemoryId = MemoryId::new(11);
pub const AVATARS_MEMORY_ID: MemoryId = MemoryId::new(12);
pub const POSTS_BY_AUTHOR_MEMORY_ID: MemoryId = MemoryId::new(13);
pub const POST_COUNTS_MEMORY_ID: MemoryId = MemoryId::new(14);

thread_local! {
    static MEMORY_MANAGER: RefCell<MemoryManager<DefaultMemoryImpl>> =
        RefCell::new(MemoryManager::init(DefaultMemoryImpl::default()));
}

/// Returns the memory region with the given ID.
pub fn get(id: MemoryId) -> Memory {
    MEMORY_MANAGER.with(|manager| manager.borrow().get(id))
}
