import { render, screen } from "@testing-library/react";
import "@/i18n";
import { describe, expect, it } from "vitest";
import { SkillCard } from "./skill-card";

type Skill = Parameters<typeof SkillCard>[0]["skill"];

const skill = (patch: Partial<Skill> = {}): Skill =>
  ({
    id: "s-1",
    name: "Nhận đặt bánh kem",
    description: "Hỏi size, vị, chữ viết, giờ nhận rồi lên đơn.",
    chatbotCount: 2,
    ...patch,
  }) as Skill;

describe("SkillCard", () => {
  it("shows the name, how many agents use it and when to use it", () => {
    render(<SkillCard skill={skill()} />);

    expect(screen.getByText("Nhận đặt bánh kem")).toBeInTheDocument();
    expect(screen.getByText("2 agents")).toBeInTheDocument();
    expect(
      screen.getByText("Hỏi size, vị, chữ viết, giờ nhận rồi lên đơn."),
    ).toBeInTheDocument();
  });

  it("says when no agent uses it", () => {
    render(<SkillCard skill={skill({ chatbotCount: 0 })} />);

    expect(screen.getByText("Not used yet")).toBeInTheDocument();
  });
});
