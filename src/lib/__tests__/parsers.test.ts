import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatMyr, parseMyrAmountToSen } from "../money.ts";
import { matchCategory, parseTransactedAt } from "../parsers.ts";
import { formatDateKey, getDayRange, getWeekRange } from "../timezone.ts";
import {
  buildAppleShortcutPlist,
  buildShareableTemplateShortcutPlist,
  parseRawApplePayInput,
} from "../apple-shortcut-generator.ts";

describe("parseMyrAmountToSen", () => {
  it("parses plain numbers and numeric strings", () => {
    assert.equal(parseMyrAmountToSen(12.5), 1250);
    assert.equal(parseMyrAmountToSen("18.90"), 1890);
    assert.equal(parseMyrAmountToSen("1,234.56"), 123456);
    assert.equal(parseMyrAmountToSen(5), 500);
  });

  it("parses MYR and RM formatted Apple Shortcuts strings", () => {
    assert.equal(parseMyrAmountToSen("RM 12.50"), 1250);
    assert.equal(parseMyrAmountToSen("RM12.50"), 1250);
    assert.equal(parseMyrAmountToSen("MYR 88.40"), 8840);
    assert.equal(parseMyrAmountToSen("MYR 1,450.00"), 145000);
    assert.equal(parseMyrAmountToSen("rm 4.9"), 490);
  });

  it("rejects zero, negative, empty, or invalid inputs", () => {
    assert.equal(parseMyrAmountToSen(0), null);
    assert.equal(parseMyrAmountToSen(-10), null);
    assert.equal(parseMyrAmountToSen("-RM 10.00"), null);
    assert.equal(parseMyrAmountToSen(""), null);
    assert.equal(parseMyrAmountToSen("abc"), null);
    assert.equal(parseMyrAmountToSen(null), null);
  });
});

describe("formatMyr", () => {
  it("formats sen values with RM prefix and two decimals", () => {
    assert.equal(formatMyr(0), "RM 0.00");
    assert.equal(formatMyr(1250), "RM 12.50");
    assert.equal(formatMyr(123456), "RM 1,234.56");
  });
});

describe("matchCategory", () => {
  const cats = [
    { id: "1", name: "Grocery", isArchived: 0 },
    { id: "2", name: "Food", isArchived: 0 },
    { id: "3", name: "Personal Spending", isArchived: 0 },
    { id: "4", name: "Others", isArchived: 0 },
  ];

  it("matches case-insensitively and ignores emojis", () => {
    assert.equal(matchCategory("Grocery", cats)?.id, "1");
    assert.equal(matchCategory("grocery", cats)?.id, "1");
    assert.equal(matchCategory("🛒 Grocery", cats)?.id, "1");
    assert.equal(matchCategory("🍜 Food", cats)?.id, "2");
  });

  it("matches plurals and prefix shorthand", () => {
    assert.equal(matchCategory("Groceries", cats)?.id, "1");
    assert.equal(matchCategory("Personal", cats)?.id, "3");
    assert.equal(matchCategory("Other", cats)?.id, "4");
  });

  it("returns null for empty or unknown values", () => {
    assert.equal(matchCategory("", cats), null);
    assert.equal(matchCategory("Uncategorized", cats), null);
    assert.equal(matchCategory("RandomXYZ", cats), null);
  });
});

