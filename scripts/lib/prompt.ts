import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";

/**
 * Questions in the terminal. Passwords are not shown while typing, and are never accepted as
 * command-line arguments, because those stay in the shell history (SEC-10).
 */
export async function ask(question: string, options: { hidden?: boolean } = {}): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _encoding, done) {
      if (!muted) process.stdout.write(chunk as Buffer);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY === true });
  try {
    const answer = rl.question(question);
    muted = options.hidden === true;
    const value = await answer;
    if (options.hidden) process.stdout.write("\n");
    return value;
  } finally {
    rl.close();
  }
}

/** Asks for a new password twice until both match and it is long enough. */
export async function askNewPassword(minLength: number): Promise<string> {
  for (;;) {
    const first = await ask(`New password (at least ${minLength} characters, not shown): `, { hidden: true });
    if (first.length < minLength) {
      console.log("Too short. Try again.");
      continue;
    }
    if ((await ask("Same password again: ", { hidden: true })) === first) return first;
    console.log("The two passwords are different. Try again.");
  }
}

/** The scripts need a person at the keyboard; stop clearly instead of hanging. */
export function requireTerminal(): void {
  if (process.stdin.isTTY) return;
  throw new Error("Run this in a terminal window: it asks for a password.");
}
