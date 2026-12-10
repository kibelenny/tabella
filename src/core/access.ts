import { originPattern } from './build';

export const hasAccess = (url: string) => chrome.permissions.contains({ origins: [originPattern(url)] });

/** Shows Chrome's prompt if needed. Must be called soon after a click or key press. */
export async function requestAccess(url: string): Promise<boolean> {
  return (await hasAccess(url)) || chrome.permissions.request({ origins: [originPattern(url)] });
}
