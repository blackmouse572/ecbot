import { useContactPointsByCustomer } from "@/hooks/api/contact-points";
import { useCustomer } from "@/hooks/api/customers";
import { useFeatureFlags } from "@/hooks/api/feature-flags";
import { useConversationFollowups } from "@/hooks/api/followups";
import { useOrders } from "@/hooks/api/orders";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { ROUTES } from "@/routes/constants";
import { ContactPointsList } from "./components/contact-points-list";
import { ConversationsSection } from "./components/conversations-section";
import { CustomerActions } from "./components/customer-actions";
import { CustomerEditDrawer } from "./components/customer-edit-drawer";
import { DetailRow } from "./components/detail-row";
import { FactsSection } from "./components/facts-section";
import { FoldedSection } from "./components/folded-section";
import type { FollowupHighlight } from "../types";
import { FollowupsSection } from "./components/followups-section";
import { MarketingSection } from "./components/marketing-section";
import { MergeNotice } from "./components/merge-notice";
import { NoCustomerSection } from "./components/no-customer-section";
import { PurchasesSection } from "./components/purchases-section";
import { SavedFieldsSection } from "./components/saved-fields-section";
import { TagsSection } from "./components/tags-section";
import { TimezoneSection } from "./components/timezone-section";
import { Accordion } from "@repo/ui/components";
import {
  ArrowLeft,
  ArrowUpRightOnBox,
  ChevronDoubleLeft,
  ChevronDoubleRight,
  PencilSquare,
} from "@medusajs/icons";
import { Badge, Heading, IconButton, Tooltip, clx } from "@medusajs/ui";
import { Skeleton } from "@repo/ui/common-components";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

// Which folded sections the operator keeps open, remembered per browser.
const OPEN_SECTIONS_KEY = "conversations.customerPanel.openSections";

const readOpenSections = (): string[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(OPEN_SECTIONS_KEY) ?? "[]");

    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
};

interface Props {
  customerId: string | undefined | null;
  conversationId?: string;
  isOpen?: boolean;
  onToggle?: () => void;
  onViewMessage?: (messageId: string) => void;
  // Whether a message is loaded in the thread, so it can be scrolled to.
  hasMessage?: (messageId: string) => boolean;
  // The reminder the operator picked from a message's bell.
  focusFollowup?: FollowupHighlight;
  // Small screens: the panel is a full screen stacked over the thread, so it
  // shows a back button instead of the collapse control.
  onBack?: () => void;
  // Phones: the panel sits in a bottom sheet, which scrolls and closes it.
  inSheet?: boolean;
  // Called after the customer and their conversations were erased, so the
  // page can leave a conversation that no longer exists.
  onCustomerErased?: () => void;
}

