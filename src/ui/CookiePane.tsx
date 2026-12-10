import { useEffect, useState } from 'preact/hooks';
import { hasAccess } from '../core/access';
import { normalizeUrl } from '../core/build';
import { activeFields, sameName, type ApiRequest } from '../core/request';

type Found = { host: string; names: string[] } | { host: string; names: null } | null;

async function findCookies(input: string): Promise<Found> {
  let url: string;
  try {
    url = normalizeUrl(input);
  } catch {
    return null;
  }
  const { host } = new URL(url);
  if (!(await hasAccess(url))) return { host, names: null };
  const cookies = await chrome.cookies.getAll({ url });
  return { host, names: cookies.map((cookie) => cookie.name) };
}

type Props = { request: ApiRequest; refresh: unknown; onChange: (change: Partial<ApiRequest>) => void };

export function CookiePane({ request, refresh, onChange }: Props) {
  const [found, setFound] = useState<Found>(null);
  const { url, useBrowserCookies } = request;

  useEffect(() => {
    let current = true;
    const load = () => void findCookies(url).then((result) => current && setFound(result));
    const timer = setTimeout(load, 200);
    // Logging in happens in another tab, so look again on return.
    window.addEventListener('focus', load);
    return () => {
      current = false;
      clearTimeout(timer);
      window.removeEventListener('focus', load);
    };
  }, [url, refresh]);

  const hasRow = activeFields(request.headers).some((h) => sameName(h.name, 'cookie'));
  return (
    <div class="cookies">
      <label class="toggle">
        <input
          type="checkbox"
          checked={useBrowserCookies}
          onChange={(e) => onChange({ useBrowserCookies: e.currentTarget.checked })}
        />
        Use browser cookies
      </label>
      {!useBrowserCookies ? (
        <p>{hasRow ? 'Sending the Cookie header from the Headers tab.' : 'No cookies are sent. To send your own, add a Cookie header.'}</p>
      ) : (
        <>
          {hasRow && <p class="warn">Your Cookie header is ignored while this is on.</p>}
          {!found ? (
            <p>Enter a URL to see its cookies.</p>
          ) : found.names === null ? (
            <p>Cookies for {found.host} are listed here after the first send, once you allow access.</p>
          ) : found.names.length === 0 ? (
            <p>Your browser has no cookies for {found.host}. If the API needs a login, log in there first.</p>
          ) : (
            <>
              <p>Your browser has these cookies for {found.host}:</p>
              <ul class="code">
                {found.names.map((name, index) => (
                  <li key={index}>{name}</li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}
