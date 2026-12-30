import { suggestedReplies, type AgentProfile } from "@repo/agent-blueprint";
import { AnimatedTabsContent } from "@/components/animated-tabs-content";
import { useChatbot } from "@/hooks/api";
import { useWorkspaceParams } from "@/hooks/use-workspace-params";
import { TwoColumnPageSkeleton } from "@repo/ui/common-components";
import { SingleColumnPage } from "@repo/ui/layout";
import { useChatbotKnowledgeItems } from "@/hooks/api/knowledge-base";
import { PHONE_QUERY } from "@/components/table/data-table/constants";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ChatBubbleLeftRight } from "@medusajs/icons";
import { Button, IconButton, Tabs, clx } from "@medusajs/ui";
import { IconLayoutSidebarRightCollapse } from "@tabler/icons-react";
import { useAtom } from "jotai";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useLoaderData, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AccountList,
  ChatbotCapabilitiesSection,
  ChatbotChannelSection,
  ChatbotGeneralKnowledgeSection,
  ChatbotGeneralSection,
  ChatbotHandoffSection,
  ChatbotLanguageSection,
  ChatbotMessagesSection,
  ChatbotNextStepsSection,
  ChatbotProfileSection,
  ChatbotSettingsSection,
  ChatbotStatsSection,
} from "./components";

import { CHATBOT_DETAIL_TABS, type ChatbotDetailTab } from "../constants";
import { useDetailTab } from "./hooks/use-detail-tab";
import type { chatbotDetailsLoader } from "./loader";
import { AIChatCard } from "../../../components/ai-chat/ai-chat-card";
import { AIChatProvider } from "../../../components/ai-chat/ai-chat-provider";
import { TestChatNotice } from "../../../components/ai-chat/test-chat-notice";
import { AIChatInput } from "../../../components/ai-chat/ai-chat-input";
import { workspaceChatTransport } from "../../../components/ai-chat/use-ai-chat-stream";
import { useAuthToken } from "@/modules/auth";
import { ChatbotShareDialog } from "./components/chatbot-share-dialog";
import { ChatbotUnansweredAlert } from "./components/chatbot-unanswered-alert";
import { TestChatSheet } from "./components/test-chat-sheet";
import { testChatOpenAtom } from "./state";

