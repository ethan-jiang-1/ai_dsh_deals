/**
 * Draft tray, sandbox prefill, seam extensions, and SmartRouter prompt state
 * transitions for the `session-store` deep module.
 */
import type { CockpitSeamExtensions, SandboxPrefillParams } from '../../cockpit-seams.ts'
import type { DealsDraftNote, DealsRouterPrompt, StoreAccess } from './types.ts'

export function createDraftsAndPrefill(access: StoreAccess) {
  function addDraft(note: DealsDraftNote): DealsDraftNote {
    const state = access.getState()
    access.updateState({ ...state, drafts: [note, ...state.drafts].slice(0, 12) })
    return note
  }

  function parkDraft(item: { anchorId?: string; anchorLabel?: string; anchorType?: string; text: string }): DealsDraftNote | null {
    const trimmed = String(item.text ?? '').trim()
    if (!trimmed) return null
    const note: DealsDraftNote = {
      id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      anchorId: item.anchorId ?? '',
      anchorLabel: item.anchorLabel ?? '',
      anchorType: item.anchorType ?? 'none',
      text: trimmed,
      savedAt: new Date().toTimeString().slice(0, 5),
    }
    const state = access.getState()
    access.updateState({ ...state, drafts: [note, ...state.drafts].slice(0, 12) })
    return note
  }

  function removeDraft(id: string): void {
    const state = access.getState()
    const next = state.drafts.filter((d) => d.id !== id)
    if (next.length === state.drafts.length) return
    access.updateState({ ...state, drafts: next })
  }

  function setSandboxPrefill(params: SandboxPrefillParams | null): void {
    const state = access.getState()
    access.updateState({ ...state, pendingSandboxPrefill: params })
  }

  function consumeSandboxPrefill(): SandboxPrefillParams | null {
    const state = access.getState()
    const current = state.pendingSandboxPrefill
    if (!current) return null
    access.updateState({ ...state, pendingSandboxPrefill: null })
    return current
  }

  function setSeamExtensions(patch: Partial<CockpitSeamExtensions>): void {
    const state = access.getState()
    access.updateState({ ...state, seamExtensions: { ...state.seamExtensions, ...patch } })
  }

  function setRouterPrompt(prompt: DealsRouterPrompt | null): void {
    const state = access.getState()
    access.updateState({ ...state, routerPrompt: prompt })
  }

  return {
    addDraft,
    parkDraft,
    removeDraft,
    setSandboxPrefill,
    consumeSandboxPrefill,
    setSeamExtensions,
    setRouterPrompt,
  }
}
