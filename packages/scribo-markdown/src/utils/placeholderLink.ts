import { $isSelectionInLink } from '@eventuras/scribo-core/extensions/link';
import { $toggleLink, TOGGLE_LINK_COMMAND } from '@lexical/link';
import { $getEditor } from 'lexical';
import { LINK_PLACEHOLDER_URL } from './url.js';

/**
 * Links the selection to the placeholder URL, for the floating link editor to
 * fill in.
 *
 * The placeholder is not a valid URL, so it does not go through
 * `TOGGLE_LINK_COMMAND`, where `validateUrl` turns it down. That keeps
 * `validateUrl` strict for everything that comes from outside: what is typed
 * in the link editor and what is pasted.
 */
export function $insertPlaceholderLink(): void {
  $toggleLink(LINK_PLACEHOLDER_URL);
}

/**
 * Removes the link at the selection, or, when there is none, starts a new one.
 *
 * Removing goes through `TOGGLE_LINK_COMMAND`, which is not only Lexical's
 * link extension: the auto link plugin listens to it too, and unlinks an
 * auto-detected link, which `$toggleLink(null)` leaves alone. Only the
 * placeholder goes around the command.
 */
export function $toggleSelectionLink(): void {
  if ($isSelectionInLink()) {
    $getEditor().dispatchCommand(TOGGLE_LINK_COMMAND, null);
  } else {
    $insertPlaceholderLink();
  }
}
