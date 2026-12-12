"use client";

import { STAFF_ROLES, type StaffRole } from "@/lib/admin";

// One look per role: its icon, the icon box, the avatar and the role pill.
export const ROLE_LOOK: Record<StaffRole, { icon: string; chip: string; avatar: string; pill: string }> = {
  super_admin: {
    icon: "M12 3 4 6v6c0 5 3.5 8.5 8 9 4.5-.5 8-4 8-9V6l-8-3Zm-3 9 2 2 4-4",
    chip: "bg-navy-800 text-white",
    avatar: "bg-navy-800 text-white",
    pill: "bg-navy-50 text-navy-800 ring-navy-100",
  },
  compliance: {
    icon: "M9 12l2 2 4-4M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z",
    chip: "bg-blue-50 text-blue-700",
    avatar: "bg-blue-100 text-blue-800",
    pill: "bg-blue-50 text-blue-700 ring-blue-100",
  },
  finance: {
    icon: "M3 10h18M5 10V8l7-4 7 4v2M6 10v7M10 10v7M14 10v7M18 10v7M4 20h16",
    chip: "bg-brand-50 text-brand-700",
    avatar: "bg-brand-100 text-brand-800",
    pill: "bg-brand-50 text-brand-700 ring-brand-100",
  },
  support: {
    icon: "M4 12a8 8 0 0 1 16 0v4a2 2 0 0 1-2 2h-1v-6h3M4 12v4a2 2 0 0 0 2 2h1v-6H4",
    chip: "bg-amber-50 text-amber-700",
    avatar: "bg-amber-100 text-amber-800",
    pill: "bg-amber-50 text-amber-800 ring-amber-100",
  },
};

export const RoleIcon = ({ role, className = "h-4 w-4" }: { role: StaffRole; className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ROLE_LOOK[role].icon} />
  </svg>
);

/** The four staff roles as cards to pick from. */
export const StaffRoleChoice = ({ defaultValue, disabled = false }: { defaultValue: StaffRole; disabled?: boolean }) => (
  <div className="grid gap-3 sm:grid-cols-2">
    {(Object.keys(STAFF_ROLES) as StaffRole[]).map((r) => (
      <label
        key={r}
        className={`relative flex flex-col gap-3 rounded-xl border border-ink-200 p-4 transition-colors has-[:checked]:border-navy-700 has-[:checked]:bg-navy-50/40 has-[:checked]:ring-1 has-[:checked]:ring-navy-700 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-navy-500 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:border-ink-300"}`}
      >
        <input type="radio" name="role" value={r} defaultChecked={r === defaultValue} disabled={disabled} className="peer sr-only" />
        <span className={`grid h-9 w-9 place-items-center rounded-xl ${ROLE_LOOK[r].chip}`}>
          <RoleIcon role={r} />
        </span>
        <span>
          <span className="block text-sm font-semibold text-ink-900">{STAFF_ROLES[r].label}</span>
          <span className="mt-0.5 block text-sm text-ink-500">{STAFF_ROLES[r].hint}</span>
        </span>
        {/* The tick in the corner when picked. */}
        <span className="absolute top-4 right-4 grid h-5 w-5 place-items-center rounded-full border border-ink-300 text-white peer-checked:border-navy-700 peer-checked:bg-navy-700">
          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M20 6 9 17l-5-5" />
          </svg>
        </span>
      </label>
    ))}
  </div>
);
