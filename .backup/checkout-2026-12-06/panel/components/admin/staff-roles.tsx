"use client";

import { STAFF_ROLES, type StaffRole } from "@/lib/admin";

/** The four staff roles as radio cards. */
export function StaffRoleChoice({ defaultValue, disabled = false }: { defaultValue: StaffRole; disabled?: boolean }) {
  return (
    <div className="grid gap-2">
      {(Object.keys(STAFF_ROLES) as StaffRole[]).map((r) => (
        <label
          key={r}
          className={`flex items-start gap-3 rounded-xl border border-ink-200 px-4 py-3 has-[:checked]:border-navy-600 has-[:checked]:bg-navy-50/50 has-[:checked]:ring-1 has-[:checked]:ring-navy-600 ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
        >
          <input type="radio" name="role" value={r} defaultChecked={r === defaultValue} disabled={disabled} className="mt-0.5 accent-navy-700" />
          <span>
            <span className="block text-sm font-semibold text-ink-900">{STAFF_ROLES[r].label}</span>
            <span className="block text-sm text-ink-500">{STAFF_ROLES[r].hint}</span>
          </span>
        </label>
      ))}
    </div>
  );
}
