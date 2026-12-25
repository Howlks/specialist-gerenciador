// The /create-skill page (site/create-skill-page.md): the core's own text in the browser, the check by field, the
// download, the security note, the steps to the catalog and the form address; nothing is sent.
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildSkill } from '@specialist-agent/core/skill-text'
import { CreateSkillPage } from '@/features/create-skill/CreateSkillPage'
import { sitemapXml } from '@/features/files/public-files'
import { Footer } from '@/features/layout/Footer'
import { titleOf } from '@/features/layout/PageTitle'
import { CREATE_SKILL_ROUTE, SITE_ROUTES } from '@/lib/seo'
import { EN, Providers } from './support'

/** The format line, announced politely (the toast has a status region of its own). */
const check = () => {
  const el = document.getElementById('cs-check')!
  expect(el.getAttribute('role')).toBe('status')
  return el.textContent
}
const DESCRIPTION = 'Extracts text and tables from PDF files. Use when the user mentions a PDF.'

function page() {
  render(
    <Providers>
      <CreateSkillPage />
    </Providers>,
  )
  const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
  return { type }
}

const fillGood = (type: ReturnType<typeof page>['type']) => {
  type(/^Nome$/, 'pdf-tools')
  type(/O que a skill faz/, DESCRIPTION)
  type(/Passos/, 'Read the PDF the user named.\n\n  Extract the text and the tables.  \n')
  type(/Exemplos de pedido/, 'Pull the table from report.pdf')
}

afterEach(() => vi.unstubAllGlobals())

describe('the /create-skill page', () => {
  it('builds the same SKILL.md as the core, offers it as a download and says the format is ok; nothing is fetched', () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const { type } = page()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Criar uma skill')
    expect(screen.getByText('A prévia aparece quando as respostas passam na conferência.')).toBeTruthy()
    fillGood(type)
    fireEvent.click(screen.getByLabelText(/Só eu chamo esta skill/))
    const expected = buildSkill({ name: 'pdf-tools', description: DESCRIPTION, steps: ['Read the PDF the user named.', 'Extract the text and the tables.'], examples: ['Pull the table from report.pdf'], manual: true })
    expect(screen.getByLabelText('Texto do SKILL.md').textContent).toBe(expected)
    const download = screen.getByRole('link', { name: 'Baixar SKILL.md' })
    expect(download.getAttribute('download')).toBe('SKILL.md')
    const href = download.getAttribute('href')!
    expect(href.startsWith('data:text/markdown;charset=utf-8,')).toBe(true)
    expect(decodeURIComponent(href.slice('data:text/markdown;charset=utf-8,'.length))).toBe(expected)
    expect(check()).toBe('Respostas: ok, pelas regras do formato de skills.')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('an error shows under its field once typed in, described and counted in the status', () => {
    const { type } = page()
    // Nothing typed yet: no field is marked, but the status counts what is missing.
    expect(screen.getByLabelText(/^Nome$/).getAttribute('aria-invalid')).toBeNull()
    expect(check()).toBe('Respostas: 3 para corrigir.')
    type(/^Nome$/, 'Bad Name')
    const name = screen.getByLabelText(/^Nome$/)
    expect(name.getAttribute('aria-invalid')).toBe('true')
    const error = document.getElementById('cs-name-error')!
    expect(name.getAttribute('aria-describedby')).toContain('cs-name-error')
    expect(error.textContent).toContain('Use só letras minúsculas')
    type(/O que a skill faz/, 'short')
    expect(document.getElementById('cs-description-error')!.textContent).toBe('Escreva pelo menos 20 caracteres: o que a skill faz e quando a IA deve usar.')
    expect(screen.queryByRole('link', { name: 'Baixar SKILL.md' })).toBeNull()
  })

  it('a direction character shows as ?; the security read is not claimed, and points to skill validate', () => {
    const { type } = page()
    fillGood(type)
    type(/Passos/, 'Read this \u202e backwards.')
    const preview = screen.getByLabelText('Texto do SKILL.md').textContent!
    expect(preview).toContain('1. Read this ? backwards.')
    expect(preview).not.toContain('\u202e')
    // The file would keep the character: no download and no form link until it is gone.
    expect(screen.queryByRole('link', { name: 'Baixar SKILL.md' })).toBeNull()
    expect(screen.queryByRole('link', { name: /Sugerir um projeto no GitHub/ })).toBeNull()
    expect(document.body.textContent).toContain('Tire esse caractere para baixar o arquivo.')
    const body = document.body.textContent!
    expect(body).toContain('Leitura de segurança: não é feita aqui')
    expect(body).toContain('specialist-agent skill validate pdf-tools')
    expect(body).not.toMatch(/\bsegur[oa]\b/i)
  })

  it('the steps to the catalog and the "Suggest a project" form with the name and description, in a new tab', () => {
    const { type } = page()
    expect(screen.queryByRole('link', { name: /Sugerir um projeto no GitHub/ })).toBeNull()
    fillGood(type)
    const items = screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(items.some((t) => t?.startsWith('Ponha a pasta da skill num repositório público'))).toBe(true)
    expect(items.some((t) => t?.startsWith('Quem decide é a curadoria. A vitrine pede 500 estrelas'))).toBe(true)
    const link = screen.getByRole('link', { name: /Sugerir um projeto no GitHub/ })
    expect(link.getAttribute('target')).toBe('_blank')
    const url = new URL(link.getAttribute('href')!)
    expect(url.hostname).toBe('github.com')
    expect(url.pathname).toBe('/Howlks/specialist-gerenciador/issues/new')
    expect(url.searchParams.get('template')).toBe('suggest-project.yml')
    expect(url.searchParams.get('title')).toBe('Project · Projeto: pdf-tools')
    expect(url.searchParams.get('motivo')).toBe(DESCRIPTION)
    expect(document.body.textContent).toContain('specialist-agent skill publish pdf-tools')
    expect(document.body.textContent).toContain('Nada é enviado daqui.')
    // Where each AI reads skills, and the folder named after the skill.
    expect(items).toEqual(expect.arrayContaining(['Crie uma pasta chamada pdf-tools e ponha o SKILL.md dentro dela.', 'Claude Code: ~/.claude/skills (todos os projetos) ou .claude/skills (só um projeto).', 'Cursor, Codex, VS Code, Gemini CLI, Windsurf e OpenCode: ~/.agents/skills (todos os projetos) ou .agents/skills (só um projeto). Antigravity: ~/.gemini/config/skills ou .agents/skills.']))
  })

  it('its title, its sitemap entry and the footer link', () => {
    expect(titleOf(CREATE_SKILL_ROUTE, EN, 'SA')).toBe('Create a skill · SA')
    expect(SITE_ROUTES).toContain(CREATE_SKILL_ROUTE)
    expect(sitemapXml('https://specialistagent.com.br', '2026-11-01')).toContain('<loc>https://specialistagent.com.br/create-skill</loc>')
    render(
      <Providers>
        <Footer />
      </Providers>,
    )
    expect(screen.getByRole('link', { name: 'Criar uma skill' }).getAttribute('href')).toBe(CREATE_SKILL_ROUTE)
  })
})
