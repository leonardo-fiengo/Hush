import { useEffect, useRef } from 'react'

export function useDialogFocus(onClose) {
  const dialogRef = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const dialog = dialogRef.current
    const previousFocus = document.activeElement
    const background = [...document.querySelectorAll('.app-shell > :not(.modal-backdrop):not(.onboarding-backdrop):not(.toast)')]
    background.forEach((element) => { element.inert = true })

    function focusableElements() {
      return [...dialog.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])')]
    }

    function handleKeydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRef.current?.()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = focusableElements()
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    dialog.addEventListener('keydown', handleKeydown)
    const focusFrame = requestAnimationFrame(() => {
      if (!dialog.contains(document.activeElement)) focusableElements()[0]?.focus()
    })
    return () => {
      cancelAnimationFrame(focusFrame)
      dialog.removeEventListener('keydown', handleKeydown)
      background.forEach((element) => { element.inert = false })
      if (previousFocus instanceof HTMLElement) previousFocus.focus()
    }
  }, [])
  return dialogRef
}
