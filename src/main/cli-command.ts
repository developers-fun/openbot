import { constants } from "node:fs";
import { access, lstat, mkdir, readlink, symlink, unlink } from "node:fs/promises";
import { join } from "node:path";
import { Effect, Schema } from "effect";

export class CliCommandFailed extends Schema.TaggedError<CliCommandFailed>()("CliCommandFailed", {
  cause: Schema.Defect(),
}) {}

const COMMAND_NAME = "openbot";

export interface CliCommandOptions {
  appName: string;
  resourcesPath: string;
  home: string;
}

export const installCliCommand = Effect.fn("CliCommand.install")(function* (options: CliCommandOptions) {
  return yield* Effect.tryPromise({
    try: () => linkCommand(options),
    catch: (cause) => new CliCommandFailed({ cause }),
  });
});

async function linkCommand({ appName, resourcesPath, home }: CliCommandOptions): Promise<string | null> {
  const installed = ["/Applications/", `${join(home, "Applications")}/`];
  if (!installed.some((folder) => resourcesPath.startsWith(folder))) return null;
  const target = join(resourcesPath, "cli", COMMAND_NAME);
  const userFolder = join(home, ".local", "bin");
  for (const folder of ["/usr/local/bin", "/opt/homebrew/bin", userFolder]) {
    if (folder === userFolder) await mkdir(folder, { recursive: true });
    if (!(await writable(folder))) continue;
    const link = join(folder, COMMAND_NAME);
    if (await lstat(link).catch(() => null)) {
      const current = await readlink(link).catch(() => null);
      if (current === target) return link;
      const replaceable = current !== null && (current.includes(`/${appName}.app/`) || !(await exists(current)));
      if (!replaceable) continue;
      await unlink(link);
    }
    await symlink(target, link);
    return link;
  }
  return null;
}

function writable(path: string): Promise<boolean> {
  return access(path, constants.W_OK).then(
    () => true,
    () => false,
  );
}

function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}
