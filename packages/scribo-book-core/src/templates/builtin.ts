// The templates that come with the package. They are data, and a default,
// not a closed list: an app hands in more wherever `templates` is an option.

import type { Edge, Template } from './types.js';

const ALL_EDGES: readonly Edge[] = ['top', 'right', 'bottom', 'left'];
const FULL = { x: 0, y: 0, width: 1, height: 1 };

export const BUILTIN_TEMPLATES: readonly Template[] = [
  // One page.
  {
    id: 'full-bleed',
    scope: 'page',
    slots: [{ name: 'photo', kind: 'photo', box: FULL, bleeds: ALL_EDGES }],
  },
  { id: 'photo', scope: 'page', slots: [{ name: 'photo', kind: 'photo', box: FULL }] },
  {
    id: 'photo-caption',
    scope: 'page',
    slots: [
      { name: 'photo', kind: 'photo', box: { x: 0, y: 0, width: 1, height: 0.86 } },
      {
        name: 'caption',
        kind: 'text',
        role: 'caption',
        captionOf: ['photo'],
        box: { x: 0, y: 0.89, width: 1, height: 0.11 },
      },
    ],
  },
  {
    id: 'two-up',
    scope: 'page',
    slots: [
      { name: 'a', kind: 'photo', box: { x: 0, y: 0, width: 0.5, height: 1 } },
      { name: 'b', kind: 'photo', box: { x: 0.5, y: 0, width: 0.5, height: 1 } },
    ],
  },
  {
    id: 'two-stacked',
    scope: 'page',
    slots: [
      { name: 'a', kind: 'photo', box: { x: 0, y: 0, width: 1, height: 0.5 } },
      { name: 'b', kind: 'photo', box: { x: 0, y: 0.5, width: 1, height: 0.5 } },
    ],
  },
  {
    id: 'three-up',
    scope: 'page',
    slots: [
      { name: 'a', kind: 'photo', box: { x: 0, y: 0, width: 1, height: 0.6 } },
      { name: 'b', kind: 'photo', box: { x: 0, y: 0.6, width: 0.5, height: 0.4 } },
      { name: 'c', kind: 'photo', box: { x: 0.5, y: 0.6, width: 0.5, height: 0.4 } },
    ],
  },
  {
    id: 'grid-4',
    scope: 'page',
    slots: [
      { name: 'a', kind: 'photo', box: { x: 0, y: 0, width: 0.5, height: 0.5 } },
      { name: 'b', kind: 'photo', box: { x: 0.5, y: 0, width: 0.5, height: 0.5 } },
      { name: 'c', kind: 'photo', box: { x: 0, y: 0.5, width: 0.5, height: 0.5 } },
      { name: 'd', kind: 'photo', box: { x: 0.5, y: 0.5, width: 0.5, height: 0.5 } },
    ],
  },
  {
    id: 'text',
    scope: 'page',
    slots: [
      {
        name: 'heading',
        kind: 'text',
        role: 'heading',
        box: { x: 0.1, y: 0.12, width: 0.8, height: 0.1 },
      },
      {
        name: 'body',
        kind: 'text',
        role: 'body',
        box: { x: 0.1, y: 0.26, width: 0.8, height: 0.62 },
      },
    ],
  },
  {
    id: 'title',
    scope: 'page',
    slots: [
      {
        name: 'title',
        kind: 'text',
        role: 'title',
        box: { x: 0.1, y: 0.34, width: 0.8, height: 0.2 },
      },
      {
        name: 'text',
        kind: 'text',
        role: 'body',
        box: { x: 0.1, y: 0.58, width: 0.8, height: 0.14 },
      },
    ],
  },

  // Both pages of a spread.
  {
    id: 'spread-full',
    scope: 'spread',
    slots: [{ name: 'photo', kind: 'photo', box: FULL, bleeds: ALL_EDGES }],
  },
  {
    id: 'spread-photo-text',
    scope: 'spread',
    slots: [
      {
        name: 'photo',
        kind: 'photo',
        box: { x: 0, y: 0, width: 0.64, height: 1 },
        bleeds: ['top', 'bottom', 'left'],
      },
      {
        name: 'heading',
        kind: 'text',
        role: 'heading',
        box: { x: 0.7, y: 0.28, width: 0.26, height: 0.1 },
      },
      {
        name: 'body',
        kind: 'text',
        role: 'body',
        box: { x: 0.7, y: 0.4, width: 0.26, height: 0.4 },
      },
    ],
  },

  // The whole cover: back, spine and front.
  {
    id: 'cover-wrap',
    scope: 'cover',
    slots: [
      { name: 'photo', kind: 'photo', panel: 'sheet', box: FULL, bleeds: ALL_EDGES },
      {
        name: 'title',
        kind: 'text',
        role: 'title',
        panel: 'front',
        box: { x: 0.08, y: 0.1, width: 0.84, height: 0.22 },
      },
      { name: 'spine', kind: 'text', role: 'heading', panel: 'spine', box: FULL },
    ],
  },
  {
    id: 'cover-wrap-blurb',
    scope: 'cover',
    slots: [
      { name: 'photo', kind: 'photo', panel: 'sheet', box: FULL, bleeds: ALL_EDGES },
      {
        name: 'title',
        kind: 'text',
        role: 'title',
        panel: 'front',
        box: { x: 0.08, y: 0.1, width: 0.84, height: 0.22 },
      },
      { name: 'spine', kind: 'text', role: 'heading', panel: 'spine', box: FULL },
      {
        name: 'blurb',
        kind: 'text',
        role: 'body',
        panel: 'back',
        box: { x: 0.15, y: 0.3, width: 0.7, height: 0.4 },
      },
    ],
  },

  // The spine alone.
  {
    id: 'spine-title',
    scope: 'spine',
    slots: [{ name: 'title', kind: 'text', role: 'heading', box: FULL }],
  },
];

/**
 * The built-in templates and an app's own, by id. One of the app's with a
 * built-in's id replaces it.
 */
/**
 * Every template by id: the built-in ones, then the app's, then the book's
 * own. A later one with the same id wins.
 */
export function templateIndex(
  extra: readonly Template[] = [],
  own: readonly Template[] = []
): Map<string, Template> {
  const index = new Map<string, Template>();
  for (const template of BUILTIN_TEMPLATES) index.set(template.id, template);
  for (const template of extra) index.set(template.id, template);
  for (const template of own) index.set(template.id, template);
  return index;
}

/** The slot of a template by name. */
export function slotOf(template: Template, name: string) {
  return template.slots.find((slot) => slot.name === name);
}
