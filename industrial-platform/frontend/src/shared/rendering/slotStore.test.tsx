import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DocumentContent } from "../api/types";
import { KPI_SPEC, BINDING_ID } from "../../test/fixtures";
import { DocumentRenderer } from "./DocumentRenderer";

afterEach(cleanup);

function makeAjaxDoc(): DocumentContent {
  return {
    schemaVersion: 1,
    documentType: "page",
    settings: { direction: "rtl" },
    root: {
      id: "root",
      type: "root",
      children: [
        {
          id: "sec-1",
          type: "section",
          children: [
            {
              id: "btn-swap",
              type: "text",
              props: {
                asButton: true,
                text: { fa: "نمایش جزئیات AJAX" },
                action: {
                  type: "swapComponent",
                  targetNodeId: "target-slot",
                  component: {
                    definitionId: KPI_SPEC.id,
                    definitionKey: KPI_SPEC.key,
                    version: KPI_SPEC.version,
                  },
                  title: "کارت جایگزین‌شده",
                  keepAlive: true,
                  showBackButton: true,
                },
              },
            },
            {
              id: "btn-toggle",
              type: "text",
              props: {
                asButton: true,
                text: { fa: "تغییر نمایش بخش" },
                action: {
                  type: "toggleVisibility",
                  targetNodeId: "toggle-box",
                },
              },
            },
            {
              id: "btn-modal",
              type: "text",
              props: {
                asButton: true,
                text: { fa: "باز کردن پاپ‌آپ" },
                action: {
                  type: "openModal",
                  component: {
                    definitionId: KPI_SPEC.id,
                    definitionKey: KPI_SPEC.key,
                    version: KPI_SPEC.version,
                  },
                  title: "پنجره تله‌متری",
                },
              },
            },
            {
              id: "target-slot",
              type: "text",
              props: { text: { fa: "محتوای اولیه اسلات" } },
            },
            {
              id: "toggle-box",
              type: "text",
              props: { text: { fa: "محتوای قابل مخفی‌سازی" } },
            },
          ],
        },
      ],
    },
  };
}

describe("DocumentRenderer AJAX Button Actions & Keep-Alive Slots", () => {
  it("swaps target component in place with Keep-Alive and restores on Back without navigation", () => {
    const onNavigate = vi.fn();
    render(
      <DocumentRenderer
        document={makeAjaxDoc()}
        ctx={{
          components: [KPI_SPEC],
          values: {},
          testDataBindings: {},
          locale: "fa",
          onNavigate,
        }}
      />,
    );

    expect(screen.getByText("محتوای اولیه اسلات")).toBeTruthy();

    // Trigger AJAX swap
    fireEvent.click(screen.getByRole("button", { name: "نمایش جزئیات AJAX" }));
    expect(onNavigate).not.toHaveBeenCalled();

    // Swapped component header & back button appear; original stays mounted (Keep-Alive hidden)
    expect(screen.getAllByText("کارت جایگزین‌شده").length).toBeGreaterThan(0);
    const original = screen.getByText("محتوای اولیه اسلات");
    expect(original.parentElement?.style.display).toBe("none");

    // Click Back to restore original view
    fireEvent.click(screen.getByRole("button", { name: /بازگشت/ }));
    expect(original.parentElement?.style.display).toBe("");
  });

  it("toggles target visibility and opens/closes modal without full-page re-render", () => {
    render(
      <DocumentRenderer
        document={makeAjaxDoc()}
        ctx={{
          components: [KPI_SPEC],
          values: {},
          testDataBindings: {},
          locale: "fa",
        }}
      />,
    );

    // Toggle visibility
    expect(screen.getByText("محتوای قابل مخفی‌سازی")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "تغییر نمایش بخش" }));
    expect(screen.queryByText("محتوای قابل مخفی‌سازی")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "تغییر نمایش بخش" }));
    expect(screen.getByText("محتوای قابل مخفی‌سازی")).toBeTruthy();

    // Open and close Modal
    fireEvent.click(screen.getByRole("button", { name: "باز کردن پاپ‌آپ" }));
    expect(screen.getByRole("dialog", { name: "پنجره تله‌متری" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /بستن/ }));
    expect(screen.queryByRole("dialog", { name: "پنجره تله‌متری" })).toBeNull();
  });

  it("supports multi-level nested AJAX swaps with custom props and step-by-step Back", () => {
    const nestedDoc: DocumentContent = {
      schemaVersion: 1,
      documentType: "page",
      settings: { direction: "rtl" },
      root: {
        id: "root",
        type: "root",
        children: [
          {
            id: "sec-1",
            type: "section",
            children: [
              {
                id: "btn-level-1",
                type: "text",
                props: {
                  asButton: true,
                  text: { fa: "شروع جریان تو در تو" },
                  action: {
                    type: "swapComponent",
                    targetNodeId: "target-slot",
                    swapKind: "button",
                    buttonText: "مرحله دوم",
                    buttonVariant: "primary",
                    title: "اسلات مرحله ۱",
                    keepAlive: true,
                    showBackButton: true,
                    nestedAction: {
                      type: "swapComponent",
                      targetNodeId: "target-slot",
                      swapKind: "component",
                      component: {
                        definitionId: KPI_SPEC.id,
                        definitionKey: KPI_SPEC.key,
                        version: KPI_SPEC.version,
                      },
                      props: { title: { fa: "ویجت سطح دو" } },
                      bindings: { value: { bindingId: BINDING_ID } },
                      title: "اسلات مرحله ۲",
                      keepAlive: true,
                      showBackButton: true,
                    },
                  },
                },
              },
              {
                id: "target-slot",
                type: "text",
                props: { text: { fa: "محتوای اولیه اسلات" } },
              },
            ],
          },
        ],
      },
    };

    render(
      <DocumentRenderer
        document={nestedDoc}
        ctx={{
          components: [KPI_SPEC],
          values: {
            [BINDING_ID]: {
              bindingId: BINDING_ID,
              value: 312.4,
              unit: "kW",
              quality: "good",
              sourceTimestamp: "2026-10-28T08:00:00+00:00",
              isTestData: false,
              origin: "data_source_signal",
              dataOrigin: "live",
            },
          },
          testDataBindings: {},
          locale: "fa",
        }}
      />,
    );

    // Level 0 -> Level 1 (swapped button)
    fireEvent.click(screen.getByRole("button", { name: "شروع جریان تو در تو" }));
    const level2Btn = screen.getByRole("button", { name: "مرحله دوم" });
    expect(level2Btn).toBeTruthy();

    // Level 1 -> Level 2 (swapped component with custom props + live API data binding)
    fireEvent.click(level2Btn);
    expect(screen.getAllByText("اسلات مرحله ۲").length).toBeGreaterThan(0);
    expect(screen.getByText(/312\.4|۳۱۲٫۴/)).toBeTruthy();

    // Back once: Level 2 -> Level 1
    fireEvent.click(screen.getByRole("button", { name: /بازگشت/ }));
    expect(screen.getByRole("button", { name: "مرحله دوم" })).toBeTruthy();

    // Back again: Level 1 -> Level 0 (original slot content restored)
    fireEvent.click(screen.getByRole("button", { name: /بازگشت/ }));
    const original = screen.getByText("محتوای اولیه اسلات");
    expect(original.parentElement?.style.display).toBe("");
  });
});
