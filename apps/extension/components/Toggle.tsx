export interface ToggleProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

export function Toggle({ label, description, checked, onChange, disabled = false }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      class={`w-full flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#FF3B30] focus-visible:outline-offset-2 ${
        checked
          ? "border-[#FAF9F6] bg-zinc-900 text-[#FAF9F6]"
          : "border-zinc-700 bg-zinc-950 text-zinc-300"
      } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:border-zinc-400"}`}
    >
      <span class="min-w-0">
        <span class="block text-xs font-semibold leading-snug">{label}</span>
        {description && <span class="block text-[11px] text-zinc-400 mt-0.5">{description}</span>}
      </span>
      <span
        aria-hidden="true"
        class={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
          checked ? "bg-[#FF3B30] border-[#FAF9F6]" : "bg-zinc-800 border-zinc-600"
        }`}
      >
        <span
          class={`inline-block h-3.5 w-3.5 rounded-full bg-[#FAF9F6] transition-transform ${
            checked ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </span>
    </button>
  );
}
