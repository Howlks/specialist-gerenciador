// The "Na web" modal shows the real name of the .zip in the folder, not the skill's name.
import { expect, test } from 'vitest'
import { fileName } from '../../src/interface/src/features/web/WebModal'

test('the .zip name comes from the stored path, with the name collision', () => {
  expect(fileName('C:\\Base\\Para a web\\review (plugin-a-m).zip')).toBe('review (plugin-a-m).zip')
  expect(fileName('/base/Para a web/review.zip')).toBe('review.zip')
})
