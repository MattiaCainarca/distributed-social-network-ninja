/** Turns anything thrown (an Error or any other value) into text to show the user. */
export function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error);
}
