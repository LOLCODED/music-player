import { isNewer } from "./version";

test.each([
  ["1.5.0", "1.4.9", true],
  ["1.10.0", "1.9.9", true],
  ["1.4.1", "1.4.1", false],
  ["1.4.0", "1.4.1", false],
  ["../../etc", "1.4.1", false],
  [null, "1.4.1", false],
])("isNewer(%s, %s) is %s", (candidate, current, expected) => {
  expect(isNewer(candidate, current)).toBe(expected);
});
