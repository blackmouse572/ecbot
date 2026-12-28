import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { Avatar, Text } from "@medusajs/ui";
import { Link } from "react-router-dom";

type UserLinkProps = {
  id: string;
  name?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  email: string;
  avatar?: string | null;
  type?: "customer" | "user";
};

/**
 * A person with their avatar, linked to their page in this workspace: a
 * user (created by, updated by, ...) opens their member page, a customer
 * opens the customer page.
 */
export const UserLink = ({
  id: id,
  name: fullName,
  first_name,
  last_name,
  email,
  avatar,
  type = "user",
}: UserLinkProps) => {
  const { workspaceSlug } = useWorkspaceParams();
  const name = fullName || [first_name, last_name].filter(Boolean).join(" ");
  const fallback = name ? name.slice(0, 1) : email.slice(0, 1);
  const link =
    type === "user"
      ? `/${workspaceSlug}/${ROUTES.Settings}/${ROUTES.WorkspaceMember}/${id}`
      : `/${workspaceSlug}/${ROUTES.Customers}/${id}`;

  return (
    <Link
      to={link}
      onClick={(event) => event.stopPropagation()}
      className="flex items-center gap-x-2 w-fit transition-fg hover:text-ui-fg-subtle outline-none focus-visible:shadow-borders-focus rounded-md"
    >
      <Avatar
        size="2xsmall"
        src={avatar ?? undefined}
        fallback={fallback.toUpperCase()}
      />
      <Text size="small" leading="compact" weight="regular">
        {name || email}
      </Text>
    </Link>
  );
};
