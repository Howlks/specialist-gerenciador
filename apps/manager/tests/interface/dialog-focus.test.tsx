/** @vitest-environment jsdom */
// The focus of a dialog with steps: the button of a step leaves with it, and the focus stays in the box (window-frame.md).
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, test } from 'vitest'
import { Modal } from '../../src/interface/src/components/Modal'

afterEach(cleanup)

function Steps() {
  const [step, setStep] = useState<'closed' | 'pick' | 'plan'>('closed')
  return (
    <>
      <button onClick={() => setStep('pick')}>open</button>
      {step !== 'closed' && <Modal>{step === 'pick' ? <button key="see" onClick={() => setStep('plan')}>see</button> : <button key="go" onClick={() => setStep('closed')}>go</button>}</Modal>}
    </>
  )
}

test('the focus comes back to the box when its button leaves, and to the page when the box closes', () => {
  render(<Steps />)
  const open = screen.getByRole('button', { name: 'open' })
  open.focus()
  fireEvent.click(open)
  const box = screen.getByRole('dialog')
  expect(document.activeElement).toBe(box)
  const see = screen.getByRole('button', { name: 'see' })
  see.focus()
  fireEvent.click(see)
  expect(document.activeElement).toBe(box)
  fireEvent.click(screen.getByRole('button', { name: 'go' }))
  expect(document.activeElement).toBe(open)
})
