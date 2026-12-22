import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "../../../tests/setup/intl";
import { ConfirmDialog, ReasonDialog } from "./alert-dialog";
import { initials } from "./avatar";
import { StatusPill } from "./badge";
import { Button } from "./button";
import { Field } from "./field";
import { Input } from "./input";
import { MoneyInput } from "./money-input";
import { Pagination, pageWindow } from "./pagination";
import { PhoneInput } from "./phone-input";
import { ResponsiveTable } from "./responsive-table";
import { Stepper } from "./stepper";

describe("MoneyInput", () => {
  function Harness({ initial = null as number | null, onChange = (_: number | null) => {} }) {
    const [value, setValue] = React.useState<number | null>(initial);
    return (
      <>
        <MoneyInput
          aria-label="Amount"
          value={value}
          onValueChange={(p) => {
            setValue(p);
            onChange(p);
          }}
        />
        <button type="button" onClick={() => setValue(50_000)}>
          {"reset"}
        </button>
      </>
    );
  }

  it("turns rupees typed with Indian grouping into integer paise", async () => {
    const onChange = vi.fn();
    await renderWithIntl(<Harness onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "1,14,000" } });
    expect(onChange).toHaveBeenLastCalledWith(11_400_000);
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "250.5" } });
    expect(onChange).toHaveBeenLastCalledWith(25_050);
  });

  it("gives null for amounts with more than two decimals or no digits", async () => {
    const onChange = vi.fn();
    await renderWithIntl(<Harness onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "12.345" } });
    expect(onChange).toHaveBeenLastCalledWith(null);
    fireEvent.change(screen.getByLabelText("Amount"), { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("strips letters and regroups the Indian way on blur", async () => {
    await renderWithIntl(<Harness />);
    const input = screen.getByLabelText<HTMLInputElement>("Amount");
    fireEvent.change(input, { target: { value: "Rs 114000" } });
    expect(input.value).toBe("114000");
    fireEvent.blur(input);
    expect(input.value).toBe("1,14,000");
  });

  it("follows a value set from outside", async () => {
    await renderWithIntl(<Harness initial={10_000} />);
    const input = screen.getByLabelText<HTMLInputElement>("Amount");
    expect(input.value).toBe("100");
    fireEvent.click(screen.getByText("reset"));
    expect(input.value).toBe("500");
  });
});

describe("PhoneInput", () => {
  it("normalises a valid Indian mobile and rejects others", async () => {
    const onChange = vi.fn();
    function Harness() {
      const [v, setV] = React.useState("");
      return (
        <PhoneInput
          aria-label="Mobile"
          value={v}
          onValueChange={(raw, norm) => {
            setV(raw);
            onChange(raw, norm);
          }}
        />
      );
    }
    await renderWithIntl(<Harness />);
    const input = screen.getByLabelText("Mobile");
    fireEvent.change(input, { target: { value: "98765 43210" } });
    expect(onChange).toHaveBeenLastCalledWith("98765 43210", "+919876543210");
    fireEvent.change(input, { target: { value: "5876543210" } });
    expect(onChange).toHaveBeenLastCalledWith("5876543210", null);
  });
});

