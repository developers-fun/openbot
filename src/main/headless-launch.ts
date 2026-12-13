export const HEADLESS_RESTART_INTERVAL_MS = 10 * 60_000;

const HEADLESS_ARGUMENTS: ReadonlySet<string> = new Set(["-h", "--headless"]);
const IDLE_ARGUMENTS: ReadonlySet<string> = new Set(["-i", "--idle"]);

export function hasHeadlessArgument(argv: readonly string[]): boolean {
  return argv.slice(1).some((argument) => HEADLESS_ARGUMENTS.has(argument));
}

export function hasIdleArgument(argv: readonly string[]): boolean {
  return argv.slice(1).some((argument) => IDLE_ARGUMENTS.has(argument));
}

export function isIdleLaunch(argv: readonly string[], platform: NodeJS.Platform): boolean {
  return platform === "darwin" && hasIdleArgument(argv);
}

export function isHeadlessLaunch(argv: readonly string[], environment: NodeJS.ProcessEnv, platform: NodeJS.Platform) {
  return platform === "darwin" && (hasHeadlessArgument(argv) || environment.OPENBOT_HEADLESS === "1");
}
