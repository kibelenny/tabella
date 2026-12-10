type Props<T extends string> = {
  label: string;
  tabs: { id: T; text: string; count?: number }[];
  current: T;
  onSelect: (id: T) => void;
};

export function Tabs<T extends string>({ label, tabs, current, onSelect }: Props<T>) {
  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const index = (tabs.findIndex((t) => t.id === current) + step + tabs.length) % tabs.length;
    onSelect(tabs[index]!.id);
    ((e.currentTarget as HTMLElement).children[index] as HTMLElement).focus();
  };
  return (
    <div class="tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map(({ id, text, count }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={id === current}
          tabIndex={id === current ? 0 : -1}
          onClick={() => onSelect(id)}
        >
          {text}
          {count ? <span class="count">{count}</span> : null}
        </button>
      ))}
    </div>
  );
}
