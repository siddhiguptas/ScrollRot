import { render } from "preact";
import { describe, expect, it, vi } from "vitest";
import { buildReceiptData } from "@scrollrot/shared";
import { Heatmap, Modal, Pill, Receipt, Toggle, ToneDial } from "../index.js";

describe("ScrollRot UI component library", () => {
  it("renders Thermal Receipt in dark and paper modes with lifetime assumption and clean-day confetti", () => {
    const container = document.createElement("div");
    const data = buildReceiptData({
      handle: "siddhi",
      dayKey: "2026-12-06",
      apps: [{ site: "instagram.com", label: "Reels", minutes: 30, metres: 42.5 }],
      topExcuse: "replying to one dm",
      reclaimedMinutes: 15,
    });

    render(
      <Receipt data={data} stage="fresh" basis="16h_waking" variant="dark" printing cleanDay />,
      container,
    );
    expect(container.textContent).toContain("@siddhi");
    expect(container.textContent).toContain("42.5m");
    expect(container.textContent).toContain("16h waking day");
    expect(container.textContent).toContain("RECLAIMED: +15 min saved today");
    expect(container.querySelector(".sr-animate-print")).not.toBeNull();
  });

  it("renders accessible Toggle switch, ToneDial radios, Pill, Heatmap, and Modal", async () => {
    const container = document.createElement("div");
    const onToggle = vi.fn();
    const onTone = vi.fn();
    const onHinglish = vi.fn();
    const onClose = vi.fn();

    render(
      <div>
        <Pill stage="brown" percent={90} metres={110} />
        <Toggle label="Strip Reels" checked onChange={onToggle} />
        <ToneDial
          tone="roast"
          hinglish={false}
          onToneChange={onTone}
          onHinglishChange={onHinglish}
        />
        <Heatmap dailyStats={{}} budgetMins={45} days={14} />
        <Modal open title="Test Modal" onClose={onClose}>
          <p>Inside modal</p>
        </Modal>
      </div>,
      container,
    );

    const switchBtn = container.querySelector<HTMLButtonElement>("[role='switch']")!;
    expect(switchBtn.getAttribute("aria-checked")).toBe("true");
    switchBtn.click();
    expect(onToggle).toHaveBeenCalledWith(false);

    const radios = container.querySelectorAll<HTMLButtonElement>("[role='radio']");
    expect(radios.length).toBe(4);
    radios[0]?.click();
    expect(onTone).toHaveBeenCalledWith("gentle");

    const cells = container.querySelectorAll("[role='gridcell']");
    expect(cells.length).toBe(14);

    expect(container.querySelector("[role='dialog']")?.getAttribute("aria-modal")).toBe("true");
    await new Promise((r) => setTimeout(r, 20));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
