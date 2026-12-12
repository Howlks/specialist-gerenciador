// Create a skill, the part that also runs in the browser (spec core/create-skill.md R17, site/create-skill-page.md): the
// "Suggest a project" address of `skill publish` and of the /create-skill page, and the header `skill publish` reads.
import { describe, expect, it } from 'vitest'
import { PUBLISH_STEPS, buildSkill, suggestProjectUrl, type SkillAnswers } from '../src/skill-text.ts'
import { buildSkill as nodeBuildSkill, skillHeader } from '../src/node/skill-draft.ts'

const GOOD: SkillAnswers = {
  name: 'pdf-tools',
  description: 'Extracts text and tables\nfrom PDF files. Use when the user mentions a PDF.',
  steps: ['Read the PDF the user named.'],
}

describe('R17: publishing a skill', () => {
  it('the node module gives the same text as the browser one: one template', () => {
    expect(nodeBuildSkill).toBe(buildSkill)
  })

  it('the form of the catalog with the name in the title and the description as what it is for', () => {
    const url = new URL(suggestProjectUrl('Howlks/specialist-gerenciador', GOOD))
    expect(url.protocol).toBe('https:')
    expect(url.hostname).toBe('github.com')
    expect(url.pathname).toBe('/Howlks/specialist-gerenciador/issues/new')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      template: 'suggest-project.yml',
      title: 'Project · Projeto: pdf-tools',
      motivo: 'Extracts text and tables from PDF files. Use when the user mentions a PDF.',
    })
  })

  it('another owner/name is kept; anything else gives the product repository', () => {
    expect(new URL(suggestProjectUrl('someone/fork', GOOD)).pathname).toBe('/someone/fork/issues/new')
    for (const bad of ['', 'https://github.com/a/b', 'a/b/c', '../x', 'a b/c']) {
      expect(new URL(suggestProjectUrl(bad, GOOD)).pathname).toBe('/Howlks/specialist-gerenciador/issues/new')
    }
  })

  it('a name or description with & and # stays inside its own field', () => {
    const url = new URL(suggestProjectUrl('a/b', { name: 'x', description: 'one & two #three ?four=5' }))
    expect(url.hash).toBe('')
    expect(url.searchParams.get('motivo')).toBe('one & two #three ?four=5')
    expect([...url.searchParams.keys()]).toEqual(['template', 'title', 'motivo'])
  })

  it('the fixed steps, in order', () => {
    expect(PUBLISH_STEPS).toEqual(['repository', 'license', 'suggest', 'curation'])
  })

  it('the header of a generated skill reads back; a text without one gives empty fields', () => {
    expect(skillHeader(buildSkill(GOOD))).toEqual({ name: 'pdf-tools', description: 'Extracts text and tables from PDF files. Use when the user mentions a PDF.' })
    expect(skillHeader('no header\n')).toEqual({ name: '', description: '' })
  })
})
