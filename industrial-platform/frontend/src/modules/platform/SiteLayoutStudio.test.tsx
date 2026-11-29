import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http } from "../../shared/api/http";
import type { Project } from "../../shared/api/types";
import { SiteLayoutStudio } from "./SiteLayoutStudio";

const mockProject: Project = {
  id: "proj-theme-1",
  slug: "theme-test",
  name: "پروژه تست تم",
};

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(http, "get").mockResolvedValue({
    data: { items: [] },
    status: 200,
    etag: null,
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("SiteLayoutStudio (3-pane theme builder parity with Editor)", () => {
  it("supports top bar Undo/Redo, Reset to saved state, Save, and collapsible History drawer", () => {
    render(<SiteLayoutStudio project={mockProject} />);

    const saveBtn = screen.getByRole("button", { name: "ذخیره" }) as HTMLButtonElement;
    const resetBtn = screen.getByRole("button", { name: /Reset/i }) as HTMLButtonElement;
    const undoBtn = screen.getByRole("button", { name: "واگرد" }) as HTMLButtonElement;
    const redoBtn = screen.getByRole("button", { name: "ازنو" }) as HTMLButtonElement;

    // Initially clean (no unsaved changes)
    expect(saveBtn.disabled).toBe(true);
    expect(resetBtn.disabled).toBe(true);
    expect(undoBtn.disabled).toBe(true);
    expect(screen.getByText("Saved layout")).toBeTruthy();

    // Switch to Blocks tab and add a menu item
    fireEvent.click(screen.getByRole("tab", { name: "Blocks" }));
    fireEvent.click(screen.getByText("آیتم منوی جدید (Menu Item)"));

    // Dirty state enabled
    expect(saveBtn.disabled).toBe(false);
    expect(resetBtn.disabled).toBe(false);
    expect(undoBtn.disabled).toBe(false);
    expect(screen.getByText("ذخیره نشده")).toBeTruthy();

    // Undo and Redo work
    fireEvent.click(undoBtn);
    expect(redoBtn.disabled).toBe(false);
    fireEvent.click(redoBtn);
    expect(saveBtn.disabled).toBe(false);

    // Reset reverts unsaved changes
    fireEvent.click(resetBtn);
    expect(saveBtn.disabled).toBe(true);
    expect(screen.getByText("Saved layout")).toBeTruthy();

    // Make a style change and Save to record history
    fireEvent.click(screen.getByRole("tab", { name: "Style" }));
    fireEvent.click(screen.getByRole("button", { name: "سبز انرژی و پایدار" }));
    expect(saveBtn.disabled).toBe(false);
    fireEvent.click(saveBtn);
    expect(saveBtn.disabled).toBe(true);

    // Open and collapse History drawer via toggle button
    const historyBtn = screen.getByRole("button", { name: /تاریخچه نسخه‌ها/ });
    expect(historyBtn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(historyBtn);
    expect(screen.getByRole("dialog", { name: /تاریخچه نسخه‌های قالب و تم/ })).toBeTruthy();
    expect(screen.getByText(/نسخهٔ 1/)).toBeTruthy();

    // Click toggle button again to collapse/hide
    fireEvent.click(historyBtn);
    expect(screen.queryByRole("dialog", { name: /تاریخچه نسخه‌های قالب و تم/ })).toBeNull();
  });

  it("switches right inspector between component detail and Style for selected layers", () => {
    render(<SiteLayoutStudio project={mockProject} />);

    // Select Header Logo slot from Layers tree
    fireEvent.click(screen.getByText("لوگو و نام برند"));
    expect(screen.getByText(/Changes this block only/)).toBeTruthy();
    expect(screen.getByText("محتوای لوگو و برند صنعتی")).toBeTruthy();

    // Toggle to Style tab on right inspector
    fireEvent.click(screen.getByRole("tab", { name: "Style" }));
    expect(screen.getByText("ابعاد و چیدمان لوگو (LOGO STYLE)")).toBeTruthy();
  });
});
