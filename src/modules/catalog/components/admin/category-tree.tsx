"use client";

import Link from "next/link";
import { MoveButtons, useQuickAction } from "@/components/admin/fields";
import { StatusPill } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { moveCategoryAction, restoreCategoryAction } from "../../actions";
import type { CategoryNode } from "../../admin-queries";

const PATH = "/admin/service-categories";

/** Categories with their subcategories, in the order of the website. */
export function CategoryTree({ categories }: { categories: CategoryNode[] }) {
  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-white">
      {categories.map((c, i) => (
        <li key={c.id} className="p-4">
          <Row node={c} first={i === 0} last={i === categories.length - 1} />
          {c.children.length > 0 ? (
            <ul aria-label={`Subcategories of ${c.name}`} className="mt-1 divide-y divide-line border-l-2 border-line pl-4">
              {c.children.map((sub, j) => (
                <li key={sub.id}>
                  <Row node={sub} first={j === 0} last={j === c.children.length - 1} />
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Row({ node, first, last }: { node: CategoryNode; first: boolean; last: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <div className="min-w-0 flex-1 basis-52">
        <Link href={`${PATH}/${node.id}`} className="inline-flex min-h-11 items-center font-medium text-forest underline underline-offset-4">
          {node.name}
        </Link>
        <p className="text-small text-charcoal-muted">
          {node.nameBn ? <span lang="bn">{node.nameBn}</span> : "No Bengali name yet"}
          {" · "}
          {node.services === 1 ? "1 service" : `${node.services} services`}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <StatusPill tone={node.active ? "success" : "neutral"}>{node.active ? "Shown" : "Hidden"}</StatusPill>
        <MoveButtons id={node.id} name={node.name} first={first} last={last} action={moveCategoryAction} />
      </div>
    </div>
  );
}

export function RestoreCategory({ id, name }: { id: string; name: string }) {
  const { run, busy } = useQuickAction();
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      aria-label={`Bring back ${name}`}
      onClick={() => run(() => restoreCategoryAction(id), `“${name}” is back, but hidden until you show it.`)}
    >
      Bring back
    </Button>
  );
}
