import { describe, expect, it } from "vitest";
import {
  moveStep,
  removeStep,
  stepsError,
  updateStep,
  withStep,
  toStepDtos,
  waitHours,
  withMessageAdded,
  withMessageRemoved,
  type StepFormData,
} from "./steps";

const step = (s: Omit<StepFormData, "key">, key = s.type): StepFormData => ({
  key,
  ...s,
});

describe("stepsError", () => {
  it("needs a Gửi tin somewhere, branches included", () => {
    expect(stepsError([step({ type: "WAIT", hours: 2 })])).toBe("noSend");
    expect(
      stepsError([
        step({
          type: "IF_REPLIED",
          yes: [],
          no: [step({ type: "SEND", message: 0 })],
        }),
      ]),
    ).toBeNull();
  });

  it("asks for a label on Gắn nhãn and whole hours on Chờ", () => {
    const send = step({ type: "SEND", message: 0 });

    expect(stepsError([send, step({ type: "TAG" })])).toBe("tag");
    expect(stepsError([step({ type: "WAIT", hours: 0 }), send])).toBe("hours");
    expect(stepsError([step({ type: "WAIT", hours: 721 }), send])).toBe(
      "hours",
    );
  });

  it("counts branch steps toward the 20 step cap", () => {
    const many = Array.from({ length: 19 }, (_, i) =>
      step({ type: "HANDOVER" }, `h${i}`),
    );

    const branch = step({
      type: "IF_REPLIED",
      yes: [],
      no: [step({ type: "SEND", message: 0 })],
    });

    expect(stepsError([...many, branch])).toBe("max");
  });
});

describe("messages and steps", () => {
  it("sends an added Tin to whoever has not replied, a day later", () => {
    const steps = withMessageAdded([step({ type: "SEND", message: 0 })], 1);

    expect(toStepDtos(steps)).toEqual([
      { type: "SEND", message: 0 },
      { type: "WAIT", hours: 24 },
      { type: "IF_REPLIED", yes: [], no: [{ type: "SEND", message: 1 }] },
    ]);
  });

  it("drops the removed Tin's sends and renumbers the later ones", () => {
    const steps = [
      step({ type: "SEND", message: 0 }),
      step({
        type: "IF_REPLIED",
        yes: [step({ type: "SEND", message: 2 }, "s2")],
        no: [step({ type: "SEND", message: 1 }, "s1")],
      }),
    ];

    expect(toStepDtos(withMessageRemoved(steps, 1))).toEqual([
      { type: "SEND", message: 0 },
      { type: "IF_REPLIED", yes: [{ type: "SEND", message: 1 }], no: [] },
    ]);
  });

  it("undoes what adding the Tin put in", () => {
    const start = [step({ type: "SEND", message: 0 })];

    expect(withMessageRemoved(withMessageAdded(start, 1), 1)).toEqual(start);
  });

  it("takes the Chờ of a middle Tin with it", () => {
    const start = [step({ type: "SEND", message: 0 })];
    const three = withMessageAdded(withMessageAdded(start, 1), 2);

    expect(toStepDtos(withMessageRemoved(three, 1))).toEqual([
      { type: "SEND", message: 0 },
      { type: "WAIT", hours: 24 },
      { type: "IF_REPLIED", yes: [], no: [{ type: "SEND", message: 1 }] },
    ]);
  });
});

describe("waitHours", () => {
  it("adds up the Chờ before a later send, into branches", () => {
    const steps = [
      step({ type: "WAIT", hours: 1 }, "w1"),
      step({ type: "SEND", message: 0 }),
      step({ type: "WAIT", hours: 30 }, "w2"),
      step({
        type: "IF_REPLIED",
        yes: [],
        no: [
          step({ type: "WAIT", hours: 20 }, "w3"),
          step({ type: "SEND", message: 1 }),
        ],
      }),
      step({ type: "WAIT", hours: 5 }, "w4"),
    ];

    // w4 has no send after it, so it has nothing to warn about.
    expect(waitHours(steps)).toEqual(
      new Map([
        ["w1", 1],
        ["w2", 31],
        ["w3", 51],
      ]),
    );
  });
});

describe("editing steps", () => {
  const branch = step({
    type: "IF_REPLIED",
    yes: [],
    no: [step({ type: "TAG" }, "t1")],
  });

  const steps = [step({ type: "SEND", message: 0 }, "s0"), branch];

  it("changes a step anywhere, branches included", () => {
    expect(updateStep(steps, "t1", { tagId: "x" })[1].no?.[0].tagId).toBe("x");
  });

  it("removes a step anywhere", () => {
    expect(removeStep(steps, "t1")[1].no).toEqual([]);
    expect(removeStep(steps, "s0").map((s) => s.key)).toEqual(["IF_REPLIED"]);
  });

  it("adds at the end, or at the end of a branch", () => {
    const wait = step({ type: "WAIT", hours: 2 }, "w");

    expect(withStep(steps, wait).at(-1)?.key).toBe("w");
    expect(
      withStep(steps, wait, { key: "IF_REPLIED", side: "yes" })[1].yes,
    ).toEqual([wait]);
  });

  it("moves a step up or down, staying in its list", () => {
    expect(moveStep(steps, "s0", 1).map((s) => s.key)).toEqual([
      "IF_REPLIED",
      "s0",
    ]);
    expect(moveStep(steps, "s0", -1)).toBe(steps);
  });
});
