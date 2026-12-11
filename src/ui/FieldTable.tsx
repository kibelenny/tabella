import { field, type Field, type FormField } from '../core/request';

type Props<T extends Field> = {
  label: string;
  fields: T[];
  onChange: (fields: T[]) => void;
  /** Turns a plain row into this table's row type. */
  create: (row: Field) => T;
  files?: boolean;
  suggestions?: string;
};

/** Editable rows, always followed by an empty one. Typing in the empty row adds it. */
export function FieldTable<T extends Field>({ label, fields, onChange, create, files, suggestions }: Props<T>) {
  const rows = [...fields, create(field('', ''))];
  const update = (index: number, change: Partial<FormField>) => {
    const next = [...fields];
    next[index] = { ...rows[index]!, ...change };
    onChange(next);
  };

  return (
    <div class="fields" role="group" aria-label={label}>
      {rows.map((row, index) => {
        const isNew = index === fields.length;
        const form = row as unknown as FormField;
        const title = `${label} ${index + 1}`;
        return (
          <div key={index} class={`field ${row.enabled ? '' : 'off'}`}>
            <input
              type="checkbox"
              aria-label={`Send ${title}`}
              checked={row.enabled}
              disabled={isNew}
              onChange={(e) => update(index, { enabled: e.currentTarget.checked })}
            />
            <input
              type="text"
              class="code"
              aria-label={`${title} name`}
              title={row.name}
              placeholder={isNew ? 'Name' : ''}
              list={suggestions}
              spellcheck={false}
              autocomplete="off"
              value={row.name}
              onInput={(e) => update(index, { name: e.currentTarget.value })}
            />
            {files && form.kind === 'file' ? (
              <label class={`file ${form.file ? '' : 'missing'}`}>
                <input
                  type="file"
                  aria-label={`${title} file`}
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0];
                    if (file) update(index, { file, fileName: file.name, contentType: undefined });
                  }}
                />
                <span>{form.file ? form.file.name : form.fileName ? `Pick ${form.fileName}` : 'Pick a file'}</span>
              </label>
            ) : (
              <input
                type="text"
                class="code"
                aria-label={`${title} value`}
                title={row.value}
                placeholder={isNew ? 'Value' : ''}
                spellcheck={false}
                autocomplete="off"
                value={row.value}
                onInput={(e) => update(index, { value: e.currentTarget.value })}
              />
            )}
            {files && (
              <select
                aria-label={`${title} type`}
                value={form.kind}
                onChange={(e) => update(index, { kind: e.currentTarget.value as FormField['kind'] })}
              >
                <option value="text">Text</option>
                <option value="file">File</option>
              </select>
            )}
            <button
              type="button"
              class="remove"
              aria-label={`Remove ${title}`}
              title="Remove"
              disabled={isNew}
              onClick={() => onChange(fields.filter((_, i) => i !== index))}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
