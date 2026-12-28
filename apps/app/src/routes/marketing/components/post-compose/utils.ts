import type {
  MarketingPostGetResponseDto,
  MarketingPostPlatform,
  MarketingPostSaveRequestDto,
} from "@/hooks/api/marketing-posts";
import {
  MARKETING_POST_IMAGE_MAX_WIDTH,
  MARKETING_POST_LIMIT,
  MARKETING_POST_PLATFORM,
  type MarketingPostAccountType,
} from "../../constants";
import type { MarketingPostFormData } from "../../schemas";

const ORDER = Object.keys(MARKETING_POST_LIMIT) as MarketingPostPlatform[];

/** The account types a post can go to. */
export const isPostAccount = (type: string): type is MarketingPostAccountType =>
  Object.hasOwn(MARKETING_POST_PLATFORM, type);

/** Each chosen channel once, Facebook first. */
export const postPlatforms = (
  accounts: { id: string; type: string }[],
  accountIds: string[],
): MarketingPostPlatform[] => {
  const chosen = new Set(
    accounts.flatMap(({ id, type }) =>
      accountIds.includes(id) && isPostAccount(type)
        ? [MARKETING_POST_PLATFORM[type]]
        : [],
    ),
  );
  return ORDER.filter((platform) => chosen.has(platform));
};

/** What a channel would refuse: Instagram with no photo, a version too long. */
export const postProblems = (
  data: Pick<MarketingPostFormData, "text" | "imageUrls" | "variants">,
  platforms: MarketingPostPlatform[],
) =>
  platforms.flatMap((platform) => {
    const limit = MARKETING_POST_LIMIT[platform];
    const text = data.variants[platform] || data.text;
    return [
      ...(limit.needsImage && !data.imageUrls.length
        ? [{ platform, kind: "image" as const }]
        : []),
      ...(text.length > limit.maxText
        ? [{ platform, kind: "long" as const }]
        : []),
    ];
  });

/** The chosen channel with the least room left, for "Threads còn 311 ký tự". */
export const roomLeft = (
  platforms: MarketingPostPlatform[],
  text: string,
  variants: Record<string, string>,
) =>
  platforms
    .map((platform) => {
      const max = MARKETING_POST_LIMIT[platform].maxText;
      return {
        platform,
        left: max - (variants[platform] || text).length,
        max,
      };
    })
    .reduce<{
      platform: MarketingPostPlatform;
      left: number;
      max: number;
    } | null>(
      (least, next) => (!least || next.left < least.left ? next : least),
      null,
    );

export type PostProblem = ReturnType<typeof postProblems>[number];

export const toPostBody = (
  data: MarketingPostFormData,
  platforms: MarketingPostPlatform[],
  draft = false,
): MarketingPostSaveRequestDto => ({
  text: data.text.trim(),
  imageUrls: data.imageUrls,
  // Only the chosen channels' own versions; the rest post the shared text.
  variants: Object.fromEntries(
    platforms.flatMap((platform) => {
      const own = data.variants[platform]?.trim();
      return own ? [[platform, own]] : [];
    }),
  ),
  accountIds: data.accountIds,
  publishAt:
    !draft && data.when === "later" && data.publishAt
      ? new Date(data.publishAt).toISOString()
      : null,
  draft,
});

const pad = (value: number) => String(value).padStart(2, "0");

/** A datetime-local value on the shop's own clock. */
export const toLocalInput = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

/** A day picked on the date picker, keeping the time (9 AM when none yet). */
export const withPostDay = (value: string, day: Date) =>
  `${toLocalInput(day).slice(0, 10)}T${value.slice(11, 16) || "09:00"}`;

export const SLOT_MS = 30 * 60 * 1000;

/** Every half hour still ahead on the picked day, plus an off-grid value. */
export const timeSlots = (value: string, now = new Date()) => {
  const day = value.slice(0, 10);
  const grid = Array.from(
    { length: 48 },
    (_, i) => `${pad(Math.floor(i / 2))}:${i % 2 ? "30" : "00"}`,
  );
  return [...new Set([...grid, value.slice(11, 16)])]
    .sort()
    .filter((time) => new Date(`${day}T${time}`) > now);
};

/** A day picked on the calendar; a time already past moves to the next slot. */
export const withPostDaySlot = (value: string, day: Date) => {
  const next = withPostDay(value, day);
  if (new Date(next) > new Date()) return next;
  const [first] = timeSlots(`${next.slice(0, 10)}T00:00`);
  return first ? withPostTime(next, first) : "";
};

/** "HH:mm" picked from the time slots, keeping the day. */
export const withPostTime = (value: string, time: string) =>
  `${value.slice(0, 10)}T${time}`;

export const fromPost = (
  post: MarketingPostGetResponseDto,
): MarketingPostFormData => ({
  text: post.text,
  imageUrls: post.imageUrls,
  variants: post.variants,
  accountIds: post.targets.map((target) => target.accountId),
  when: post.status === "DRAFT" || !post.scheduledAt ? "now" : "later",
  publishAt: post.scheduledAt ? toLocalInput(new Date(post.scheduledAt)) : "",
});

/**
 * Every photo becomes a JPEG at most 1440px wide before it uploads:
 * Instagram takes JPEG only, and a phone photo shrinks well under its 8 MB.
 */
export const toJpeg = async (file: File): Promise<Blob> => {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MARKETING_POST_IMAGE_MAX_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  // A transparent PNG would turn black as a JPEG.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("No JPEG"))),
      "image/jpeg",
      0.9,
    ),
  );
};
