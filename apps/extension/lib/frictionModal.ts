import type { FrictionType, IntentTag } from "@scrollrot/shared";
import {
  BOREDOM_TAX_DURATION_MS,
  BoredomTaxTimer,
  INTENT_TAG_BUDGETS,
  createMicroChallenge,
  getBreathingPhaseLabel,
  getIntentBudgetMins,
  getReplaceAlternatives,
  validateExcuseText,
  verifyMicroChallengeAnswer,
  type MicroChallengeKind,
} from "./gate.js";

export const FRICTION_MODAL_HOST_ID = "scrollrot-friction-modal";

export interface FrictionModalUnlockPayload {
  gateUsed: FrictionType;
  intentTag: IntentTag;
  grantedMins: number;
  excuseText?: string;
}

export interface OpenFrictionModalOptions {
  site: string;
  defaultGate: FrictionType;
  frictionLevel: 1 | 2 | 3;
  promptHint: string;
  topGoal?: string;
  onUnlock: (payload: FrictionModalUnlockPayload) => void;
  onCloseTab: () => void;
  onSaveLater: () => void;
  onCancel?: () => void;
}

const MODAL_CSS = `
  :host {
    all: initial;
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    background: rgba(17, 17, 17, 0.78);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    color: #FAF9F6;
    font-size: 13px;
    line-height: 18px;
  }

  .sr-dialog {
    box-sizing: border-box;
    width: 100%;
    max-width: 480px;
    max-height: 92vh;
    overflow-y: auto;
    background: #111111;
    color: #FAF9F6;
    border: 2px solid #FAF9F6;
    border-radius: 8px;
    box-shadow: 6px 6px 0px #000000;
    padding: 20px;
  }

  .sr-eyebrow {
    font-size: 11px;
    line-height: 16px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: #A1A1AA;
    margin: 0 0 6px 0;
  }

  .sr-title {
    font-size: 18px;
    line-height: 24px;
    font-weight: 700;
    margin: 0 0 6px 0;
  }

  .sr-hint {
    font-size: 12px;
    line-height: 18px;
    color: #D4D4D8;
    margin: 0 0 14px 0;
  }

  .sr-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 12px;
  }

  .sr-tag-btn {
    padding: 6px 10px;
    font-family: inherit;
    font-size: 11px;
    line-height: 14px;
    border-radius: 6px;
    border: 1px solid #52525B;
    background: #18181B;
    color: #FAF9F6;
    cursor: pointer;
  }

  .sr-tag-btn[aria-pressed="true"] {
    background: #FAF9F6;
    color: #111111;
    border-color: #FAF9F6;
    font-weight: 700;
  }

  .sr-input {
    box-sizing: border-box;
    width: 100%;
    padding: 10px 12px;
    font-family: inherit;
    font-size: 13px;
    line-height: 18px;
    background: #18181B;
    color: #FAF9F6;
    border: 2px solid #52525B;
    border-radius: 6px;
    resize: vertical;
  }

  .sr-input:focus-visible,
  .sr-btn:focus-visible,
  .sr-tag-btn:focus-visible {
    outline: 2px solid #FF3B30;
    outline-offset: 2px;
  }

  .sr-status {
    min-height: 18px;
    margin: 8px 0 10px 0;
    font-size: 12px;
    line-height: 16px;
    color: #FCA5A5;
  }

  .sr-status[data-ok="true"] {
    color: #86EFAC;
  }

  .sr-boredom-box {
    background: #09090B;
    border: 2px solid #3F3F46;
    border-radius: 8px;
    padding: 14px;
    margin-bottom: 12px;
  }

  .sr-progress-track {
    width: 100%;
    height: 10px;
    background: #27272A;
    border-radius: 999px;
    overflow: hidden;
    margin: 10px 0;
  }

  .sr-progress-fill {
    height: 100%;
    width: 0%;
    background: #22C55E;
    transition: width 80ms linear;
  }

  .sr-swaps {
    margin: 14px 0;
    padding-top: 12px;
    border-top: 1px dashed #3F3F46;
  }

  .sr-swaps-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-top: 8px;
  }

  .sr-swap-btn {
    box-sizing: border-box;
    text-align: left;
    padding: 8px 10px;
    font-family: inherit;
    font-size: 11px;
    line-height: 15px;
    background: #18181B;
    color: #FAF9F6;
    border: 1px solid #3F3F46;
    border-radius: 6px;
    cursor: pointer;
  }

  .sr-actions {
    display: flex;
    gap: 10px;
    margin-top: 14px;
  }

  .sr-btn {
    box-sizing: border-box;
    flex: 1;
    padding: 10px 14px;
    font-family: inherit;
    font-size: 12px;
    line-height: 16px;
    font-weight: 700;
    border-radius: 6px;
    cursor: pointer;
    border: 2px solid #FAF9F6;
  }

  .sr-btn-primary {
    background: #FF3B30;
    color: #FFFFFF;
  }

  .sr-btn-secondary {
    background: #18181B;
    color: #FAF9F6;
  }

  @media (prefers-reduced-motion: reduce) {
    .sr-progress-fill {
      transition: none;
    }
  }
`;

