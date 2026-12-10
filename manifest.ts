/** The test build gets access to the local test server, because Playwright can't click Chrome's permission prompt. */
export function manifest(mode: string) {
  const isTest = mode === 'test';
  return {
    manifest_version: 3,
    name: isTest ? 'mini-postman (test build)' : 'mini-postman',
    version: '0.1.0',
    description: 'Send API requests with your browser cookies and read the JSON that comes back.',
    minimum_chrome_version: '123',
    icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
    action: { default_title: 'Open mini-postman' },
    side_panel: { default_path: 'app.html' },
    devtools_page: 'devtools.html',
    background: { service_worker: 'background.js', type: 'module' },
    permissions: ['cookies', 'declarativeNetRequestWithHostAccess', 'sidePanel', 'storage', 'unlimitedStorage'],
    optional_host_permissions: ['http://*/*', 'https://*/*'],
    ...(isTest && { host_permissions: ['http://localhost/*', 'http://127.0.0.1/*'] }),
  };
}
