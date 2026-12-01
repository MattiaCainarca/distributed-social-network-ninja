mod demo;
mod follows;
mod interactions;
mod memory;
mod posts;
mod profiles;
mod users;

// export_candid!() builds the Candid interface here, so it needs to see
// the types used by the endpoints.
use interactions::Comment;
use follows::FollowInfo;
use posts::{CreatePostInput, ImageInput, Post};
use profiles::Profile;
use serde_bytes::ByteBuf;
use users::User;

// Runs only on the first install, not on upgrades.
#[ic_cdk::init]
fn init() {
    // The demo community goes first: its posts are older than the examples
    // below, and post ids must grow with time.
    demo::seed(ic_cdk::api::time());
    posts::seed();
}

// Runs after every upgrade. Stable structures reload their data on their own,
// so there is nothing to restore here.
#[ic_cdk::post_upgrade]
fn post_upgrade() {
    posts::rebuild_author_index();
}

/// Returns the principal authenticated by the Internet Computer protocol.
/// The caller is supplied by the replica, never by frontend input.
#[ic_cdk::query]
fn whoami() -> candid::Principal {
    ic_cdk::api::msg_caller()
}

ic_cdk::export_candid!();

#[cfg(test)]
mod tests {
    #[test]
    fn print_did() {
        println!("{}", super::__export_service());
    }
}