export function ChatbotDetails() {
  const { t } = useTranslation();
  const [tab, openTab] = useDetailTab();
  // On a phone the tabs scroll sideways; bring the open one into view, also
  // when the page opens on a later tab. Keyed on the tab so it runs on change.
  const showOpenTab = useCallback(
    (trigger: HTMLButtonElement | null) =>
      trigger?.scrollIntoView?.({ block: "nearest", inline: "nearest" }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tab],
  );

  const initialData = useLoaderData() as Awaited<
    ReturnType<typeof chatbotDetailsLoader>
  >;

  const { id } = useParams();
  const { workspaceSlug } = useWorkspaceParams();
  const token = useAuthToken();
  const isPhone = useMediaQuery(PHONE_QUERY);
  // Beside the tabs on a computer (foldable); a sheet on a phone.
  const [chatOpen, setChatOpen] = useAtom(testChatOpenAtom);
  const [chatSheetOpen, setChatSheetOpen] = useState(false);

  // Memoized so `useAiChat` keeps one transport across renders, the way it did
  // when it derived the path from these two values itself.
  const chatTransport = useMemo(
    () => workspaceChatTransport(workspaceSlug, id ?? ""),
    [workspaceSlug, id],
  );

  if (!id) {
    throw new Error("Chatbot ID is required");
  }

  const { chatbot, isLoading, isError, error } = useChatbot(id, {
    initialData,
  });

  const { items: knowledgeItems } = useChatbotKnowledgeItems(id);

  if (isLoading || !chatbot) {
    return (
      <TwoColumnPageSkeleton
        mainSections={4}
        sidebarSections={3}
        showJSON
        showMetadata
      />
    );
  }

  if (isError) {
    throw error;
  }

  // A record rather than a switch, so adding a tab is a type error here
  // instead of a blank panel at runtime.
  const content: Record<ChatbotDetailTab, ReactNode> = {
    overview: (
      <>
        <ChatbotStatsSection chatbotId={chatbot.id} />
        <AccountList item={chatbot} accounts={chatbot.accounts} />
        <ChatbotNextStepsSection
          item={chatbot}
          knowledgeCount={knowledgeItems?.length}
          onOpenKnowledge={() => openTab("knowledge")}
        />
      </>
    ),
    behaviour: (
      <>
        <ChatbotProfileSection item={chatbot} />
        <ChatbotMessagesSection item={chatbot} />
        <ChatbotHandoffSection item={chatbot} />
        <ChatbotGeneralKnowledgeSection item={chatbot} />
      </>
    ),
    knowledge: (
      <ChatbotCapabilitiesSection item={chatbot} workspace={workspaceSlug} />
    ),
    advanced: (
      <>
        <ChatbotLanguageSection item={chatbot} />
        <ChatbotChannelSection item={chatbot} />
        <ChatbotSettingsSection item={chatbot} />
      </>
    ),
  };

  const chatSide = !isPhone && chatOpen;
  const chat = (
    <AIChatCard
      heading={t("chatbot.chat.heading")}
      subheading={<TestChatNotice />}
      chatbotId={chatbot.id}
      greeting={chatbot.welcomeMessage?.trim() || undefined}
      suggestedReplies={suggestedReplies(
        chatbot.agentProfile as unknown as AgentProfile | undefined,
        chatbot.primaryLanguage,
      )}
      renderInput={<AIChatInput />}
      transport={chatTransport}
      canSubmit={!!token}
      renderHeaderActions={<ChatbotShareDialog chatbotId={chatbot.id} />}
      renderHeaderEnd={
        chatSide && (
          <IconButton
            size="small"
            variant="transparent"
            aria-label={t("chatbot.chat.fold")}
            onClick={() => setChatOpen(false)}
          >
            <IconLayoutSidebarRightCollapse size={16} />
          </IconButton>
        )
      }
      className={clx(isPhone && "h-full rounded-none shadow-none")}
      showKnowledgeSources
    />
  );

  return (
    // The chat lives above the card, so folding Chat thử or closing the
    // phone sheet keeps the conversation (only Bắt đầu lại clears it).
    <AIChatProvider
      chatbotId={chatbot.id}
      transport={chatTransport}
      canSubmit={!!token}
    >
      {/* SingleColumnPage renders the Outlet for each card's edit drawer. */}
      <SingleColumnPage>
        <Tabs
          value={tab}
          onValueChange={openTab}
          className="flex flex-col gap-y-3"
        >
          <ChatbotUnansweredAlert item={chatbot} />
          <ChatbotGeneralSection
            item={chatbot}
            chatButton={
              !chatSide && (
                <Button
                  size="small"
                  variant="secondary"
                  onClick={() =>
                    isPhone ? setChatSheetOpen(true) : setChatOpen(true)
                  }
                >
                  <ChatBubbleLeftRight />
                  {t("chatbot.chat.heading")}
                </Button>
              )
            }
          >
            <Tabs.List>
              {CHATBOT_DETAIL_TABS.map((value) => (
                <Tabs.Trigger
                  key={value}
                  value={value}
                  ref={value === tab ? showOpenTab : undefined}
                >
                  {t(`chatbot.details.tabs.${value}`)}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
          </ChatbotGeneralSection>
          {/* Trying the agent out stays beside every tab, in a narrow column
            (Doop 02b); below xl it drops under the tab. */}
          <div
            className={clx(
              "flex w-full flex-col items-start gap-3",
              chatSide && "xl:grid xl:grid-cols-[minmax(0,_1fr)_340px]",
            )}
          >
            <AnimatedTabsContent
              value={tab}
              className="flex w-full min-w-0 flex-col gap-y-3"
            >
              {content[tab]}
            </AnimatedTabsContent>
            {chatSide && <div className="w-full">{chat}</div>}
          </div>
        </Tabs>
        {isPhone && (
          <TestChatSheet open={chatSheetOpen} onOpenChange={setChatSheetOpen}>
            {chat}
          </TestChatSheet>
        )}
      </SingleColumnPage>
    </AIChatProvider>
  );
}
