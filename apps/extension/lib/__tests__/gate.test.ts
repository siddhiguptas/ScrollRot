import { describe, expect, it, vi } from "vitest";
import { FRICTION_MODAL_HOST_ID, openFrictionModal } from "../frictionModal.js";
import {
  BOREDOM_TAX_DURATION_MS,
  BoredomTaxTimer,
  STRICT_DISABLE_COOLDOWN_MS,
  VisibleCooldownTracker,
  createMicroChallenge,
  getBreathingPhaseLabel,
  getIntentBudgetMins,
  summarizeHallOfExcuses,
  validateExcuseText,
  verifyMicroChallengeAnswer,
} from "../gate.js";

describe("validateExcuseText (Gate 1)", () => {
  it("accepts real sentences in English and Hinglish/Unicode", () => {
    expect(validateExcuseText("Reply to Riya's DM about Friday").ok).toBe(true);
    expect(validateExcuseText("Riya ko message bhejna hai abhi").ok).toBe(true);
    expect(validateExcuseText("दोस्तों को मैसेज भेजना है").ok).toBe(true);
  });

  it("rejects short text, too few words, repeated chars, repeated words, and keyboard mash", () => {
    expect(validateExcuseText("hi").reasonCode).toBe("too_short");
    expect(validateExcuseText("checking dms").reasonCode).toBe("too_few_words");
    expect(validateExcuseText("aaaaaaaaaaaa").reasonCode).toBe("repeated_chars");
    expect(validateExcuseText("reel reel reel").reasonCode).toBe("repeated_words");
    expect(validateExcuseText("asdf qwer zxcv").reasonCode).toBe("keyboard_mash");
    expect(validateExcuseText("fghjkl mno pqr").reasonCode).toBe("keyboard_mash");

    // Escalated level 2 requires 5 words
    expect(validateExcuseText("reply to quick dm", 5).reasonCode).toBe("too_few_words");
    expect(validateExcuseText("reply to one quick dm from riya", 5).ok).toBe(true);
  });

  it("enforces per-intent budgets (just bored = 3m)", () => {
    expect(getIntentBudgetMins("bored")).toBe(3);
    expect(getIntentBudgetMins("bored", true)).toBe(3);
    expect(getIntentBudgetMins("tutorial", false)).toBe(10);
    expect(getIntentBudgetMins("tutorial", true)).toBe(5);
  });
});

describe("Cognitive Micro-Challenges (Gate 2)", () => {
  it("verifies mental math, DSA flashcards, and 90%+ typing accuracy with elapsed guard", () => {
    const math = createMicroChallenge("math", 0);
    expect(verifyMicroChallengeAnswer(math, "111", 500).ok).toBe(false); // too fast
    expect(verifyMicroChallengeAnswer(math, "111", 2000).ok).toBe(true);
    expect(verifyMicroChallengeAnswer(math, "999", 2000).ok).toBe(false);

    const dsa = createMicroChallenge("dsa", 0);
    expect(verifyMicroChallengeAnswer(dsa, "O(n^2)", 1500).ok).toBe(true);
    expect(verifyMicroChallengeAnswer(dsa, "O(n²)", 1500).ok).toBe(true);

    const typing = createMicroChallenge("typing", 0);
    expect(verifyMicroChallengeAnswer(typing, typing.expectedAnswer, 3000).ok).toBe(true);
    expect(verifyMicroChallengeAnswer(typing, "wrong sentence", 3000).ok).toBe(false);
  });
});

describe("Boredom Tax & Strict Cooldown", () => {
  it("resets Boredom Tax when released or tab hidden, and completes at 15s", () => {
    const timer = new BoredomTaxTimer(BOREDOM_TAX_DURATION_MS);
    expect(timer.step(5000, true, true).progressPercent).toBe(33);
    // Switching tab resets
    expect(timer.step(1000, true, false)).toEqual({
      heldMs: 0,
      progressPercent: 0,
      completed: false,
      wasReset: true,
    });
    // Releasing resets
    timer.step(4000, true, true);
    expect(timer.step(100, false, true).wasReset).toBe(true);

    expect(timer.step(15000, true, true).completed).toBe(true);
    expect(getBreathingPhaseLabel(2000)).toContain("Inhale");
    expect(getBreathingPhaseLabel(5000)).toContain("Hold");
    expect(getBreathingPhaseLabel(10000)).toContain("Exhale");
  });

  it("counts strict-mode 60s cooldown only while tab is visible", () => {
    const tracker = new VisibleCooldownTracker(STRICT_DISABLE_COOLDOWN_MS);
    expect(tracker.tick(30_000, false)).toEqual({ remainingSeconds: 60, unlocked: false });
    expect(tracker.tick(35_000, true)).toEqual({ remainingSeconds: 25, unlocked: false });
    expect(tracker.tick(25_000, true)).toEqual({ remainingSeconds: 0, unlocked: true });
  });
});

