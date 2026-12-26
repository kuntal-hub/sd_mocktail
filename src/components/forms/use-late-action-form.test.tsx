import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import type { Result } from "@/core/result";
import { requiredText } from "@/core/validation";
import { renderWithIntl } from "../../../tests/setup/intl";
import { useLateActionForm } from "./use-late-action-form";

const schema = z.object({ name: requiredText(20) });
const refused = { ok: false, error: { code: "VALIDATION", messageKey: "errors.validation", fieldErrors: { name: "validation.required" } } } as unknown as Result<null>;

function Harness({ loadSchema, action }: { loadSchema: () => Promise<typeof schema>; action: () => Promise<Result<null>> }) {
  const { form, submit, errorFor } = useLateActionForm({ loadSchema, defaultValues: { name: "" }, action });
  return (
    <form onSubmit={submit} noValidate>
      <input aria-label="Name" {...form.register("name")} />
      <output data-testid="field-error">{errorFor("name") ?? ""}</output>
      <button type="submit">{"send"}</button>
    </form>
  );
}
const error = () => screen.getByTestId("field-error").textContent;

/** The rules of a public form arrive after the page (D-243). */
describe("useLateActionForm", () => {
  it("fetches the rules when a field is entered, and checks before sending", async () => {
    const loadSchema = vi.fn(async () => schema);
    const action = vi.fn(async () => refused);
    await renderWithIntl(<Harness loadSchema={loadSchema} action={action} />);
    expect(loadSchema).not.toHaveBeenCalled();
    fireEvent.focusIn(screen.getByLabelText("Name"));
    await waitFor(() => expect(loadSchema).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(error()).not.toBe(""));
    expect(action).not.toHaveBeenCalled();
  });

  it("lets the server check when the rules cannot be fetched", async () => {
    const action = vi.fn(async () => refused);
    await renderWithIntl(<Harness loadSchema={() => Promise.reject(new Error("no connection"))} action={action} />);
    fireEvent.click(screen.getByRole("button"));
    await waitFor(() => expect(action).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(error()).not.toBe(""));
  });
});
