import type { ChatbotGetDetailResponseDto } from "@repo/client";
import { type FC, useState } from "react";
import { ChatbotSkillsTab } from "../../components/chatbot-skills-tab";
import { ChatbotToolInvocations } from "../../components/chatbot-tool-invocations";
import { ChatbotToolsTab } from "../../components/chatbot-tools-tab";
import { ChatbotRAGSection } from "./chatbot-rag-section";

type ChatbotCapabilitiesSectionProps = {
  item: ChatbotGetDetailResponseDto;
  workspace: string;
};

/**
 * The Kiến thức tab on one level (Doop 02d): knowledge, tools and Quy trình
 * stacked, each card titled with its count and its own Add, so an empty one
 * shows without opening anything.
 */
export const ChatbotCapabilitiesSection: FC<
  ChatbotCapabilitiesSectionProps
> = ({ item, workspace }) => {
  const [invocationsOpen, setInvocationsOpen] = useState(false);

  return (
    <>
      <ChatbotRAGSection item={item} />
      <ChatbotToolsTab
        chatbotId={item.id}
        workspace={workspace}
        onOpenInvocations={() => setInvocationsOpen(true)}
      />
      <ChatbotSkillsTab chatbotId={item.id} workspace={workspace} />
      <ChatbotToolInvocations
        chatbotId={item.id}
        workspace={workspace}
        open={invocationsOpen}
        onOpenChange={setInvocationsOpen}
      />
    </>
  );
};
