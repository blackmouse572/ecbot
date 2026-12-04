import { describe, expect, it } from "vitest";
import { guessBusinessType } from "./guess-business-type";

// #256: a clear description must still pick the type when the model is down.
describe("guessBusinessType", () => {
  it.each([
    ["Quán cà phê ở Đà Nẵng, khách hay hỏi menu và đặt bàn", "restaurant"],
    ["A coffee shop in Da Nang, customers book tables", "restaurant"],
    ["Nhà hàng lẩu nướng ở quận 7", "restaurant"],
    ["Tiệm nail và spa gội đầu dưỡng sinh", "beauty"],
    ["Shop quần áo nữ bán online", "fashion"],
    ["Phòng khám nha khoa ở Hà Nội", "healthcare"],
    ["Trung tâm tiếng Anh cho trẻ em", "education"],
    ["Homestay ở Hội An, khách hỏi giá phòng", "hotel"],
    ["Phòng gym và lớp yoga", "fitness"],
    ["Bên mình nhận sét ads + lo page, content, edit media bài qc", "agency"],
    ["Agency chạy quảng cáo Facebook cho shop", "agency"],
    ["A marketing agency that runs ads for small shops", "agency"],
  ])("%s", (text, type) => {
    expect(guessBusinessType(text)).toBe(type);
  });

  // Running ads is ordinary for any shop: agency loses a tie, it never blocks one.
  it.each([
    ["Shop mỹ phẩm có chạy quảng cáo Facebook", "cosmetics"],
    ["Khoá học marketing online", "education"],
    ["Trung tâm tiếng Anh, có lớp marketing", "education"],
    ["Nhà hàng có chạy quảng cáo", "restaurant"],
  ])("lets a concrete type win over agency: %s", (text, type) => {
    expect(guessBusinessType(text)).toBe(type);
  });

  it("does not guess from a vague description", () => {
    expect(guessBusinessType("Mình muốn một trợ lý trả lời khách")).toBeNull();
  });

  it("does not guess when two kinds of business match", () => {
    expect(guessBusinessType("Spa kiêm quán cà phê")).toBeNull();
  });
});