describe("parseTransactedAt & timezone", () => {
  it("parses ISO strings and epoch timestamps", () => {
    const iso = "2026-12-02T10:30:00+08:00";
    assert.equal(parseTransactedAt(iso), Date.parse(iso));
    assert.equal(parseTransactedAt(1700000000), 1700000000000);
  });

  it("computes MYT day and week windows accurately", () => {
    // 2026-12-02 01:30 MYT is 2026-12-01 17:30 UTC
    const ms = Date.parse("2026-12-02T01:30:00+08:00");
    assert.equal(formatDateKey(ms, "Asia/Kuala_Lumpur"), "2026-12-02");
    const day = getDayRange(ms, "Asia/Kuala_Lumpur");
    assert.equal(day.start, Date.parse("2026-12-02T00:00:00+08:00"));
    assert.equal(day.end, Date.parse("2026-12-02T23:59:59.999+08:00"));

    // 2026-12-02 is Wednesday -> Monday is 2026-11-30
    const week = getWeekRange(ms, "Asia/Kuala_Lumpur");
    assert.equal(week.start, Date.parse("2026-11-30T00:00:00+08:00"));
  });
});

describe("Apple Shortcut generator & raw input parser", () => {
  it("parses negative Apple Wallet debits when allowAbsolute is enabled", () => {
    assert.equal(parseMyrAmountToSen("-RM 12.50", { allowAbsolute: true }), 1250);
    assert.equal(parseMyrAmountToSen("−18.90", { allowAbsolute: true }), 1890);
    assert.equal(parseMyrAmountToSen("RM\u00A024.00", { allowAbsolute: true }), 2400);
    assert.equal(parseMyrAmountToSen("15.50 MYR", { allowAbsolute: true }), 1550);
  });

  it("parses 3-line and pipe-separated Apple Pay text inputs in any line order", () => {
    assert.deepEqual(
      parseRawApplePayInput("RM 18.50\nZus Coffee\nMaybank Visa"),
      {
        amount: "RM 18.50",
        merchant: "Zus Coffee",
        card: "Maybank Visa",
      }
    );

    assert.deepEqual(
      parseRawApplePayInput("Jaya Grocer\n-RM 34.80\nMaybank Visa"),
      {
        amount: "-RM 34.80",
        merchant: "Jaya Grocer",
        card: "Maybank Visa",
      }
    );

    assert.deepEqual(parseRawApplePayInput("34.80 | Jaya Grocer | CIMB"), {
      amount: "34.80",
      merchant: "Jaya Grocer",
      card: "CIMB",
    });

    assert.deepEqual(parseRawApplePayInput("RM 12.00 at FamilyMart"), {
      amount: "RM 12.00",
      merchant: "FamilyMart",
    });
  });

  it("builds a valid Apple Shortcuts XML plist with webhook, key, and categories", () => {
    const xml = buildAppleShortcutPlist({
      webhookUrl: "https://fintrack.vercel.app/api/v1/transactions/apple-pay",
      apiKey: "ft_live_test123",
      categories: ["Grocery", "Food", "Personal Spending", "Others"],
    });

    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.ok(xml.includes("<plist version=\"1.0\">"));
    assert.ok(xml.includes("is.workflow.actions.list"));
    assert.ok(xml.includes("is.workflow.actions.choosefromlist"));
    assert.ok(xml.includes("is.workflow.actions.downloadurl"));
    assert.ok(xml.includes("is.workflow.actions.getvalueforkey"));
    assert.ok(xml.includes("is.workflow.actions.notification"));
    assert.ok(xml.includes("https://fintrack.vercel.app/api/v1/transactions/apple-pay"));
    assert.ok(xml.includes("Bearer ft_live_test123"));
    assert.ok(xml.includes("ExtensionInput"));
    assert.ok(xml.includes("Personal Spending"));
  });

  it("builds a secret-free shareable template plist with Import Questions", () => {
    const xml = buildShareableTemplateShortcutPlist({
      webhookUrl: "https://fintrack.vercel.app/api/v1/transactions/apple-pay",
      categories: ["Grocery", "Food", "Personal Spending", "Others"],
    });

    assert.ok(xml.includes("WFWorkflowImportQuestions"));
    assert.ok(xml.includes("WFTextActionText"));
    assert.ok(xml.includes("is.workflow.actions.gettext"));
    assert.ok(!xml.includes("ft_live_"));
    assert.ok(xml.includes("Bearer "));
  });
});
