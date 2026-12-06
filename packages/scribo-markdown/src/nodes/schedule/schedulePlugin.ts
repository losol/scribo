import type { ScriboPlugin } from '../../types.js';
import { INSERT_SCHEDULE_ITEM_COMMAND, ScheduleExtension } from './ScheduleExtension.js';
import { ScheduleItemNode } from './ScheduleItemNode.js';
import { SCHEDULE_ITEM_TRANSFORMER } from './ScheduleTransformer.js';

/**
 * The schedule item as a `ScriboPlugin`, for the `plugins` prop. The plugin
 * is `ScheduleExtension`; the other fields describe it in the 0.10 shape.
 */
export const schedulePlugin: ScriboPlugin = {
  name: 'schedule',
  extension: ScheduleExtension,
  nodes: [ScheduleItemNode],
  transformers: [SCHEDULE_ITEM_TRANSFORMER],
  toolbarButtons: [
    {
      key: 'schedule-item',
      label: 'Schedule Item',
      iconClass: 'schedule',
      onSelect: (editor) => {
        editor.dispatchCommand(INSERT_SCHEDULE_ITEM_COMMAND, undefined);
      },
    },
  ],
};
