// The modal sheet on a browser without the modal <dialog> (jsdom is one): it opens and closes with the open attribute
// instead of failing (explore-and-filters.md R27, site-header.md R6).
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Sheet } from '@/components/Sheet'
import { Providers } from './support'

describe('Sheet without showModal', () => {
  const proto = HTMLDialogElement.prototype as { showModal?: () => void; close?: () => void }
  const saved = { showModal: proto.showModal, close: proto.close }
  beforeEach(() => {
    delete proto.showModal
    delete proto.close
  })
  afterEach(() => {
    if (saved.showModal) proto.showModal = saved.showModal
    if (saved.close) proto.close = saved.close
  })

  it('opens with the open attribute and closes by removing it', () => {
    const view = (open: boolean) => (
      <Providers>
        <Sheet open={open} onClose={() => undefined} title="Filtros">
          <p>Conteúdo</p>
        </Sheet>
      </Providers>
    )
    const { rerender, container } = render(view(true))
    const dialog = container.ownerDocument.querySelector('dialog')!
    expect(dialog.hasAttribute('open')).toBe(true)
    expect(screen.getByText('Conteúdo')).toBeTruthy()
    rerender(view(false))
    expect(dialog.hasAttribute('open')).toBe(false)
  })
})
