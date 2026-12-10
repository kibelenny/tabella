import { useEffect, useState } from 'preact/hooks';

export function CopyButton({ label, text }: { label: string; text: () => string }) {
  const [result, setResult] = useState('');
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(''), 1500);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = () =>
    navigator.clipboard.writeText(text()).then(
      () => setResult('Copied'),
      () => setResult('Copy failed'),
    );
  return (
    <button type="button" class="quiet" onClick={copy}>
      <span aria-live="polite">{result || label}</span>
    </button>
  );
}
