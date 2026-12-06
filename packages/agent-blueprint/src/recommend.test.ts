import { describe, expect, it } from "vitest";
import { createProfile } from "./profile";
import { recommendSkills, recommendTools } from "./recommend";

const profile = (
  type: Parameters<typeof createProfile>[0],
  goals?: string[],
) => {
  const p = createProfile(type, "vi");
  return goals ? { ...p, goals: goals as typeof p.goals } : p;
};

describe("recommendSkills", () => {
  it("covers each job first, then ends with talk-to-a-person", () => {
    expect(recommendSkills(profile("ecommerce"))).toEqual([
      "product-recommendation",
      "close-order",
      "order-status",
      "refund-policy",
      "prices-promotions",
      "talk-to-a-person",
    ]);
  });

  it("fills spare room with a job's other skills", () => {
    expect(recommendSkills(profile("beauty", ["book_appointments"]))).toEqual([
      "book-appointment",
      "reschedule-cancel-booking",
      "talk-to-a-person",
    ]);
  });

  it("picks the reservation skill for the business type", () => {
    expect(recommendSkills(profile("restaurant", ["reservations"]))[0]).toBe(
      "table-reservation",
    );
    expect(recommendSkills(profile("hotel", ["reservations"]))[0]).toBe(
      "room-booking",
    );
  });

  it("asks an education centre's leads to enrol", () => {
    expect(recommendSkills(profile("education", ["capture_leads"]))[0]).toBe(
      "course-enrollment",
    );
    expect(recommendSkills(profile("finance", ["capture_leads"]))[0]).toBe(
      "consultation-request",
    );
  });

  it("never lists more than six", () => {
    const all = [
      "recommend",
      "take_orders",
      "order_status",
      "after_sales",
      "promotions",
      "book_appointments",
      "capture_leads",
    ];
    expect(recommendSkills(profile("ecommerce", all))).toHaveLength(6);
  });

  it("has nothing for a personal assistant", () => {
    expect(recommendSkills(profile("personal_scheduling"))).toEqual([]);
  });
});

describe("recommendTools", () => {
  it("suggests an order tool to a shop that takes orders", () => {
    expect(recommendTools(profile("ecommerce"))).toEqual([
      "kiotviet",
      "googlesheets",
    ]);
  });

  it("suggests a calendar for bookings", () => {
    expect(recommendTools(profile("beauty"))).toEqual(["googlecalendar"]);
  });

  it("suggests a lead sheet or CRM for leads, at most three tools", () => {
    expect(recommendTools(profile("real_estate"))).toEqual([
      "googlesheets",
      "googlecalendar",
      "hubspot",
    ]);
  });

  it("suggests a personal assistant's own tool", () => {
    expect(recommendTools(profile("personal_email"))).toEqual(["gmail"]);
  });
});
