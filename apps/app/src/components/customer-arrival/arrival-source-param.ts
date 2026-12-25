import type { CustomerArrivalGetResponseDto } from "@repo/client";

type Source = Pick<CustomerArrivalGetResponseDto, "kind" | "key">;

/**
 * One source as the customer list's `arrivalSource` URL value: the kind, then
 * the key encoded, since list filters split their URL values on commas and a
 * key (a page, a campaign) may hold one.
 */
export const arrivalSourceParam = ({ kind, key }: Source) =>
  `${kind}:${encodeURIComponent(key)}`;

/** The `KIND:key` the API reads, from the URL value above. */
export const arrivalSourceFromParam = (value: string) => {
  const at = value.indexOf(":");
  if (at <= 0) return value;
  try {
    return `${value.slice(0, at)}:${decodeURIComponent(value.slice(at + 1))}`;
  } catch {
    // A hand-edited link with a broken escape: send it as typed.
    return value;
  }
};
