import { useQueryParams } from "@repo/ui/hooks";
import { SKILL_QUERY_PARAMS } from "@/routes/skills/constants";

type UseSkillTableQueryProps = {
  prefix?: string;
  pageSize?: number;
};

export const useSkillTableQuery = ({
  prefix,
  pageSize = 20,
}: UseSkillTableQueryProps) => {
  const queryObject = useQueryParams(SKILL_QUERY_PARAMS, prefix);

  const { search, page } = queryObject;

  const searchParams = {
    perPage: pageSize,
    page: page ? Number(page) : 1,
    search: search || undefined,
    // The shop's own; templates sit in their own section below the table.
    source: "workspace" as const,
  };

  return {
    searchParams,
    raw: queryObject,
  };
};
