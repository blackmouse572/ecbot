import { atomWithStorage } from "jotai/utils";

// Whether Chat thử stays open beside the agent page's tabs on a computer.
// Folding it turns it into a Chat thử button in the header; the browser
// remembers the choice (Doop 02b).
export const testChatOpenAtom = atomWithStorage<boolean>(
  "chatbot.testChatOpen",
  true,
);
