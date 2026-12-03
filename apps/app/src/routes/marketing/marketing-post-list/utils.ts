import type {
  MarketingPostGetResponseDto,
  MarketingPostTargetResponseDto,
} from "@/hooks/api/marketing-posts";

type Target = MarketingPostTargetResponseDto;

/** Đăng lên: one icon per kind of account, with how many of that kind. */
export const channelGroups = (targets: Target[]) => {
  const counts = new Map<Target["accountType"], number>();
  targets.forEach((target) =>
    counts.set(target.accountType, (counts.get(target.accountType) ?? 0) + 1),
  );
  return [...counts].map(([type, count]) => ({ type, count }));
};

/** The accounts that did not get the post, then those that did. */
export const splitTargets = (post: MarketingPostGetResponseDto) => ({
  failed: post.targets.filter((target) => target.status === "FAILED"),
  published: post.targets.filter((target) => target.status === "PUBLISHED"),
});

/** When the post went out, or is set to go out. */
export const postTime = (post: MarketingPostGetResponseDto) =>
  post.publishedAt ?? post.scheduledAt ?? null;

/** Sửa: before it goes out, and not once some accounts already have it. */
export const isEditable = (post: MarketingPostGetResponseDto) =>
  ["SUGGESTED", "DRAFT", "SCHEDULED"].includes(post.status) &&
  !post.targets.some((target) => target.status === "PUBLISHED");
