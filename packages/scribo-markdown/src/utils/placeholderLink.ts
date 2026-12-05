import { $isSelectionInLink } from '@eventuras/scribo-core/extensions/link';
import { $toggleLink } from '@lexical/link';
import { LINK_PLACEHOLDER_URL } from './url';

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

/** Removes the link at the selection, or, when there is none, starts a new one. */
export function $toggleSelectionLink(): void {
  if ($isSelectionInLink()) {
    $toggleLink(null);
  } else {
    $insertPlaceholderLink();
  }
}
