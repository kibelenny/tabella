/** Short flags and the long name each stands for. */
export const SHORT: Record<string, string> = {
  X: 'request', H: 'header', d: 'data', F: 'form', G: 'get', I: 'head', u: 'user', b: 'cookie', A: 'user-agent',
  e: 'referer', T: 'upload-file', x: 'proxy', E: 'cert', K: 'config', r: 'range', ':': 'next',
  o: 'output', w: 'write-out', m: 'max-time', c: 'cookie-jar', D: 'dump-header', C: 'continue-at', y: 'speed-time',
  Y: 'speed-limit', z: 'time-cond', U: 'proxy-user', Q: 'quote', P: 'ftp-port', t: 'telnet-option', h: 'help',
  s: 'silent', S: 'show-error', k: 'insecure', L: 'location', i: 'include', v: 'verbose', f: 'fail', g: 'globoff',
  N: 'no-buffer', O: 'remote-name', J: 'remote-header-name', R: 'remote-time', j: 'junk-session-cookies',
  q: 'disable', '#': 'progress-bar', Z: 'parallel', a: 'append', n: 'netrc', p: 'proxytunnel', 0: 'http1.0',
  1: 'tlsv1', 2: 'sslv2', 3: 'sslv3', 4: 'ipv4', 6: 'ipv6',
};

const set = (names: string) => new Set(names.trim().split(/\s+/));

/** Flags followed by a value that the importer uses. */
export const USED_WITH_VALUE = set(`
  request header data data-raw data-ascii data-binary data-urlencode json form form-string user cookie user-agent
  referer url url-query oauth2-bearer range`);

/** Flags that take a value but don't change what the server receives. */
export const IGNORED_WITH_VALUE = set(`
  output write-out max-time connect-timeout cookie-jar dump-header retry retry-delay retry-max-time max-redirs
  limit-rate speed-time speed-limit cacert capath stderr trace trace-ascii keepalive-time output-dir max-filesize
  ciphers tls13-ciphers curves tls-max expect100-timeout happy-eyeballs-timeout-ms parallel-max`);

/** Flags that take a value and do matter, but that a browser can't do. */
export const UNSUPPORTED_WITH_VALUE = set(`
  upload-file proxy proxy-user proxy-header cert cert-type key key-type pass config continue-at time-cond quote
  ftp-port telnet-option resolve connect-to interface unix-socket abstract-unix-socket dns-servers doh-url socks4
  socks4a socks5 socks5-hostname noproxy preproxy aws-sigv4 request-target proto proto-default proto-redir
  local-port netrc-file variable expand-url expand-header expand-data etag-compare etag-save hostpubmd5 crlfile
  pinnedpubkey engine service-name delegation login-options`);

/** Flags without a value that don't change what the server receives. */
export const IGNORED = set(`
  silent show-error insecure location include verbose fail fail-with-body fail-early globoff no-buffer remote-name
  remote-header-name remote-time junk-session-cookies disable progress-bar parallel compressed http1.0 http1.1 http2
  http2-prior-knowledge http3 http3-only tlsv1 tlsv1.0 tlsv1.1 tlsv1.2 tlsv1.3 sslv2 sslv3 ipv4 ipv6 basic
  no-progress-meter create-dirs path-as-is tcp-nodelay tcp-fastopen no-keepalive retry-all-errors retry-connrefused
  ssl-no-revoke styled-output trace-time raw location-trusted post301 post302 post303 remove-on-error`);
