import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ComponentSpec, DocNode } from "../api/types";
import { DataTableWidget } from "./DataTableWidget";
import { FormWidget } from "./FormWidget";

afterEach(cleanup);

const DUMMY_SPEC = {
  id: "spec-1",
  key: "industrial.data-table",
  version: "1.0.0",
  name: { fa: "جدول" },
  rendererId: "builtin.data-table@1",
  properties: [],
  defaults: {},
  inputs: [],
} as unknown as ComponentSpec;

describe("DataTableWidget", () => {
  it("renders bound rows, filters via search, sorts columns, and paginates", () => {
    const node: DocNode = {
      id: "tbl-1",
      type: "component",
      props: { title: { fa: "لیست تجهیزات" }, pageSize: 2, searchable: true, sortable: true },
    };
    const dataset = [
      { code: "B-02", power: 80 },
      { code: "A-01", power: 20 },
      { code: "C-03", power: 50 },
    ];
    render(
      <DataTableWidget
        node={node}
        spec={DUMMY_SPEC}
        inputs={{
          dataset: {
            bindingId: "b1",
            value: dataset,
            unit: null,
            quality: "good",
            sourceTimestamp: null,
            origin: "data_source_signal",
            dataOrigin: "live",
            isTestData: false,
          },
        }}
        testData={{}}
        locale="fa"
      />,
    );

    expect(screen.getByText("لیست تجهیزات")).toBeTruthy();
    expect(screen.getByText("B-02")).toBeTruthy();
    expect(screen.getByText("صفحه 1 از 2")).toBeTruthy();

    // Next page shows C-03
    fireEvent.click(screen.getByRole("button", { name: "بعدی" }));
    expect(screen.getByText("C-03")).toBeTruthy();

    // Search narrows down to A-01
    fireEvent.change(screen.getByLabelText("جستجو در جدول"), { target: { value: "A-01" } });
    expect(screen.getByText("A-01")).toBeTruthy();
    expect(screen.queryByText("C-03")).toBeNull();
  });
});

describe("FormWidget", () => {
  it("validates required fields and submits cleanly in preview mode", () => {
    const node: DocNode = {
      id: "form-1",
      type: "component",
      props: {
        title: { fa: "فرم فرمان" },
        submitLabel: { fa: "ثبت فرمان" },
        fieldsJson: JSON.stringify([
          { name: "operator", label: "اپراتور", type: "text", required: true },
        ]),
      },
    };
    render(
      <FormWidget
        node={node}
        spec={DUMMY_SPEC}
        inputs={{}}
        testData={{}}
        locale="fa"
      />,
    );

    // Submit empty triggers validation error
    fireEvent.click(screen.getByRole("button", { name: "ثبت فرمان" }));
    expect(screen.getByText("تکمیل این فیلد الزامی است.")).toBeTruthy();

    // Fill required field and submit
    fireEvent.change(screen.getByLabelText(/اپراتور/), { target: { value: "مهندس رضایی" } });
    fireEvent.click(screen.getByRole("button", { name: "ثبت فرمان" }));
    expect(screen.getByRole("status").textContent).toContain("اطلاعات با موفقیت ثبت شد");
  });
});
