import type { Identity } from '@icp-sdk/core/agent';
import type { Backend } from './api/backend';
import { getCanisterEnv } from '@icp-sdk/core/agent/canister-env';
import { createActor } from './api/backend';

interface BackendEnv {
  readonly 'PUBLIC_CANISTER_ID:backend': string;
}

let backend: Backend | undefined;

function createBackend(identity?: Identity): Backend {
  const env = getCanisterEnv<BackendEnv>();
  const canisterId = env['PUBLIC_CANISTER_ID:backend'];
  if (!canisterId) {
    throw new Error('Backend canister ID missing from the ic_env cookie: was the project deployed with icp deploy?');
  }

  return createActor(canisterId, {
    agentOptions: {
      identity,
      rootKey: env.IC_ROOT_KEY,
    },
  });
}

// Creates the actor on first use, so a missing cookie becomes an error
// the page can show instead of a crash when the module is imported.
export function getBackend(): Backend {
  backend ??= createBackend();
  return backend;
}

/** Replaces the cached actor after the Internet Identity session changes. */
export function setBackendIdentity(identity?: Identity): void {
  backend = createBackend(identity);
}
