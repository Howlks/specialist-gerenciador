// The "Na web" modal shows the real name of the .zip in the folder, not the skill's name.
import { expect, test } from 'vitest'
import { nomeDoArquivo } from '../../src/interface/src/features/web/WebModal'

test('nome do .zip vem do caminho gravado, com a colisão no nome', () => {
  expect(nomeDoArquivo('C:\\Base\\Para a web\\review (plugin-a-m).zip')).toBe('review (plugin-a-m).zip')
  expect(nomeDoArquivo('/base/Para a web/review.zip')).toBe('review.zip')
})
