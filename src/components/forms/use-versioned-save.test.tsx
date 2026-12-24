import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Result } from "@/core/result";
import { useVersionedSave } from "./use-versioned-save";

const saved: Result<null> = { ok: true, data: null };
const refused = { ok: false, error: { code: "CONFLICT", messageKey: "errors.conflict" } } as Result<null>;

function setup(version: number) {
  const sent: number[] = [];
  const hook = renderHook((props: { version: number }) => useVersionedSave(props.version), { initialProps: { version } });
  const save = (result = saved) =>
    act(async () => {
      await hook.result.current(async (v) => {
        sent.push(v);
        return result;
      });
    });
  return { sent, save, refresh: (v: number) => hook.rerender({ version: v }) };
}

describe("useVersionedSave (IMP-15)", () => {
  it("saves twice in a row before the page has caught up", async () => {
    const { sent, save } = setup(4);
    await save();
    await save();
    expect(sent).toEqual([4, 5]);
  });

  it("takes the page's version once that is newer, for example after an address was saved", async () => {
    const { sent, save, refresh } = setup(4);
    await save();
    refresh(8);
    await save();
    expect(sent).toEqual([4, 8]);
  });

  it("does not count a refused save, so a real conflict stays a conflict", async () => {
    const { sent, save } = setup(4);
    await save(refused);
    await save();
    expect(sent).toEqual([4, 4]);
  });
});
