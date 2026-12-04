import type { BusinessTypeId } from "./business-types";
import type { GoalId } from "./libraries";
import type { AgentProfile } from "./profile";

const MAX_SKILLS = 6;
const MAX_TOOLS = 3;
const ALWAYS_SKILL = "talk-to-a-person";

/** Builtin skill template slugs for each goal, the most useful first. */
function skillsFor(goal: GoalId, type: BusinessTypeId): string[] {
  switch (goal) {
    case "recommend":
      return ["product-recommendation", "upsell", "cross-sell"];
    case "take_orders":
      return ["close-order", "shipping-delivery", "unclosed-order-followup"];
    case "order_status":
      return ["order-status"];
    case "after_sales":
      return ["refund-policy", "warranty-exchange", "complaint-handling"];
    case "promotions":
      return ["prices-promotions"];
    case "book_appointments":
      return ["book-appointment", "reschedule-cancel-booking"];
    case "reservations":
      return [
        type === "hotel" ? "room-booking" : "table-reservation",
        "reschedule-cancel-booking",
      ];
    case "capture_leads":
    case "qualify_leads":
      return [
        type === "education" ? "course-enrollment" : "consultation-request",
      ];
    default:
      return [];
  }
}

/** Marketplace toolkit slugs for each goal. */
const TOOLS: Partial<Record<GoalId, string[]>> = {
  take_orders: ["kiotviet", "googlesheets"],
  order_status: ["kiotviet"],
  book_appointments: ["googlecalendar"],
  reservations: ["googlecalendar"],
  capture_leads: ["googlesheets", "hubspot"],
  qualify_leads: ["googlesheets", "hubspot"],
  manage_schedule: ["googlecalendar"],
  triage_email: ["gmail"],
  track_tasks: ["notion"],
  log_contacts: ["hubspot"],
};

// Takes each list's first entry before anyone's second, so a short list still
// covers every job the agent was given.
function roundRobin(lists: string[][], max: number): string[] {
  const out: string[] = [];
  for (let i = 0; out.length < max && lists.some((l) => i < l.length); i++) {
    for (const list of lists) {
      const slug = list[i];
      if (slug && !out.includes(slug) && out.length < max) out.push(slug);
    }
  }
  return out;
}

/** Skill templates worth adding to a new agent, from the jobs it was given. */
export function recommendSkills(profile: AgentProfile): string[] {
  const lists = profile.goals.map((g) => skillsFor(g, profile.businessType));
  if (!lists.some((l) => l.length)) return [];
  return [...roundRobin(lists, MAX_SKILLS - 1), ALWAYS_SKILL];
}

/** Marketplace tools worth connecting for a new agent's jobs. */
export function recommendTools(profile: Pick<AgentProfile, "goals">): string[] {
  return roundRobin(
    profile.goals.map((g) => TOOLS[g] ?? []),
    MAX_TOOLS,
  );
}