describe("Field", () => {
  it("labels the control and links its help and error", async () => {
    await renderWithIntl(
      <Field label="Guests" help="Adults and children" error="Enter at least 10 guests">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText("Guests");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = input.getAttribute("aria-describedby")?.split(" ") ?? [];
    const texts = describedBy.map((id) => document.getElementById(id)?.textContent);
    expect(texts).toEqual(["Adults and children", "Enter at least 10 guests"]);
  });

  it("marks optional fields in Bengali", async () => {
    await renderWithIntl(
      <Field label="নোট" optional>
        <Input />
      </Field>,
      "bn",
    );
    expect(screen.getByText("(ঐচ্ছিক)")).toBeTruthy();
  });
});

describe("Pagination", () => {
  it("keeps first, last and the pages around the current one", () => {
    expect(pageWindow(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it("renders real links, Western digits in Bengali and marks the current page", async () => {
    await renderWithIntl(<Pagination page={2} totalPages={3} hrefFor={(p) => `?page=${p}`} />, "bn");
    expect(screen.getByRole("navigation", { name: "পেজ" })).toBeTruthy();
    expect(screen.getByText("3-এর মধ্যে পেজ 2")).toBeTruthy();
    const current = screen.getByRole("link", { current: "page" });
    expect(current.textContent).toBe("2");
    expect(screen.getByRole("link", { name: "পরের পেজে যান" }).getAttribute("href")).toBe("?page=3");
  });

  it("renders nothing for a single page", async () => {
    const { container } = await renderWithIntl(<Pagination page={1} totalPages={1} hrefFor={(p) => `?page=${p}`} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("initials", () => {
  it("takes whole grapheme clusters, never half a Bengali letter", () => {
    expect(initials("Sourav Das")).toBe("SD");
    expect(initials("সৌরভ দাস")).toBe("সৌদা");
    expect(initials("  Mitra  ")).toBe("M");
  });
});

describe("StatusPill", () => {
  it("shows a label and an icon, not colour alone", async () => {
    await renderWithIntl(<StatusPill tone="success">{"Paid"}</StatusPill>);
    const pill = screen.getByText("Paid");
    expect(pill.querySelector("svg")).toBeTruthy();
    expect(pill.getAttribute("data-tone")).toBe("success");
  });
});

describe("ResponsiveTable", () => {
  it("renders a captioned table and a card list from the same rows", async () => {
    const rows = [
      { id: "a", name: "Mocktail counter", amount: "₹12,000" },
      { id: "b", name: "Live pasta", amount: "₹18,500" },
    ];
    await renderWithIntl(
      <ResponsiveTable
        caption="Booking items"
        rows={rows}
        rowKey={(r) => r.id}
        columns={[
          { key: "name", header: "Item", cell: (r) => r.name, primary: true },
          { key: "amount", header: "Amount", cell: (r) => r.amount, numeric: true },
        ]}
      />,
    );
    expect(screen.getByRole("table", { name: "Booking items" })).toBeTruthy();
    expect(screen.getAllByText("Live pasta")).toHaveLength(2);
    expect(screen.getByRole("list", { name: "Booking items" }).querySelectorAll("li")).toHaveLength(2);
  });
});

describe("Stepper", () => {
  it("marks the current step and lets people go back to reached steps only", async () => {
    const onStepChange = vi.fn();
    await renderWithIntl(
      <Stepper
        steps={[
          { id: "a", label: "Event" },
          { id: "b", label: "Menu" },
          { id: "c", label: "Review" },
        ]}
        current={1}
        onStepChange={onStepChange}
      />,
    );
    expect(document.querySelector('[aria-current="step"]')?.textContent).toContain("Menu");
    fireEvent.click(screen.getByRole("button", { name: "Event, completed" }));
    expect(onStepChange).toHaveBeenCalledWith(0);
    expect(screen.queryByRole("button", { name: /Review/ })).toBeNull();
  });
});

describe("ConfirmDialog", () => {
  it("waits for the server before closing", async () => {
    let resolve: () => void = () => {};
    const onConfirm = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    await renderWithIntl(<ConfirmDialog title="Send quotation?" confirmLabel="Send" onConfirm={onConfirm} trigger={<Button>{"Open"}</Button>} />);
    fireEvent.click(screen.getByText("Open"));
    const send = await screen.findByRole("button", { name: "Send" });
    fireEvent.click(send);
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(send.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    await act(async () => resolve());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("stays open when the action fails", async () => {
    const onConfirm = vi.fn(() => Promise.reject(new Error("network")));
    await renderWithIntl(<ConfirmDialog title="Void receipt?" onConfirm={onConfirm} destructive trigger={<Button>{"Open"}</Button>} />);
    fireEvent.click(screen.getByText("Open"));
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Confirm" }).getAttribute("aria-busy")).toBeNull());
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });
});

describe("ReasonDialog", () => {
  it("requires a reason and passes it trimmed", async () => {
    const onConfirm = vi.fn(async () => {});
    await renderWithIntl(<ReasonDialog title="Void receipt" confirmLabel="Void" destructive onConfirm={onConfirm} trigger={<Button>{"Open"}</Button>} />);
    fireEvent.click(screen.getByText("Open"));
    fireEvent.click(await screen.findByRole("button", { name: "Void" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Write a reason before you continue.");
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "  Entered twice  " } });
    fireEvent.click(screen.getByRole("button", { name: "Void" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith("Entered twice"));
  });
});
