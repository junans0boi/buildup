import { expect, test } from "vitest";
import { metalOf } from "./PlayerCard";

test("강화 금속색: 1강 기본, 2~4 동, 5~7 은, 8+ 금", () => {
  expect([1, 2, 4, 5, 7, 8, 10, 11, 13].map(metalOf)).toEqual(["", "bronze", "bronze", "silver", "silver", "gold", "gold", "plat", "plat"]);
});
