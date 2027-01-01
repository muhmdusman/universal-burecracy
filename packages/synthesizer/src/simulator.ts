import type { Simulator } from "@clearpath/schemas";

type Trap = Simulator["screens"][number]["fields"][number]["traps"][number];
export type SimValue = string | boolean | { name: string; size: number; type: string } | undefined;

function monthsBetween(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split("-").map(Number) as [number, number, number];
  const [ty, tm, td] = toIso.split("-").map(Number) as [number, number, number];
  return (ty - fy) * 12 + (tm - fm) + (td >= fd ? 0 : -1);
}

/** Returns true when the trap is TRIGGERED (the answer would cause a problem). */
export function trapTriggered(trap: Trap, value: SimValue, today: string): boolean {
  const empty = value === undefined || value === "" || value === false;
  switch (trap.check) {
    case "required":
    case "confirm":
      return empty;
    case "pattern":
      return typeof value === "string" && value !== "" && !new RegExp(String(trap.value), "u").test(value);
    case "uppercase_latin":
      return typeof value === "string" && value !== "" && !/^[A-Z0-9 <-]+$/.test(value);
    case "max_length":
      return typeof value === "string" && value.length > Number(trap.value);
    case "min_length":
      return typeof value === "string" && value !== "" && value.length < Number(trap.value);
    case "min_value":
      return typeof value === "string" && value !== "" && Number(value) < Number(trap.value);
    case "date_not_past":
      return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && value < today;
    case "date_min_months_ahead":
      return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && monthsBetween(today, value) < Number(trap.value);
    case "file_max_bytes":
      return typeof value === "object" && value !== null && value.size > Number(trap.value);
    case "file_types":
      return typeof value === "object" && value !== null && Array.isArray(trap.value) && !trap.value.some((ext) => value.name.toLowerCase().endsWith(String(ext).toLowerCase()));
  }
}
