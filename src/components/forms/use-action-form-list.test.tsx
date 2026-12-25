import { act, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { z } from "zod";
import type { Result } from "@/core/result";
import { renderWithIntl } from "../../../tests/setup/intl";
import { useActionForm } from "./use-action-form";

/** A rule about the whole list, like "the shares must total 100%". */
const schema = z
  .object({ rows: z.array(z.object({ n: z.string() })) })
  .refine((v) => v.rows.some((r) => r.n !== ""), { message: "validation.required", path: ["rows"] });

function Harness({ action }: { action: () => Promise<Result<null>> }) {
  const { form, submit, errorFor } = useActionForm({ schema, defaultValues: { rows: [{ n: "" }, { n: "" }] }, action });
  return (
    <form onSubmit={submit} noValidate>
      <input aria-label="First" {...form.register("rows.0.n")} />
      <input aria-label="Second" {...form.register("rows.1.n")} />
      <output data-testid="list-error">{errorFor("rows") ?? ""}</output>
      <button type="submit">{"save"}</button>
    </form>
  );
}

it("shows an error that belongs to a whole list, and takes it away once the list is right", async () => {
  const action = vi.fn(async (): Promise<Result<null>> => ({ ok: true, data: null }));
  await renderWithIntl(<Harness action={action} />);
  const press = () => act(async () => void fireEvent.click(screen.getByRole("button")));
  await press();
  expect(action).not.toHaveBeenCalled();
  expect(screen.getByTestId("list-error").textContent).not.toBe("");
  await act(async () => void fireEvent.change(screen.getByLabelText("Second"), { target: { value: "5" } }));
  await press();
  expect(screen.getByTestId("list-error").textContent).toBe("");
  expect(action).toHaveBeenCalledTimes(1);
});
