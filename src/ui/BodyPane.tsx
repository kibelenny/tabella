import { useRef } from 'preact/hooks';
import { switchBody, type BodyStash } from '../core/body-switch';
import { formatJson, parseJson } from '../core/json';
import type { Body, BodyType, FormField } from '../core/request';
import { FieldTable } from './FieldTable';

const TYPES: [BodyType, string][] = [
  ['none', 'None'],
  ['json', 'JSON'],
  ['form-data', 'form-data'],
  ['urlencoded', 'urlencoded'],
  ['raw', 'Raw'],
];

function jsonError(text: string): string {
  if (!text.trim()) return '';
  try {
    parseJson(text);
    return '';
  } catch (error) {
    return (error as Error).message;
  }
}

export function BodyPane({ body, onChange }: { body: Body; onChange: (body: Body) => void }) {
  const stash = useRef<BodyStash>({});
  const error = body.type === 'json' ? jsonError(body.text) : '';

  return (
    <div class="body-pane">
      <div class="choices" role="radiogroup" aria-label="Body type">
        {TYPES.map(([type, text]) => (
          <label key={type}>
            <input
              type="radio"
              name="body-type"
              checked={body.type === type}
              onChange={() => onChange(switchBody(body, type, stash.current))}
            />
            {text}
          </label>
        ))}
      </div>
      {(body.type === 'json' || body.type === 'raw') && (
        <textarea
          class="code"
          aria-label="Body"
          aria-invalid={error !== ''}
          spellcheck={false}
          placeholder={body.type === 'json' ? '{ "name": "value" }' : ''}
          value={body.text}
          onInput={(e) => onChange({ type: body.type, text: e.currentTarget.value })}
        />
      )}
      {body.type === 'json' && (
        <div class="body-foot">
          {error && <p class="error">Invalid JSON, but you can still send it. {error}</p>}
          <button
            type="button"
            class="quiet"
            disabled={!body.text.trim() || error !== ''}
            onClick={() => onChange({ type: 'json', text: formatJson(body.text) })}
          >
            Format
          </button>
        </div>
      )}
      {body.type === 'urlencoded' && (
        <FieldTable label="Field" fields={body.fields} create={(f) => f} onChange={(fields) => onChange({ type: 'urlencoded', fields })} />
      )}
      {body.type === 'form-data' && (
        <FieldTable
          label="Field"
          files
          fields={body.fields}
          create={(f): FormField => ({ ...f, kind: 'text' })}
          onChange={(fields) => onChange({ type: 'form-data', fields })}
        />
      )}
    </div>
  );
}
