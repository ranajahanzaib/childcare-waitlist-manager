"use client";
import type { Workspace } from "@/lib/data";
import { gaps, minutes } from "@/lib/planning";
import {
  addDays,
  addMonths,
  format,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from "date-fns";
import { useState } from "react";
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const dateKey = (d: Date) => format(d, "yyyy-MM-dd");
const clock = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, "0") +
  ":" +
  String(m % 60).padStart(2, "0");
export function CalendarPlanner({
  data,
  childId,
  setChildId,
  request,
}: {
  data: Workspace;
  childId: string;
  setChildId: (id: string) => void;
  request: (day: string) => void;
}) {
  const [day, setDay] = useState(() =>
    format(new Date(data.now), "yyyy-MM-dd"),
  );
  const [mode, setMode] = useState<"Week" | "Month">("Week");
  const date = new Date(day + "T12:00:00");
  const child = data.children.find((c) => c.id === childId);
  const first =
    mode === "Week"
      ? startOfWeek(date, { weekStartsOn: 1 })
      : startOfWeek(startOfMonth(date), { weekStartsOn: 1 });
  const count =
    mode === "Week"
      ? 7
      : Math.ceil(
          (Math.round(
            (+addMonths(startOfMonth(date), 1) - +startOfMonth(date)) /
              86400000,
          ) +
            ((startOfMonth(date).getDay() + 6) % 7)) /
            7,
        ) * 7;
  const move = (dir: number) =>
    setDay(
      dateKey(
        mode === "Week"
          ? dir > 0
            ? addDays(date, 7)
            : subDays(date, 7)
          : dir > 0
            ? addMonths(date, 1)
            : subMonths(date, 1),
      ),
    );
  return (
    <section className="planner">
      <div className="actions plannerbar">
        <button
          className="outline"
          onClick={() => move(-1)}
          aria-label="Previous period"
        >
          ←
        </button>
        <strong>
          {format(date, mode === "Week" ? "MMM d, yyyy" : "MMMM yyyy")}
        </strong>
        <button
          className="outline"
          onClick={() => move(1)}
          aria-label="Next period"
        >
          →
        </button>
        <select
          aria-label="Calendar view"
          value={mode}
          onChange={(e) => setMode(e.target.value as typeof mode)}
        >
          <option>Week</option>
          <option>Month</option>
        </select>
      </div>
      <label>
        Child
        <select value={childId} onChange={(e) => setChildId(e.target.value)}>
          {data.children.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <div className={"plannergrid " + (mode === "Month" ? "month" : "week")}>
        {Array.from({ length: count }, (_, i) => {
          const d = addDays(first, i),
            key = dateKey(d),
            weekday = weekdays[d.getDay()];
          const required =
            child && key >= child.startDate && child.days.includes(weekday);
          const arrangements = data.arrangements.filter(
            (a) =>
              a.childId === childId &&
              a.startDate <= key &&
              (!a.endDate || a.endDate >= key) &&
              a.days.includes(weekday) &&
              !data.closures.some(
                (c) => c.providerId === a.providerId && c.date === key,
              ),
          );
          const missing =
            required && child
              ? gaps(
                  { start: minutes(child.start), end: minutes(child.end) },
                  arrangements.map((a) => ({
                    start: minutes(a.start),
                    end: minutes(a.end),
                  })),
                )
              : [];
          return (
            <div className="plannerday" key={key}>
              <strong>{format(d, "EEE d")}</strong>
              {data.closures.some(
                (c) =>
                  c.date === key &&
                  data.arrangements.some(
                    (a) =>
                      a.childId === childId && a.providerId === c.providerId,
                  ),
              ) && <small>Provider closed</small>}
              {arrangements.map((a) => (
                <small key={a.id} className="confirmedslot">
                  Confirmed {a.start}–{a.end}
                </small>
              ))}
              {missing.map((g) => (
                <small key={g.start} className="gapslot">
                  Uncovered {clock(g.start)}–{clock(g.end)}
                </small>
              ))}
              {missing.length > 0 && (
                <button className="textlink" onClick={() => request(key)}>
                  Request backup
                </button>
              )}
              {!required && !arrangements.length && (
                <small>No care required</small>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
