import { useMe } from "@/hooks/api";
import { useDate } from "@/hooks/use-date";
import { Avatar, clx } from "@medusajs/ui";
import type { UserProfileResponseDto } from "@repo/client";
import type React from "react";
import { useTranslation } from "react-i18next";
import type { LinkProps } from "react-router-dom";

const Root = ({
  children,
  className,
  ...props
}: React.ComponentProps<"div">) => {
  return (
    <div
      {...props}
      className={clx("flex cursor-default gap-3 sm:gap-6", className)}
    >
      {children}
    </div>
  );
};

const Body = ({
  children,
  className,
  ...props
}: React.ComponentProps<"div">) => {
  return (
    <div {...props} className={clx("flex min-w-0 flex-col", className)}>
      {children}
    </div>
  );
};

const Title = ({
  children,
  className,
  ...props
}: React.ComponentProps<"h3">) => {
  return (
    <h3 {...props} className={clx("txt-small text-ui-fg-subtle", className)}>
      {children}
    </h3>
  );
};
const Name = ({
  className,
  user,
  ...props
}: React.ComponentProps<"span"> & {
  user: Pick<UserProfileResponseDto, "id" | "name" | "email" | "photo">;
}) => {
  const { user: me } = useMe();
  const { t } = useTranslation();
  return (
    <span
      {...props}
      className={clx("txt-compact-small-plus text-ui-fg-base", className)}
    >
      {me?.id === user.id ? t("activities.you") : user.name || user.email}
    </span>
  );
};

const Link = ({ children, className, ...props }: LinkProps) => {
  return (
    <Link
      {...props}
      className={clx(
        "text-ui-fg-interactive hover:text-ui-fg-interactive-hover hover:underline transition-colors",
        className,
      )}
    >
      {children}
    </Link>
  );
};

const Description = ({
  children,
  className,
  ...props
}: React.ComponentProps<"p">) => {
  return (
    <p {...props} className={clx("text-ui-fg-subtle", className)}>
      {children}
    </p>
  );
};

/** When it happened. Under a day heading (Doop 09b) the time is enough. */
const Time = ({
  date,
  timeOnly,
  className,
  ...props
}: Omit<React.ComponentProps<"p">, "children"> & {
  date: Date;
  timeOnly?: boolean;
}) => {
  const { formatDate, getRelativeDateOrFullDate } = useDate();
  return (
    <p
      {...props}
      className={clx(
        "text-ui-fg-subtle txt-compact-xsmall tabular-nums",
        className,
      )}
    >
      {timeOnly ? formatDate(date, "HH:mm") : getRelativeDateOrFullDate(date)}
    </p>
  );
};

const ByAvatar = Avatar;

const Action = ({
  children,
  className,
  ...props
}: React.ComponentProps<"div">) => {
  return (
    <div {...props} className={clx("ml-4 space-x-2", className)}>
      {children}
    </div>
  );
};

const ActivityItem = Object.assign(Root, {
  Title,
  Link,
  Description,
  Time,
  ByAvatar,
  Action,
  Body,
  Name,
});

export { ActivityItem };
