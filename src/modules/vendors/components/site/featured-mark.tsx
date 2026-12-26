/** The owner puts this vendor forward (CMP-05). Always said in words. */
export const FeaturedMark = ({ children }: { children: string }) => (
  <span className="mb-1 inline-block rounded-pill border border-gold px-3 py-0.5 text-caption font-medium text-forest">{children}</span>
);