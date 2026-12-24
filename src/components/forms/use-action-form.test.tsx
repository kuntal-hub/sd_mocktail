import { act, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { Result } from "@/core/result";
import { requiredText } from "@/core/validation";
import { renderWithIntl } from "../../../tests/setup/intl";
import { useActionForm } from "./use-action-form";

const schema = z.object({ name: requiredText(20) });
const ok: Result<null> = { ok: true, data: null };
const conflict = { ok: false, error: { code: "CONFLICT", messageKey: "errors.conflict" } } as Result<null>;

function Harness({ action }: { action: () => Promise<Result<null>> }) {
  const { form, submit, formError, errorFor, saved } = useActionForm({ schema, defaultValues: { name: "Rina" }, action });
  return (
    <form onSubmit={submit} noValidate>
      <input aria-label="Name" {...form.register("name")} />
      <output data-testid="saved">{String(saved)}</output>
      <output data-testid="form-error">{formError ?? ""}</output>
      <output data-testid="field-error">{errorFor("name") ?? ""}</output>
      <button type="submit">{"save"}</button>
    </form>
  );
}

const shown = (id: string) => screen.getByTestId(id).textContent;
const type = (value: string) => fireEvent.change(screen.getByLabelText("Name"), { target: { value } });
const press = () => act(async () => void fireEvent.click(screen.getByRole("button")));

describe("useActionForm", () => {
  it("says saved only for the last attempt, not for an earlier one", async () => {
    const action = vi.fn(async () => ok);
    await renderWithIntl(<Harness action={action} />);
    await press();
    expect(shown("saved")).toBe("true");
    type("");
    await press();
    expect(action).toHaveBeenCalledTimes(1);
    expect(shown("field-error")).not.toBe("");
    expect(shown("saved")).toBe("false");
  });

  it("replaces saved with the server's refusal, and clears that on the next attempt", async () => {
    const action = vi.fn<() => Promise<Result<null>>>().mockResolvedValueOnce(ok).mockResolvedValueOnce(conflict);
    await renderWithIntl(<Harness action={action} />);
    await press();
    await press();
    expect([shown("saved"), shown("form-error") !== ""]).toEqual(["false", true]);
    type("");
    await press();
    expect(shown("form-error")).toBe("");
  });
});
