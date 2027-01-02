import { describe, expect, it } from "vitest";
import { applyIssues, canFixApplyFailure, fixApplyFailureMessage, summarizeApplyFailure } from "../src/core/apply-failure";

const hook = `
[STARTED] Running tasks for staged files...
[FAILED] eslint --fix --max-warnings=9999 --cache --cache-location .eslintcache ".cockpit/previews/components-layout-AdminLayout-tsx-AdminLayout.tsx" "components/homepage/CallToAction.tsx"
husky - pre-commit script failed (code 1)

/Users/richardlovell/Library/Caches/cockpit/c1189e53d1e0/apply/.cockpit/previews/components-layout-AdminLayout-tsx-AdminLayout.tsx
  8:15  error  Do not pass children as props. Instead, nest children between the opening and closing tags  react/no-children-prop

/Users/richardlovell/Library/Caches/cockpit/c1189e53d1e0/apply/.cockpit/previews/components-ui-accordion-tsx-Accordion.tsx
  11:55  error  \`'\` can be escaped with \`&apos;\`, \`&lsquo;\`, \`&#39;\`, \`&rsquo;\`  react/no-unescaped-entities

✖ 2 problems (2 errors, 0 warnings)
`;

describe("apply failure summary", () => {
  it("lists hook errors by project path", () => {
    expect(applyIssues(hook)).toEqual([
      {
        file: ".cockpit/previews/components-layout-AdminLayout-tsx-AdminLayout.tsx",
        line: 8,
        rule: "react/no-children-prop",
        message: "Do not pass children as props. Instead, nest children between the opening and closing tags",
      },
      {
        file: ".cockpit/previews/components-ui-accordion-tsx-Accordion.tsx",
        line: 11,
        rule: "react/no-unescaped-entities",
        message: "`'` can be escaped with `&apos;`, `&lsquo;`, `&#39;`, `&rsquo;`",
      },
    ]);
    const summary = summarizeApplyFailure(hook);
    expect(summary.text).toContain(".cockpit/previews/components-layout-AdminLayout-tsx-AdminLayout.tsx:8");
    expect(summary.text).not.toContain("eslint --fix");
    expect(canFixApplyFailure(hook)).toBe(true);
    expect(fixApplyFailureMessage(hook)).toContain("nest children");
    expect(fixApplyFailureMessage(hook)).not.toContain("eslint --fix");
  });

  it("keeps a non-hook failure as it is", () => {
    const message = "Wait for the current change to finish before applying.";
    expect(applyIssues(message)).toEqual([]);
    expect(summarizeApplyFailure(message).text).toBe(message);
    expect(canFixApplyFailure(message)).toBe(false);
  });
});
