import type { Box, SlotName, TemplateId, TextRole } from '../book/types.js';

export type Edge = 'top' | 'right' | 'bottom' | 'left';

/** What a template covers: one page, both pages of a spread, the whole cover, or the spine. */
export type TemplateScope = 'page' | 'spread' | 'cover' | 'spine';

/** The parts of the cover a slot of a cover template can be anchored to. */
export type CoverPanel = 'back' | 'spine' | 'front' | 'sheet';

export interface SlotSpec {
  name: SlotName;
  kind: 'photo' | 'text';
  /**
   * Fractions of the area the template covers, inside its margins; an edge
   * listed in `bleeds` runs on to the paper's edge.
   */
  box: Box;
  /** In a cover template: the panel the box is a fraction of. The whole sheet when not said. */
  panel?: CoverPanel;
  /** Edges where the box runs to the paper's edge and on into the bleed. */
  bleeds?: readonly Edge[];
  /**
   * For a text slot, what the text is. It decides the element on the web and,
   * unless the content names another, the theme's text style. `body` when not said.
   */
  role?: TextRole;
  /** For a caption: the photo slots it is the caption of. Together they are one figure. */
  captionOf?: readonly SlotName[];
  /** On a spine: which way the text runs. Down when not said. */
  direction?: 'down' | 'up';
}

/** Named slots in boxes. The order of `slots` is the reading order, whatever the boxes say. */
export interface Template {
  id: TemplateId;
  scope: TemplateScope;
  slots: readonly SlotSpec[];
}
