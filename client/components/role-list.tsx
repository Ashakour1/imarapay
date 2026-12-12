"use client";

import { useMemo, useState } from "react";
import { mail } from "@/lib/brand";

const roles = [
  { team: "Engineering", title: "Senior backend engineer · Payments core", place: "Mogadishu / Nairobi / Remote" },
  { team: "Engineering", title: "Staff engineer · Reliability & infrastructure", place: "Nairobi / Remote" },
  { team: "Engineering", title: "Frontend engineer · Dashboard & checkout", place: "Mogadishu / Remote" },
  { team: "Product", title: "Product manager · Mobile money rails", place: "Nairobi" },
  { team: "Risk & Compliance", title: "Risk operations lead", place: "Nairobi / Mogadishu" },
  { team: "Sales", title: "Account executive · Enterprise (East Africa)", place: "Nairobi / Kampala" },
  { team: "Operations", title: "Customer success manager", place: "Mogadishu / Remote" },
];

const filters = ["All teams", "Engineering", "Product", "Risk & Compliance", "Sales", "Operations"];

export function RoleList() {
  const [team, setTeam] = useState("All teams");
  const visible = useMemo(() => (team === "All teams" ? roles : roles.filter((role) => role.team === team)), [team]);

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {filters.map((filter) => (
          <button
            key={filter}
            type="button"
            onClick={() => setTeam(filter)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition ${team === filter ? "bg-brand-600 text-white shadow-sm shadow-brand-700/20" : "bg-white text-ink-700 ring-1 ring-ink-200 hover:bg-ink-50"}`}
          >
            {filter}
          </button>
        ))}
      </div>
      <ul className="mt-8 divide-y divide-ink-100 overflow-hidden rounded-2xl border border-ink-100 bg-white">
        {visible.map((role) => (
          <li key={role.title} className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold tracking-wider text-brand-700 uppercase">{role.team}</p>
              <p className="mt-1 font-semibold text-ink-900">{role.title}</p>
              <p className="mt-1 text-sm text-ink-500">{role.place} · Full-time</p>
            </div>
            <a href={`mailto:${mail("careers")}?subject=${encodeURIComponent(role.title)}`} className="text-sm font-semibold text-brand-700 hover:text-brand-800">
              Apply
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-sm text-ink-600">
        Don&apos;t see your role? <a className="font-semibold text-brand-700" href={`mailto:${mail("careers")}`}>{mail("careers")}</a>
      </p>
    </div>
  );
}
