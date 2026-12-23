import { createContext, useContext } from 'react'
import type { PlaceSubject } from './place-page'

/** The planner's own screen: pop-ups are drawn into it, and steps ask it how much room they have. */
export type Stage = {
  node: HTMLElement | null
  /** Where cards float over the map, edge to edge above the sheet. Null on a page too short for it. */
  deck: HTMLElement | null
  /** "sheet": the step rises from the bottom over the scene. "side": it stands beside it. */
  mode: 'sheet' | 'side'
  /** Opens the page of one place, growing out of what was tapped. */
  showPlace: (place: PlaceSubject, from?: HTMLElement | null) => void
}
export const StageContext = createContext<Stage>({ node: null, deck: null, mode: 'sheet', showPlace: () => undefined })
export const useStage = () => useContext(StageContext)
