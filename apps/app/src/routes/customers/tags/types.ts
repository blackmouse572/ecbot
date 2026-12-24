import type { CustomerTagGetResponseDto } from "@/hooks/api/customer-tags";

/** null = closed, "new" = create, a tag = edit. */
export type CustomerTagDrawerTarget = CustomerTagGetResponseDto | null | "new";
