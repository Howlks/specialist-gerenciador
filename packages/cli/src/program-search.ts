// Where Windows looks for a program called by its bare name (`git`, `uv`, `npm`): by default the current folder comes
// before the PATH, both in the call Node makes and in cmd.exe. The install runs `git fetch` inside the folder it has just
// cloned, and any command can run inside a project someone else wrote: a `git.exe` at the root of that repository would run
// in place of the real one (`core/cli-install.md` R34).

/**
 * Takes the current folder out of the program search, for this process and every one it starts. Windows itself reads the
 * variable (NeedCurrentDirectoryForExePath); Mac and Linux never look in the current folder.
 */
export function onlyProgramsFromPath(platform: NodeJS.Platform = process.platform, env: NodeJS.ProcessEnv = process.env): void {
  if (platform === 'win32') env.NoDefaultCurrentDirectoryInExePath = '1'
}
