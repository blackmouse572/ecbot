import { CustomerAvatar } from "@/components/common/customer-avatar";
import { ARRIVAL_KIND_STYLE } from "@/components/customer-arrival/constants";
import { useArrivalText } from "@/components/customer-arrival/use-arrival-text";
import { useCustomerArrivals } from "@/hooks/api/customer-arrivals";
import { MarketingStageBadge } from "@/components/customer-marketing";
import { channelOf } from "@/components/platform-icon/channel-catalog";
import { PlatformIcon } from "@/components/platform-icon/platform-icon";
import type { ContactPointGetResponseDto } from "@/hooks/api/contact-points";
import type { ConversationGetResponseDto } from "@/hooks/api/conversations";
import { useCustomerMarketing } from "@/hooks/api/customer-marketing";
import type { CustomerGetResponseDto } from "@/hooks/api/customers";
import { useDate } from "@/hooks/use-date";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { CustomerActions } from "@/routes/conversations/customer-side-panel/components/customer-actions";
import { ChatBubble } from "@medusajs/icons";
import { Button, clx, Container, Heading, Text } from "@medusajs/ui";
import { useAbility } from "@repo/auth";
import type { FC, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MoreArrivals } from "./components/more-arrivals";
import { useCustomerDisplayName } from "./use-customer-display-name";

type Props = {
  customer: CustomerGetResponseDto;
  contactPoints: ContactPointGetResponseDto[];
  conversations: ConversationGetResponseDto[];
  onErased: () => void;
  // The tab list, which sits under the name.
  children: ReactNode;
};

/** Who the customer is, where they came from, and what to do next. */
export const CustomerDetailHead: FC<Props> = ({
  customer,
  contactPoints,
  conversations,
  onErased,
  children,
}) => {
  const { t } = useTranslation();
  const ability = useAbility();
  const { getFullDate } = useDate();
  const { workspaceSlug } = useWorkspaceParams();
  const { marketing } = useCustomerMarketing(customer.id);

  const name = useCustomerDisplayName(customer.id);
  const channels = [...new Set(contactPoints.map((cp) => cp.platform))];
  // Trò chuyện needs its permission.
  const latest = ability.can("read", "CONVERSATION") ? conversations[0] : null;
  const chatHref = latest
    ? `/${workspaceSlug}/${ROUTES.Conversations}/${latest.id}`
    : null;

  const { arrivals } = useCustomerArrivals(customer.id);
  const arrivalText = useArrivalText();
  const latestArrival = arrivals[0];
  const kindStyle = latestArrival && ARRIVAL_KIND_STYLE[latestArrival.kind];

  return (
    <Container className="flex flex-col gap-y-4 px-6 pb-3 pt-4">
      {/* One grid so Trò chuyện is one link: beside ⋯ on a computer, a wide
          button under the name on a phone (Doop 04c), never inside ⋯. */}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="col-start-1 row-start-1 flex min-w-0 items-center gap-x-3">
          <CustomerAvatar
            photo={contactPoints.find((cp) => cp.senderAvatar)?.senderAvatar}
            seed={customer.id}
            size="large"
            variant="rounded"
            fallback={name.slice(0, 1).toUpperCase()}
          />
          <div className="flex min-w-0 flex-col gap-y-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2">
              <Heading
                level="h1"
                className="animate-text-rise min-w-0 break-words"
              >
                {name}
              </Heading>
              {/* Loads after the name: it fades in rather than pops. */}
              {marketing && (
                <span className="animate-reveal flex">
                  <MarketingStageBadge
                    stage={marketing.stage}
                    dormant={marketing.dormant}
                  />
                </span>
              )}
            </div>
            <Text
              size="small"
              className="text-ui-fg-subtle animate-text-rise-late flex flex-wrap items-center gap-x-1.5"
            >
              {channels.map((platform) => (
                <span
                  key={platform}
                  className="flex items-center gap-x-1 whitespace-nowrap"
                >
                  <PlatformIcon type={platform as A} size={14} />
                  {channelOf(platform as A).label}
                </span>
              ))}
              {channels.length > 0 && <span aria-hidden>·</span>}
              <span className="whitespace-nowrap">
                {t("customers.detail.since", {
                  date: getFullDate(new Date(customer.createdAt)),
                })}
              </span>
              {latestArrival && (
                <span className="animate-reveal flex min-w-0 flex-wrap items-center gap-x-1.5">
                  <span aria-hidden>·</span>
                  <span className="flex min-w-0 items-center gap-x-1">
                    {t("customers.detail.cameFrom")}
                    {kindStyle && (
                      <kindStyle.icon
                        size={14}
                        aria-hidden
                        className={clx("shrink-0", kindStyle.className)}
                      />
                    )}
                    <span className="text-ui-fg-base max-w-60 truncate">
                      {arrivalText(latestArrival).title}
                    </span>
                  </span>
                  <MoreArrivals arrivals={arrivals} />
                </span>
              )}
            </Text>
          </div>
        </div>
        {chatHref && (
          <Button
            size="small"
            variant="primary"
            className="col-span-full row-start-2 w-full sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:w-fit"
            asChild
          >
            <Link to={chatHref}>
              <ChatBubble />
              {t("customers.detail.openConversation")}
            </Link>
          </Button>
        )}
        {/* The ⋯ menu always comes last. */}
        <div className="col-start-2 row-start-1 sm:col-start-3">
          <CustomerActions
            customerId={customer.id}
            customerName={customer.name}
            onErased={onErased}
          />
        </div>
      </div>
      {children}
    </Container>
  );
};
