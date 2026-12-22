/** Rows per page in the admin lists. */
export const PAGE_SIZE = 25;

export function parsePage(value: unknown): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** Page numbers past the end show the last page instead of an empty one. */
export function paginate(page: number, total: number) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.min(page, pages);
  return {
    page: current,
    pages,
    total,
    skip: (current - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  };
}

export type Paging = ReturnType<typeof paginate>;
