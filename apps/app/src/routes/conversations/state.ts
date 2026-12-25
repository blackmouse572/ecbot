import { atomWithStorage } from "jotai/utils";

// Whether the customer side panel is open. Persisted so the operator's choice
// survives switching between conversation threads (issue #246). Desktop only —
// small screens default collapsed via useConversationSidebar.
export const conversationSidebarOpenAtom = atomWithStorage<boolean>(
  "conversations.customerSidebarOpen",
  true,
  undefined,
  { getOnInit: true },
);

// Whether Hội thoại's second column (Lọc nhanh, Kênh, Agent) is open on
// desktop. Persisted, like the customer panel.
// Read on first render, so a folded column doesn't open and slide shut on load.
export const filterColumnOpenAtom = atomWithStorage<boolean>(
  "conversations.filterColumnOpen",
  true,
  undefined,
  { getOnInit: true },
);
