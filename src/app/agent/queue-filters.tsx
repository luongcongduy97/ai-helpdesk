import Link from "next/link";
import { useId } from "react";
import { CATEGORIES, STATUSES } from "@/db/schema";
import { CATEGORY_LABELS, STATUS_LABELS } from "@/lib/tickets/labels";
import type { QueueFilters } from "@/lib/tickets/validation";

/** Plain GET form: filters live in the URL, so they work without JavaScript and can be shared. */
export function QueueFiltersForm({ filters }: { filters: QueueFilters }) {
  const id = useId();
  return (
    <form
      method="get"
      action="/agent"
      className="flex flex-wrap items-end gap-3"
      aria-label="Filter tickets"
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}status`} className="text-sm font-medium">
          Status
        </label>
        <select
          id={`${id}status`}
          name="status"
          defaultValue={filters.status ?? ""}
          className="input"
        >
          <option value="">All statuses</option>
          {STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}category`} className="text-sm font-medium">
          Category
        </label>
        <select
          id={`${id}category`}
          name="category"
          defaultValue={filters.category ?? ""}
          className="input"
        >
          <option value="">All categories</option>
          {CATEGORIES.map((category) => (
            <option key={category} value={category}>
              {CATEGORY_LABELS[category]}
            </option>
          ))}
          <option value="unclassified">Unclassified</option>
        </select>
      </div>
      <button type="submit" className="btn-primary">
        Apply filters
      </button>
      {(filters.status || filters.category) && (
        <Link href="/agent" className="btn-secondary">
          Clear
        </Link>
      )}
    </form>
  );
}
