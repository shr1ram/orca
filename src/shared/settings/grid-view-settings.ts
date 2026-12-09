/** The fork's grid view and terminal auto-fit settings, kept apart so upstream setting edits rarely touch them. */
export type GridViewSettings = {
  /** Shrink a narrow terminal pane's font until it shows terminalAutoFitMinColumns, down to terminalAutoFitMinFontSize. */
  terminalAutoFitFont?: boolean
  terminalAutoFitMinColumns?: number
  terminalAutoFitMinFontSize?: number
  /** Experimental desktop grid view: several workspaces on screen at once. */
  experimentalGridView?: boolean
}
