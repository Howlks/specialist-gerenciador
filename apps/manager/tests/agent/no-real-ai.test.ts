// The app looks for programs in the PATH and in the usual folders of the system: in the tests it finds the stand-ins of the
// AIs, before and after it reads the PATH again (the login shell on Mac and Linux, the registry on Windows).
import { dirname } from 'node:path'
import { expect, test } from 'vitest'
import { AI_PROGRAMS, standIns } from '@specialist-agent/core/test/ai-stand-ins'
import { currentOS } from '@specialist-agent/core/hardware'
import { createExec } from '../../src/agent/exec'
import { tempFolder } from '../temp-folder'

test('every AI the app finds in a test is the stand-in, and nothing real answers', async () => {
  const exec = createExec({ os: currentOS(process.platform), env: process.env, home: tempFolder('sa-no-real-ai-') })
  const found = () => AI_PROGRAMS.map((name) => dirname(exec.which(name) ?? ''))
  expect(found()).toEqual(AI_PROGRAMS.map(standIns))
  await exec.refreshPath()
  expect(found()).toEqual(AI_PROGRAMS.map(standIns))
  expect(await exec.tool('claude', ['--version'])).toMatchObject({ code: 1, out: '' })
})
