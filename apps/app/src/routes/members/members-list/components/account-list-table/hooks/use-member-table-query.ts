import { useQueryParams, type QueryParams } from "@repo/ui/hooks";

/** Rows per page, shared by the route loader and the table. */
export const MEMBERS_PAGE_SIZE = 20;

/** URL search params the members table understands. */
export const MEMBER_TABLE_PARAMS = ["page", "perPage", "role", "search"];

/** Shapes raw URL params into the members list endpoint query. */
export const toMemberListQuery = (
  urlParams: QueryParams<string>,
  perPage: number,
) => ({
  raw: urlParams,
  searchParams: {
    perPage,
    page: urlParams.page ? Number(urlParams.page) : 1,
    // The role page links here with ?role= to list who holds it.
    role: urlParams.role || undefined,
    search: urlParams.search || undefined,
  },
});

type UseMemberTableQueryProps = {
  prefix?: string;
  pageSize?: number;
};

export const useMemberTableQuery = ({
  prefix,
  pageSize = MEMBERS_PAGE_SIZE,
}: UseMemberTableQueryProps = {}) =>
  toMemberListQuery(useQueryParams(MEMBER_TABLE_PARAMS, prefix), pageSize);
