export function Benefits({ items, locked = false }: { items: string[]; locked?: boolean }) {
  if (items.length === 0) return <p className="text-base text-muted">Benefits to be announced.</p>;
  return (
    <ul className={`flex flex-col gap-2 text-base ${locked ? "text-muted" : "text-body"}`}>
      {items.map((item) => (
        <li key={item} className="flex gap-3">
          <span aria-hidden="true">{locked ? "○" : "●"}</span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
