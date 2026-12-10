export type Tokens = {
  words: string[];
  /** Shell variables and substitutions found outside single quotes. They are kept as literal text. */
  expansions: string[];
  /** Text after the end of the command, such as "| jq". */
  rest: string;
};

const ANSI_ESCAPES: Record<string, string> = {
  a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v',
  '\\': '\\', "'": "'", '"': '"', '?': '?',
};

/** Splits a command into words using bash quoting rules. Nothing is expanded or run. */
export function tokenize(input: string): Tokens {
  const words: string[] = [];
  const expansions: string[] = [];
  let word: string | null = null;
  let i = 0;

  const endWord = () => {
    if (word !== null) words.push(word);
    word = null;
  };
  const add = (text: string) => {
    word = (word ?? '') + text;
  };
  const noteExpansion = () => {
    const match = /^(\$\{[^}]*\}|\$[A-Za-z_]\w*|\$\(|`)/.exec(input.slice(i, i + 200));
    if (match) expansions.push(match[0] === '$(' || match[0] === '`' ? 'a command substitution' : match[0]);
  };
  const done = () => {
    endWord();
    return { words, expansions: [...new Set(expansions)], rest: input.slice(i).trim() };
  };

  while (i < input.length) {
    const char = input[i]!;

    if (char === '\\') {
      const newline = /^\\[ \t]*\r?\n/.exec(input.slice(i, i + 100));
      if (newline) {
        // Strictly, spaces after the backslash break the command, but pasted text often has them.
        i += newline[0].length;
      } else {
        add(input[i + 1] ?? '');
        i += 2;
      }
    } else if (char === "'") {
      const end = input.indexOf("'", i + 1);
      if (end < 0) throw new Error("A single quote (') is never closed.");
      add(input.slice(i + 1, end));
      i = end + 1;
    } else if (char === '$' && input[i + 1] === "'") {
      add(readAnsi());
    } else if (char === '"') {
      add(readDouble());
    } else if (/\s/.test(char)) {
      const isNewline = char === '\n';
      endWord();
      i++;
      // A line break ends the command, unless the next line clearly continues it.
      if (isNewline && words.length > 0 && !/^\s*(-|$)/.test(input.slice(i))) return done();
    } else if (word === null && /^([|;>&]|\d>)/.test(input.slice(i, i + 2))) {
      return done();
    } else if (char === ';' && /^;(\s|$)/.test(input.slice(i, i + 2))) {
      return done();
    } else {
      if (char === '$' || char === '`') noteExpansion();
      add(char);
      i++;
    }
  }
  return done();

  function readDouble(): string {
    let out = '';
    i++;
    while (i < input.length) {
      const char = input[i]!;
      if (char === '"') {
        i++;
        return out;
      }
      if (char === '\\' && i + 1 < input.length) {
        const next = input[i + 1]!;
        if (next === '\n') out += '';
        else if ('$`"\\'.includes(next)) out += next;
        else out += char + next;
        i += 2;
        continue;
      }
      if (char === '$' || char === '`') noteExpansion();
      out += char;
      i++;
    }
    throw new Error('A double quote (") is never closed.');
  }

  function readAnsi(): string {
    let out = '';
    i += 2;
    while (i < input.length) {
      const char = input[i]!;
      if (char === "'") {
        i++;
        return out;
      }
      if (char !== '\\') {
        out += char;
        i++;
        continue;
      }
      const rest = input.slice(i + 1, i + 10);
      const hex = /^(?:x([0-9a-f]{1,2})|u([0-9a-f]{1,4})|U([0-9a-f]{1,8}))/i.exec(rest);
      const octal = /^[0-7]{1,3}/.exec(rest);
      if (hex) {
        out += String.fromCodePoint(Math.min(parseInt((hex[1] ?? hex[2] ?? hex[3])!, 16), 0x10ffff));
        i += 1 + hex[0].length;
      } else if (octal) {
        out += String.fromCharCode(parseInt(octal[0], 8) & 0xff);
        i += 1 + octal[0].length;
      } else {
        const next = rest[0] ?? '';
        out += ANSI_ESCAPES[next] ?? `\\${next}`;
        i += 2;
      }
    }
    throw new Error("A $'…' string is never closed.");
  }
}
