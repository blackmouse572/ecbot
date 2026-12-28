import { useChatbots } from "@/hooks/api/chatbot";
import { useConversations } from "@/hooks/api/conversations";
import {
  ACTIVE_CHATBOT_COUNT_QUERY,
  STATS_COUNT_QUERY,
} from "@/routes/dashboard/constants";
import { ChangelogMoment } from "@/components/changelog";
import {
  TokenCreditDialog,
  usePendingTokenCredit,
} from "@/components/token-credit";
import { PushAsk } from "@/components/push-ask/push-ask";
import { Can } from "@repo/auth";
import type { FC, ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ROUTES } from "@/routes/constants";
import { OVERLAY_ROUTE } from "./constants";
import { FirstAgentTour } from "./first-agent-tour";
import { FirstConversationCelebration } from "./first-conversation-celebration";
import { OnboardingTour } from "./onboarding-tour";
import { useFirstAgentMoment } from "./use-first-agent-moment";
import { useGuideMoment } from "./use-guide-moment";

const countOf = (query: {
  count: number;
  isLoading: boolean;
  isError: boolean;
}) => (query.isLoading || query.isError ? undefined : query.count);

/** What's new, and over it a top-up note from our team when one waits. */
const Announcements: FC<{ next?: ReactNode }> = ({ next }) => {
  const { credit, close } = usePendingTokenCredit();
  return (
    <ChangelogMoment
      next={next}
      stacked={
        credit && (
          <TokenCreditDialog
            key={credit.id}
            notification={credit}
            celebrate
            onClose={close}
          />
        )
      }
    />
  );
};

const Moments: FC = () => {
  const { pathname } = useLocation();
  const chatbots = useChatbots(STATS_COUNT_QUERY);
  const active = useChatbots(ACTIVE_CHATBOT_COUNT_QUERY);
  const conversations = useConversations(STATS_COUNT_QUERY);
  const [tour, endTour] = useGuideMoment("tour", countOf(active));
  const [firstAgent, endFirstAgent] = useFirstAgentMoment(
    countOf(chatbots),
    pathname.endsWith(`/${ROUTES.Dashboard}`),
  );
  const [celebrate, endCelebrate] = useGuideMoment(
    "firstConversation",
    countOf(conversations),
  );

  // Wait for the builder or a form opened over the page to close.
  if (OVERLAY_ROUTE.test(pathname)) return null;
  if (celebrate) return <FirstConversationCelebration onClose={endCelebrate} />;
  if (tour) return <OnboardingTour onClose={endTour} />;
  if (firstAgent === "open") return <FirstAgentTour onClose={endFirstAgent} />;
  // A new workspace's checklist is still drawing the row the card points at.
  if (firstAgent === "waiting") return null;
  // While the counts load, a tour may still be about to open. A failed
  // count opens no tour, so it does not hold back What's new.
  if (chatbots.isLoading || active.isLoading || conversations.isLoading)
    return null;
  return <Announcements next={<PushAsk />} />;
};

/** One moment at a time. For whoever sets up agents: a card pointing a new
 * workspace at creating its first agent, the tour after the first
 * agent goes live and the note when the first conversation arrives come
 * first. Everyone gets What's new when something shipped since they looked,
 * with a top-up note from our team stacked over it, and on a visit with
 * nothing else, is asked once to allow notifications. */
export const GuideMoments: FC = () => (
  <>
    <Can I="manage" a="CHATBOT">
      <Moments />
    </Can>
    <Can not I="manage" a="CHATBOT">
      <Announcements next={<PushAsk />} />
    </Can>
  </>
);
