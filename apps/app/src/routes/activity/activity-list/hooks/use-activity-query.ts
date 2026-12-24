import { useSearchParams } from "react-router-dom";
import { ACTIVITY_PAGE_SIZE, ACTIVITY_SUBJECTS } from "../constants";

/** The log's API query from the URL: who did it, and what kind of thing. */
export const useActivityQuery = () => {
  const [searchParams] = useSearchParams();
  const by = searchParams.get("by") ?? undefined;
  const subject = searchParams
    .get("subject")
    ?.split(",")
    .flatMap((key) => ACTIVITY_SUBJECTS[key] ?? [])
    .join(",");

  return {
    page: 1,
    perPage: ACTIVITY_PAGE_SIZE,
    ...(by && { by }),
    ...(subject && { subject }),
  };
};