describe("summarizeHallOfExcuses (Weekly Mirror)", () => {
  it("formats timestamped mirror lines and detects late-night bored patterns", () => {
    // Tuesday 2026-12-01 02:14 UTC & Wednesday 2026-12-02 23:30 UTC
    const now = Date.UTC(2026, 11, 6, 12, 0, 0);
    const tuesdayLate = Date.UTC(2026, 11, 1, 2, 14, 0);
    const wedLate = Date.UTC(2026, 11, 2, 23, 30, 0);
    const oldEntry = now - 10 * 24 * 60 * 60 * 1000;

    const summary = summarizeHallOfExcuses(
      [
        {
          id: "e1",
          ts: tuesdayLate,
          site: "instagram.com",
          text: "just checking one meme my friend sent",
          mission: "just checking one meme my friend sent",
          intentTag: "bored",
          grantedMins: 3,
        },
        {
          id: "e2",
          ts: wedLate,
          site: "instagram.com",
          text: "bored before going to sleep",
          mission: "bored before going to sleep",
          intentTag: "bored",
          grantedMins: 3,
        },
        {
          id: "e-old",
          ts: oldEntry,
          site: "youtube.com",
          text: "last week entry",
          mission: "last week entry",
        },
      ],
      now,
      "UTC",
    );

    expect(summary.totalEntries).toBe(2);
    expect(summary.totalMinutesGranted).toBe(6);
    expect(summary.mirrorLines[1]).toBe("Tuesday 2:14 AM: 'just checking one meme my friend sent'");
    expect(summary.insightLine).toContain("after 11 PM when 'bored'");
  });
});

describe("openFrictionModal (Shadow DOM + Accessibility)", () => {
  it("renders accessible dialog with px-only Shadow DOM, Replace swaps, and Gate 1 unlock", () => {
    document.body.innerHTML = "";
    const onUnlock = vi.fn();
    const onSaveLater = vi.fn();

    const modal = openFrictionModal(document, {
      site: "instagram.com",
      defaultGate: "excuse",
      frictionLevel: 1,
      promptHint: "Tell me your mission",
      topGoal: "Ship ScrollRot",
      onUnlock,
      onCloseTab: vi.fn(),
      onSaveLater,
    });

    const host = document.getElementById(FRICTION_MODAL_HOST_ID);
    expect(host).not.toBeNull();
    const shadow = host!.shadowRoot!;
    const dialog = shadow.querySelector("[role='dialog']");
    expect(dialog?.getAttribute("aria-modal")).toBe("true");
    expect(shadow.querySelector("style")?.textContent).not.toMatch(/\b\d+rem\b/);

    // Save to Later swap works
    const swapBtns = Array.from(shadow.querySelectorAll<HTMLButtonElement>(".sr-swap-btn"));
    expect(swapBtns.some((b) => b.textContent?.includes("Ship ScrollRot"))).toBe(true);
    swapBtns[0]?.click();
    expect(onSaveLater).toHaveBeenCalledTimes(1);

    // Invalid excuse rejected; valid excuse unlocks & passes payload
    const textarea = shadow.querySelector("textarea")!;
    const unlockBtn = shadow.querySelectorAll<HTMLButtonElement>(".sr-actions button")[1]!;

    textarea.value = "aaaa";
    unlockBtn.click();
    expect(onUnlock).not.toHaveBeenCalled();

    textarea.value = "replying to riya about dinner tonight";
    unlockBtn.click();
    expect(onUnlock).toHaveBeenCalledWith(
      expect.objectContaining({
        gateUsed: "excuse",
        excuseText: "replying to riya about dinner tonight",
      }),
    );
    expect(document.getElementById(FRICTION_MODAL_HOST_ID)).toBeNull();

    modal.close();
  });

  it("provides accessible guided-breath control in Boredom Tax gate", () => {
    document.body.innerHTML = "";
    const modal = openFrictionModal(document, {
      site: "tiktok.com",
      defaultGate: "boredom",
      frictionLevel: 1,
      promptHint: "15s reset",
      onUnlock: vi.fn(),
      onCloseTab: vi.fn(),
      onSaveLater: vi.fn(),
    });

    const shadow = document.getElementById(FRICTION_MODAL_HOST_ID)!.shadowRoot!;
    expect(shadow.textContent).toContain("Accessible: 15s guided breath");
    modal.close();
  });
});