const PLACEHOLDERS = [
  "e.g. reply to Riya's DM",
  "e.g. check one design reference",
  "e.g. bored and I know it",
] as const;

function getFocusableElements(root: ShadowRoot): HTMLElement[] {
  const candidates = root.querySelectorAll<HTMLElement>(
    "button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])",
  );
  return Array.from(candidates);
}

export function openFrictionModal(
  doc: Document,
  options: OpenFrictionModalOptions,
): { close: () => void } {
  doc.getElementById(FRICTION_MODAL_HOST_ID)?.remove();

  const previousFocused = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;

  const host = doc.createElement("div");
  host.id = FRICTION_MODAL_HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });

  const style = doc.createElement("style");
  style.textContent = MODAL_CSS;

  const dialog = doc.createElement("section");
  dialog.className = "sr-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", "sr-gate-title");
  dialog.setAttribute("aria-describedby", "sr-gate-hint");

  const eyebrow = doc.createElement("p");
  eyebrow.className = "sr-eyebrow";
  eyebrow.textContent = `Quick Focus Check · Step ${options.frictionLevel}/3`;

  const title = doc.createElement("h2");
  title.id = "sr-gate-title";
  title.className = "sr-title";

  const hint = doc.createElement("p");
  hint.id = "sr-gate-hint";
  hint.className = "sr-hint";
  hint.textContent = options.promptHint;

  const gateContent = doc.createElement("div");

  const statusEl = doc.createElement("p");
  statusEl.className = "sr-status";
  statusEl.setAttribute("role", "status");
  statusEl.setAttribute("aria-live", "polite");

  // "Replace, don't just remove" alternatives
  const swapsSection = doc.createElement("div");
  swapsSection.className = "sr-swaps";
  const swapsLabel = doc.createElement("span");
  swapsLabel.className = "sr-eyebrow";
  swapsLabel.textContent = "Try something better instead";
  const swapsGrid = doc.createElement("div");
  swapsGrid.className = "sr-swaps-grid";

  for (const swap of getReplaceAlternatives(options.topGoal)) {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "sr-swap-btn";
    btn.textContent = swap.title;
    btn.title = swap.description;
    btn.addEventListener("click", () => {
      if (swap.id === "later") {
        options.onSaveLater();
        statusEl.setAttribute("data-ok", "true");
        statusEl.textContent = "Saved to your local Later list. Ready to close tab.";
      } else {
        statusEl.setAttribute("data-ok", "true");
        statusEl.textContent = swap.description;
      }
    });
    swapsGrid.appendChild(btn);
  }
  swapsSection.append(swapsLabel, swapsGrid);

  const actions = doc.createElement("div");
  actions.className = "sr-actions";

  const closeTabBtn = doc.createElement("button");
  closeTabBtn.type = "button";
  closeTabBtn.className = "sr-btn sr-btn-primary";
  closeTabBtn.textContent = "Close tab";

  const unlockBtn = doc.createElement("button");
  unlockBtn.type = "button";
  unlockBtn.className = "sr-btn sr-btn-secondary";
  unlockBtn.textContent = "Give me 5 more";

  actions.append(closeTabBtn, unlockBtn);
  dialog.append(eyebrow, title, hint, gateContent, statusEl, swapsSection, actions);
  shadow.append(style, dialog);

  let selectedIntent: IntentTag = "other";
  let cleanupGateListeners: (() => void) | null = null;
  const activeGate: FrictionType =
    options.frictionLevel === 3 && options.defaultGate === "excuse"
      ? "boredom"
      : options.defaultGate;

  const cleanup = () => {
    cleanupGateListeners?.();
    doc.removeEventListener("keydown", onModalKeyDown, { capture: true });
    host.remove();
    previousFocused?.focus?.();
  };

  const completeUnlock = (excuseText?: string) => {
    const grantedMins = getIntentBudgetMins(selectedIntent, true);
    cleanup();
    options.onUnlock({
      gateUsed: activeGate,
      intentTag: selectedIntent,
      grantedMins,
      ...(excuseText ? { excuseText } : {}),
    });
  };

  closeTabBtn.addEventListener("click", () => {
    cleanup();
    options.onCloseTab();
  });

  if (activeGate === "excuse") {
    const minWords = options.frictionLevel >= 2 ? 5 : 3;
    title.textContent = "What's the mission?";

    const tagsRow = doc.createElement("div");
    tagsRow.className = "sr-tags";
    tagsRow.setAttribute("role", "group");
    tagsRow.setAttribute("aria-label", "Intent category");

    const tagButtons: HTMLButtonElement[] = [];
    for (const spec of INTENT_TAG_BUDGETS) {
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "sr-tag-btn";
      btn.textContent = `${spec.label} (${Math.min(5, spec.budgetMins)}m)`;
      btn.setAttribute("aria-pressed", String(spec.tag === selectedIntent));
      btn.addEventListener("click", () => {
        selectedIntent = spec.tag;
        for (const b of tagButtons) {
          b.setAttribute("aria-pressed", String(b === btn));
        }
        unlockBtn.textContent = `Give me ${getIntentBudgetMins(selectedIntent, true)} more`;
      });
      tagButtons.push(btn);
      tagsRow.appendChild(btn);
    }

    const textarea = doc.createElement("textarea");
    textarea.className = "sr-input";
    textarea.rows = 2;
    textarea.placeholder = PLACEHOLDERS[options.frictionLevel % PLACEHOLDERS.length]!;
    textarea.setAttribute("aria-label", "Explain your mission in at least 3 words");

    gateContent.append(tagsRow, textarea);

    unlockBtn.addEventListener("click", () => {
      const res = validateExcuseText(textarea.value, minWords);
      if (!res.ok) {
        statusEl.setAttribute("data-ok", "false");
        statusEl.textContent = res.rejectionCopy ?? "Please write a real mission.";
        textarea.focus();
        return;
      }
      completeUnlock(res.normalized);
    });
  } else if (activeGate === "challenge") {
    title.textContent = "Cognitive Micro-Challenge";
    const kinds: MicroChallengeKind[] = ["math", "dsa", "typing"];
    const kind = kinds[options.frictionLevel % kinds.length]!;
    const challenge = createMicroChallenge(kind, Date.now());
    const openedAtMs = Date.now();

    const q = doc.createElement("p");
    q.textContent = challenge.prompt;
    q.style.fontWeight = "700";
    q.style.margin = "0 0 10px 0";
    gateContent.appendChild(q);

    let chosenAnswer = "";
    const input = doc.createElement("input");
    input.type = "text";
    input.className = "sr-input";
    input.setAttribute("aria-label", "Challenge answer");

    if (challenge.choices && challenge.choices.length > 0) {
      const choicesRow = doc.createElement("div");
      choicesRow.className = "sr-tags";
      const btns: HTMLButtonElement[] = [];
      for (const choice of challenge.choices) {
        const b = doc.createElement("button");
        b.type = "button";
        b.className = "sr-tag-btn";
        b.textContent = choice;
        b.setAttribute("aria-pressed", "false");
        b.addEventListener("click", () => {
          chosenAnswer = choice;
          for (const other of btns) {
            other.setAttribute("aria-pressed", String(other === b));
          }
        });
        btns.push(b);
        choicesRow.appendChild(b);
      }
      gateContent.appendChild(choicesRow);
    } else {
      input.placeholder =
        kind === "typing" ? "Type the exact sentence above..." : "Type your answer";
      gateContent.appendChild(input);
    }

    unlockBtn.addEventListener("click", () => {
      const answer = challenge.choices ? chosenAnswer : input.value;
      const check = verifyMicroChallengeAnswer(challenge, answer, Date.now() - openedAtMs);
      if (!check.ok) {
        statusEl.setAttribute("data-ok", "false");
        statusEl.textContent = check.feedback;
        return;
      }
      completeUnlock();
    });
  } else {
    // Gate 3: Boredom Tax (15s Spacebar hold OR accessible pointer-hold / guided breathing)
    title.textContent = "Boredom Tax (15 seconds)";
    const taxTimer = new BoredomTaxTimer(BOREDOM_TAX_DURATION_MS);

    const box = doc.createElement("div");
    box.className = "sr-boredom-box";

    const instr = doc.createElement("p");
    instr.style.margin = "0 0 8px 0";
    instr.textContent =
      "Hold Spacebar for 15 seconds with this tab visible (releasing resets). Accessible alternatives below:";

    const track = doc.createElement("div");
    track.className = "sr-progress-track";
    const fill = doc.createElement("div");
    fill.className = "sr-progress-fill";
    track.appendChild(fill);

    const altRow = doc.createElement("div");
    altRow.className = "sr-tags";

    const pointerHoldBtn = doc.createElement("button");
    pointerHoldBtn.type = "button";
    pointerHoldBtn.className = "sr-tag-btn";
    pointerHoldBtn.textContent = "Hold with mouse / touch (15s)";

    const breatheBtn = doc.createElement("button");
    breatheBtn.type = "button";
    breatheBtn.className = "sr-tag-btn";
    breatheBtn.textContent = "Accessible: 15s guided breath (1 click)";

    altRow.append(pointerHoldBtn, breatheBtn);
    box.append(instr, track, altRow);
    gateContent.appendChild(box);

    unlockBtn.disabled = true;
    unlockBtn.textContent = "Complete 15s tax to unlock";

    let keyHeld = false;
    let pointerHeld = false;
    let breathingActive = false;
    let lastTick = Date.now();

    const interval = window.setInterval(() => {
      const now = Date.now();
      const delta = now - lastTick;
      lastTick = now;

      const visible = doc.visibilityState === "visible";
      const active = keyHeld || pointerHeld || breathingActive;
      const step = taxTimer.step(delta, active, visible);

      fill.style.width = `${step.progressPercent}%`;
      if (breathingActive && !step.completed && visible) {
        statusEl.setAttribute("data-ok", "true");
        statusEl.textContent = getBreathingPhaseLabel(step.heldMs);
      } else if (step.wasReset) {
        breathingActive = false;
        statusEl.setAttribute("data-ok", "false");
        statusEl.textContent = "Released or switched tab — timer reset to 0s.";
      }

      if (step.completed) {
        window.clearInterval(interval);
        completeUnlock();
      }
    }, 100);

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.code === "Space") {
        ev.preventDefault();
        keyHeld = true;
      }
    };
    const onKeyUp = (ev: KeyboardEvent) => {
      if (ev.code === "Space") {
        keyHeld = false;
      }
    };

    pointerHoldBtn.addEventListener("pointerdown", () => {
      pointerHeld = true;
    });
    pointerHoldBtn.addEventListener("pointerup", () => {
      pointerHeld = false;
    });
    pointerHoldBtn.addEventListener("pointercancel", () => {
      pointerHeld = false;
    });
    breatheBtn.addEventListener("click", () => {
      breathingActive = !breathingActive;
      breatheBtn.setAttribute("aria-pressed", String(breathingActive));
    });

    doc.addEventListener("keydown", onKeyDown, { capture: true });
    doc.addEventListener("keyup", onKeyUp, { capture: true });

    cleanupGateListeners = () => {
      window.clearInterval(interval);
      doc.removeEventListener("keydown", onKeyDown, { capture: true });
      doc.removeEventListener("keyup", onKeyUp, { capture: true });
    };
  }

  // Focus trap + Escape close
  const onModalKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === "Escape") {
      ev.preventDefault();
      cleanup();
      options.onCancel?.();
      return;
    }
    if (ev.key !== "Tab") {
      return;
    }
    const focusables = getFocusableElements(shadow);
    if (focusables.length === 0) return;

    const current = shadow.activeElement as HTMLElement | null;
    const idx = current ? focusables.indexOf(current) : -1;
    if (ev.shiftKey) {
      if (idx <= 0) {
        ev.preventDefault();
        focusables[focusables.length - 1]?.focus();
      }
    } else if (idx === -1 || idx >= focusables.length - 1) {
      ev.preventDefault();
      focusables[0]?.focus();
    }
  };

  doc.addEventListener("keydown", onModalKeyDown, { capture: true });
  (doc.body ?? doc.documentElement)?.appendChild(host);

  const initialFocusables = getFocusableElements(shadow);
  initialFocusables[0]?.focus();

  return {
    close: () => {
      cleanup();
      options.onCancel?.();
    },
  };
}