export function CustomerSidePanel({
  customerId,
  conversationId,
  isOpen = true,
  onToggle,
  onViewMessage,
  hasMessage,
  focusFollowup,
  onBack,
  inSheet = false,
  onCustomerErased,
}: Props) {
  const { t } = useTranslation();
  const { flags } = useFeatureFlags();
  const { workspaceSlug } = useWorkspaceParams();
  const { customer, isLoading } = useCustomer(customerId);
  const { contactPoints } = useContactPointsByCustomer(customerId);
  const [editing, setEditing] = useState(false);
  const [openSections, setOpenSections] = useState(readOpenSections);
  const { followups } = useConversationFollowups(conversationId ?? "");
  const pendingFollowups = conversationId ? followups.length : 0;

  // Purchases Ecbot is unsure of wait on the Lần mua section.
  const showPurchases = flags.orders && !!customerId;
  const { count: pendingPurchases } = useOrders(
    workspaceSlug,
    { customer: customerId ?? "", status: "PENDING" },
    { enabled: showPurchases },
  );

  // Pending reminders, or one the operator asked to see, and purchases to
  // confirm open their section for this visit only. They are added on top
  // of the remembered sections and never stored, so the remembered choice
  // stays as the operator left it.
  const showFollowups = pendingFollowups > 0 || !!focusFollowup;
  const purchasesWaiting = showPurchases && pendingPurchases > 0;
  // Sections the operator folded stay folded for the rest of the visit,
  // whatever else starts or stops waiting meanwhile.
  const [folded, setFolded] = useState<string[]>([]);
  useEffect(() => {
    setFolded([]);
  }, [conversationId, focusFollowup]);
  const autoOpen = [
    ...(showFollowups ? ["followups"] : []),
    ...(purchasesWaiting ? ["purchases"] : []),
  ].filter((section) => !folded.includes(section));

  const autoOpened = autoOpen.filter(
    (section) => !openSections.includes(section),
  );
  const accordionValue = [...openSections, ...autoOpened];

  const handleOpenSections = (value: string[]) => {
    // An auto-opened section still open is not the operator's choice.
    const remembered = value.filter((section) => !autoOpened.includes(section));
    const nowFolded = autoOpen.filter((section) => !value.includes(section));
    if (nowFolded.length) {
      setFolded((sections) => [...sections, ...nowFolded]);
    }

    setOpenSections(remembered);
    try {
      localStorage.setItem(OPEN_SECTIONS_KEY, JSON.stringify(remembered));
    } catch {
      /* ignore persistence failures */
    }
  };

  if (!isOpen) {
    return (
      <aside className="border-ui-border-base bg-ui-bg-subtle flex w-10 shrink-0 flex-col items-center border-l py-3">
        <IconButton
          size="small"
          variant="transparent"
          onClick={onToggle}
          aria-label={t("conversations.customer.panel.expand")}
        >
          <ChevronDoubleLeft />
        </IconButton>
      </aside>
    );
  }

  return (
    <aside
      className={clx(
        "bg-ui-bg-subtle flex w-full flex-col",
        !inSheet && "border-ui-border-base h-full overflow-y-auto border-l",
      )}
    >
      <div className="border-ui-border-base border-b px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-x-2">
          {onBack && (
            <IconButton
              size="small"
              variant="transparent"
              onClick={onBack}
              aria-label={t("actions.back")}
            >
              <ArrowLeft />
            </IconButton>
          )}
          <Heading level="h3">
            {t("conversations.customer.panel.title")}
          </Heading>
        </div>
        <div className="flex items-center gap-x-1">
          {customerId && (
            <Tooltip content={t("customers.detail.open")}>
              <IconButton size="small" variant="transparent" asChild>
                <Link
                  to={`/${workspaceSlug}/${ROUTES.Customers}/${customerId}`}
                  aria-label={t("customers.detail.open")}
                >
                  <ArrowUpRightOnBox />
                </Link>
              </IconButton>
            </Tooltip>
          )}
          {!onBack && !inSheet && (
            <IconButton
              size="small"
              variant="transparent"
              onClick={onToggle}
              aria-label={t("conversations.customer.panel.collapse")}
            >
              <ChevronDoubleRight />
            </IconButton>
          )}
          {customerId && (
            <CustomerActions
              customerId={customerId}
              customerName={customer?.name}
              onErased={onCustomerErased}
            />
          )}
        </div>
      </div>

      {!customerId ? (
        // A website or API visitor who has not shared anything yet.
        <NoCustomerSection conversationId={conversationId} />
      ) : isLoading && !customer ? (
        <div className="flex flex-col gap-y-3 px-4 py-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-y-2.5 px-4 py-4">
            <MergeNotice customerId={customerId} />
            <div className="flex items-center justify-between gap-x-2">
              <Heading level="h3">
                {t("conversations.customer.panel.details")}
              </Heading>
              <IconButton
                size="small"
                variant="transparent"
                onClick={() => setEditing(true)}
                aria-label={t("actions.edit")}
              >
                <PencilSquare />
              </IconButton>
            </div>
            <DetailRow
              label={t("conversations.customer.panel.fields.name")}
              value={customer?.name}
            />
            <DetailRow
              label={t("conversations.customer.panel.fields.phone")}
              value={customer?.phone}
            />
            <DetailRow
              label={t("conversations.customer.panel.fields.email")}
              value={customer?.email}
            />
            <DetailRow
              label={t("conversations.customer.panel.fields.language")}
              value={customer?.language}
            />
            <SavedFieldsSection fields={customer?.metadata} />
            <DetailRow
              label={t("conversations.customer.panel.fields.notes")}
              value={customer?.notes}
            />
          </div>
          <CustomerEditDrawer
            customerId={customerId}
            customer={customer}
            open={editing}
            onOpenChange={setEditing}
          />

          <div className="border-ui-border-base border-t px-4 py-4">
            <FactsSection
              customerId={customerId}
              onViewMessage={onViewMessage}
              hasMessage={hasMessage}
            />
          </div>

          <div className="border-ui-border-base border-t px-4 py-4">
            <Heading level="h3" className="mb-2">
              {t("conversations.customer.panel.tags.title")}
            </Heading>
            <TagsSection customerId={customerId} />
          </div>

          <div className="border-ui-border-base border-t px-4 py-4">
            <Heading level="h3" className="mb-2">
              {t("conversations.customer.panel.contactPoints.title")}
            </Heading>
            <ContactPointsList
              customerId={customer.id}
              contactPoints={contactPoints}
            />
          </div>

          <div className="border-ui-border-base border-t px-4 py-4">
            <MarketingSection
              customerId={customerId}
              customerName={customer?.name}
              conversationId={conversationId}
              onViewMessage={onViewMessage}
            />
          </div>
        </>
      )}

      {conversationId && (
        <div className="border-ui-border-base border-t px-4 py-4">
          <TimezoneSection conversationId={conversationId} />
        </div>
      )}

      {conversationId && (
        // Looked at now and then, so folded until opened.
        <Accordion
          type="multiple"
          value={accordionValue}
          onValueChange={handleOpenSections}
          className="border-ui-border-base border-t"
        >
          <FoldedSection
            value="followups"
            title={
              <span className="flex items-center gap-x-2">
                {t("conversations.customer.panel.followups.title")}{" "}
                {pendingFollowups > 0 && (
                  <Badge size="2xsmall" color="orange" rounded="full">
                    {pendingFollowups}
                  </Badge>
                )}
              </span>
            }
          >
            <FollowupsSection
              conversationId={conversationId}
              onViewMessage={onViewMessage}
              highlight={focusFollowup}
            />
          </FoldedSection>
          {showPurchases && customerId && (
            <FoldedSection
              value="purchases"
              title={
                <span className="flex items-center gap-x-2">
                  {t("purchases.title")}{" "}
                  {pendingPurchases > 0 && (
                    <Badge size="2xsmall" color="orange" rounded="full">
                      {pendingPurchases}
                    </Badge>
                  )}
                </span>
              }
            >
              <PurchasesSection customerId={customerId} />
            </FoldedSection>
          )}
          {customerId && (
            <FoldedSection
              value="conversations"
              title={t("conversations.customer.panel.conversations.title")}
            >
              <ConversationsSection
                customerId={customerId}
                conversationId={conversationId}
              />
            </FoldedSection>
          )}
        </Accordion>
      )}
    </aside>
  );
}
