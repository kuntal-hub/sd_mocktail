/** A menu as text: sections with one line for each place. For the preview, shared menus and package pages. */
export function MenuText({ sections, or, className }: { sections: { title: string; places: string[][] }[]; or: string; className?: string }) {
  return (
    <div className={className ?? "flex flex-col gap-8 pb-4"}>
      {sections.map((s, i) => (
        <section key={i}>
          <h3 className="font-display text-h4 text-forest">{s.title}</h3>
          <ul className="mt-3 flex flex-col gap-2">
            {s.places.map((dishes, j) => (
              <li key={j}>
                {dishes.map((dish, k) => (
                  <span key={dish}>
                    {k > 0 ? <span className="mx-2 text-small text-charcoal-muted">{or}</span> : null}
                    {dish}
                  </span>
                ))}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
