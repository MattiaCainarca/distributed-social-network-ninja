# Distributed Social Network

A decentralized social network built on the Internet Computer (ICP).

- [`backend/`](./backend/): Rust canister handling users, posts, follows, likes, and comments. Interface defined in [`backend.did`](./backend/backend.did).
- [`frontend/`](./frontend/): React + TypeScript app served as an asset canister. TypeScript bindings in `src/backend/api/` are automatically generated from `backend.did` at build time.

---

## Prerequisites

Ensure you have the following installed before running the project:

1. **icp-cli** (Internet Computer command-line tool)
   - Follow the [official installation guide](https://cli.internetcomputer.org/)

2. **Rust & WASM Target** (required to compile the backend canister)
   - Install Rust via [rustup](https://rustup.rs/) if not already installed:
     ```bash
     curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
     source "$HOME/.cargo/env"
     ```
   - Add the `wasm32-unknown-unknown` compilation target:
     ```bash
     rustup target add wasm32-unknown-unknown
     ```

3. **Node.js & npm** (required for the frontend)
   - Node.js (v20+ recommended) and npm:
     ```bash
     node -v
     npm -v
     ```

---

## Quick Start / Running Locally

### 1. Start the Local ICP Network
Start the local Internet Computer replica in the background:
```bash
icp network start -d
```

### 2. Deploy Canisters
Compile and deploy both the backend and frontend canisters:
```bash
icp deploy
```

Upon successful deployment, the CLI will output the deployed canister IDs and URLs.

### 3. Open the App
Visit the frontend URL printed in the terminal output:
```text
http://<frontend_canister_id>.localhost:8000/
```

---

## Development Workflow

### Frontend Hot Reload (Vite Dev Server)
For rapid UI iteration with hot module replacement (instead of redeploying after every frontend edit):

1. Ensure the backend is running and deployed at least once (`icp deploy`).
2. Start the Vite development server:
   ```bash
   cd frontend
   npm run dev
   ```
3. Open `http://localhost:5173/` in your browser.

> **Note on Authentication:** Internet Identity isolates user identities by origin (`localhost:5173` vs `localhost:8000`). If you already registered an account on the canister URL (`localhost:8000`), you will need to register a separate username (e.g. `alice_dev`) when signing in through the Vite dev server on `localhost:5173`.

### Interacting with the Backend via CLI
You can call backend canister methods directly using `icp canister call`:
```bash
# Home feeds, up to 20 posts per page (Following needs a logged-in caller)
icp canister call backend get_new_feed '(null, 20)'      # newest first; next page: (opt <last id>, 20)
icp canister call backend get_hot_feed '(0, 20)'         # last 7 days by hot score; next page: (20, 20)
icp canister call backend get_following_feed '(null, 20)'

# Query a user's profile
icp canister call backend get_profile '("ada.lovelace")'
```

### Stopping the Local Network
When you are finished working:
```bash
icp network stop
```

---

## Troubleshooting

- **`cargo: command not found` during deploy**:
  Rust is not installed or not in your current shell's `PATH`. Run `source "$HOME/.cargo/env"` or install Rust following Step 2 above.

- **`target 'wasm32-unknown-unknown' not found`**:
  Run `rustup target add wasm32-unknown-unknown`.

- **`EACCES: permission denied` in `~/.npm/_cacache` during `npm install`**:
  Reclaim ownership of your npm cache folder:
  ```bash
  sudo chown -R $(whoami) ~/.npm
  ```
  or clear the npm cache:
  ```bash
  npm cache clean --force
  ```

- **Resetting the local network**:
  If the local network stops responding or encounters an inconsistent state:
  ```bash
  icp network stop
  icp network start -d
  ```
