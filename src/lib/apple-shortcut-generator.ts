import crypto from "node:crypto";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function plistValue(val: unknown, indent = 1): string {
  const pad = "\t".repeat(indent);
  const innerPad = "\t".repeat(indent + 1);

  if (typeof val === "boolean") {
    return val ? `${pad}<true/>` : `${pad}<false/>`;
  }
  if (typeof val === "number") {
    return Number.isInteger(val)
      ? `${pad}<integer>${val}</integer>`
      : `${pad}<real>${val}</real>`;
  }
  if (typeof val === "string") {
    return `${pad}<string>${escapeXml(val)}</string>`;
  }
  if (Array.isArray(val)) {
    if (val.length === 0) return `${pad}<array/>`;
    const items = val.map((item) => plistValue(item, indent + 1)).join("\n");
    return `${pad}<array>\n${items}\n${pad}</array>`;
  }
  if (val && typeof val === "object") {
    const entries = Object.entries(val as Record<string, unknown>);
    if (entries.length === 0) return `${pad}<dict/>`;
    const body = entries
      .map(
        ([k, v]) =>
          `${innerPad}<key>${escapeXml(k)}</key>\n${plistValue(v, indent + 1)}`
      )
      .join("\n");
    return `${pad}<dict>\n${body}\n${pad}</dict>`;
  }
  return `${pad}<string></string>`;
}

function tokenString(
  str: string,
  attachmentsByRange?: Record<string, Record<string, unknown>>
) {
  const value: Record<string, unknown> = { string: str };
  if (attachmentsByRange) {
    value.attachmentsByRange = attachmentsByRange;
  }
  return {
    Value: value,
    WFSerializationType: "WFTextTokenString",
  };
}

function outputRef(outputUUID: string, outputName: string) {
  return {
    Value: {
      OutputUUID: outputUUID,
      OutputName: outputName,
      Type: "ActionOutput",
    },
    WFSerializationType: "WFTextTokenAttachment",
  };
}

function dictStringItem(
  key: string,
  valueToken: ReturnType<typeof tokenString>
) {
  return {
    WFItemType: 0,
    WFKey: tokenString(key),
    WFValue: valueToken,
  };
}

export interface GenerateShortcutOptions {
  webhookUrl: string;
  apiKey: string;
  categories: string[];
}

/**
 * Generates an unsigned Apple Shortcuts XML property list (.shortcut) ready to
 * be converted and signed on macOS with `plutil` + `shortcuts sign`.
 *
 * Workflow:
 * 1. List of active MYR spending categories
 * 2. Choose from List ("Category for this expense?")
 * 3. POST JSON { raw: Shortcut Input, category: Chosen Item } with Bearer key
 * 4. Extract `notification` field from response JSON
 * 5. Show Notification with the logged MYR amount & updated daily total
 */
export function buildAppleShortcutPlist(
  options: GenerateShortcutOptions
): string {
  const listUuid = crypto.randomUUID().toUpperCase();
  const chooseUuid = crypto.randomUUID().toUpperCase();
  const httpUuid = crypto.randomUUID().toUpperCase();
  const dictValUuid = crypto.randomUUID().toUpperCase();
  const notifUuid = crypto.randomUUID().toUpperCase();

  const categoryList =
    options.categories.length > 0
      ? options.categories
      : ["Grocery", "Food", "Personal Spending", "Others"];

  const OBJ_PLACEHOLDER = "\uFFFC";

  const root = {
    WFWorkflowMinimumClientVersion: 900,
    WFWorkflowMinimumClientVersionString: "900",
    WFWorkflowClientVersion: "2302.0.4",
    WFWorkflowHasShortcutInputVariables: true,
    WFWorkflowIcon: {
      WFWorkflowIconStartColor: 4292093695, // Emerald Green
      WFWorkflowIconGlyphNumber: 59511,
    },
    WFWorkflowTypes: ["NCWidget", "WatchKit"],
    WFWorkflowInputContentItemClasses: [
      "WFStringContentItem",
      "WFDictionaryContentItem",
      "WFGenericFileContentItem",
    ],
    WFWorkflowActions: [
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.list",
        WFWorkflowActionParameters: {
          UUID: listUuid,
          WFItems: categoryList,
        },
      },
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.choosefromlist",
        WFWorkflowActionParameters: {
          UUID: chooseUuid,
          WFChooseFromListActionPrompt: "Category for this expense?",
          WFInput: outputRef(listUuid, "List"),
        },
      },
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.downloadurl",
        WFWorkflowActionParameters: {
          UUID: httpUuid,
          WFURL: options.webhookUrl,
          WFHTTPMethod: "POST",
          ShowHeaders: true,
          WFHTTPHeaders: {
            Value: {
              WFDictionaryFieldValueItems: [
                dictStringItem(
                  "Authorization",
                  tokenString(`Bearer ${options.apiKey}`)
                ),
              ],
            },
            WFSerializationType: "WFDictionaryFieldValue",
          },
          WFHTTPBodyType: "JSON",
          WFJSONValues: {
            Value: {
              WFDictionaryFieldValueItems: [
                dictStringItem(
                  "raw",
                  tokenString(OBJ_PLACEHOLDER, {
                    "{0, 1}": { Type: "ExtensionInput" },
                  })
                ),
                dictStringItem(
                  "category",
                  tokenString(OBJ_PLACEHOLDER, {
                    "{0, 1}": {
                      OutputUUID: chooseUuid,
                      OutputName: "Chosen Item",
                      Type: "ActionOutput",
                    },
                  })
                ),
              ],
            },
            WFSerializationType: "WFDictionaryFieldValue",
          },
        },
      },
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.getvalueforkey",
        WFWorkflowActionParameters: {
          UUID: dictValUuid,
          WFDictionaryKey: "notification",
          WFInput: outputRef(httpUuid, "Contents of URL"),
        },
      },
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.notification",
        WFWorkflowActionParameters: {
          UUID: notifUuid,
          WFNotificationActionTitle: "FinTrack",
          WFNotificationActionBody: tokenString(OBJ_PLACEHOLDER, {
            "{0, 1}": {
              OutputUUID: dictValUuid,
              OutputName: "Dictionary Value",
              Type: "ActionOutput",
            },
          }),
        },
      },
    ],
  };

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    plistValue(root, 0),
    "</plist>",
    "",
  ].join("\n");
}

/**
 * Generates a reusable, secret-free template `.shortcut` XML plist using
 * Apple's native WFWorkflowImportQuestions. When signed once on Mac and
 * published inside FinTrack, anyone (you or your wife) can tap to install on
 * iPhone and iOS will prompt them to paste their own personal API key.
 */
export function buildShareableTemplateShortcutPlist(options: {
  webhookUrl: string;
  categories: string[];
}): string {
  const keyTextUuid = crypto.randomUUID().toUpperCase();
  const listUuid = crypto.randomUUID().toUpperCase();
  const chooseUuid = crypto.randomUUID().toUpperCase();
  const httpUuid = crypto.randomUUID().toUpperCase();
  const dictValUuid = crypto.randomUUID().toUpperCase();
  const notifUuid = crypto.randomUUID().toUpperCase();

  const categoryList =
    options.categories.length > 0
      ? options.categories
      : ["Grocery", "Food", "Personal Spending", "Others"];

  const OBJ_PLACEHOLDER = "\uFFFC";

  const root = {
    WFWorkflowMinimumClientVersion: 900,
    WFWorkflowMinimumClientVersionString: "900",
    WFWorkflowClientVersion: "2302.0.4",
    WFWorkflowHasShortcutInputVariables: true,
    WFWorkflowIcon: {
      WFWorkflowIconStartColor: 4292093695,
      WFWorkflowIconGlyphNumber: 59511,
    },
    WFWorkflowTypes: ["NCWidget", "WatchKit"],
    WFWorkflowInputContentItemClasses: [
      "WFStringContentItem",
      "WFDictionaryContentItem",
      "WFGenericFileContentItem",
    ],
    WFWorkflowImportQuestions: [
      {
        ActionIndex: 0,
        Category: "Parameter",
        DefaultValue: "",
        ParameterKey: "WFTextActionText",
        Text: "Paste your personal FinTrack API Key (from Apple Pay Setup → Copy API Key)",
      },
    ],
    WFWorkflowActions: [
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.gettext",
        WFWorkflowActionParameters: {
          UUID: keyTextUuid,
          CustomOutputName: "API_KEY",
          WFTextActionText: "",
        },
      },
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.list",
        WFWorkflowActionParameters: {
          UUID: listUuid,
          WFItems: categoryList,
        },
      },
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.choosefromlist",
        WFWorkflowActionParameters: {
          UUID: chooseUuid,
          WFChooseFromListActionPrompt: "Category for this expense?",
          WFInput: outputRef(listUuid, "List"),
        },
      },
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.downloadurl",
        WFWorkflowActionParameters: {
          UUID: httpUuid,
          WFURL: options.webhookUrl,
          WFHTTPMethod: "POST",
          ShowHeaders: true,
          WFHTTPHeaders: {
            Value: {
              WFDictionaryFieldValueItems: [
                dictStringItem(
                  "Authorization",
                  tokenString(`Bearer ${OBJ_PLACEHOLDER}`, {
                    "{7, 1}": {
                      OutputUUID: keyTextUuid,
                      OutputName: "API_KEY",
                      Type: "ActionOutput",
                    },
                  })
                ),
              ],
            },
            WFSerializationType: "WFDictionaryFieldValue",
          },
          WFHTTPBodyType: "JSON",
          WFJSONValues: {
            Value: {
              WFDictionaryFieldValueItems: [
                dictStringItem(
                  "raw",
                  tokenString(OBJ_PLACEHOLDER, {
                    "{0, 1}": { Type: "ExtensionInput" },
                  })
                ),
                dictStringItem(
                  "category",
                  tokenString(OBJ_PLACEHOLDER, {
                    "{0, 1}": {
                      OutputUUID: chooseUuid,
                      OutputName: "Chosen Item",
                      Type: "ActionOutput",
                    },
                  })
                ),
              ],
            },
            WFSerializationType: "WFDictionaryFieldValue",
          },
        },
      },
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.getvalueforkey",
        WFWorkflowActionParameters: {
          UUID: dictValUuid,
          WFDictionaryKey: "notification",
          WFInput: outputRef(httpUuid, "Contents of URL"),
        },
      },
      {
        WFWorkflowActionIdentifier: "is.workflow.actions.notification",
        WFWorkflowActionParameters: {
          UUID: notifUuid,
          WFNotificationActionTitle: "FinTrack",
          WFNotificationActionBody: tokenString(OBJ_PLACEHOLDER, {
            "{0, 1}": {
              OutputUUID: dictValUuid,
              OutputName: "Dictionary Value",
              Type: "ActionOutput",
            },
          }),
        },
      },
    ],
  };

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    plistValue(root, 0),
    "</plist>",
    "",
  ].join("\n");
}

/**
 * Parses a compact multi-line or pipe-delimited string sent by the generated
 * FinTrack Apple Shortcut (e.g. "RM 18.50\nZus Coffee\nMaybank Visa").
 *
 * Order-independent: automatically detects whichever line contains the MYR
 * amount even if Merchant was placed on line 1 or a field was blank.
 */
export function parseRawApplePayInput(raw: unknown): {
  amount?: string;
  merchant?: string;
  card?: string;
} {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return { amount: String(Math.abs(raw)) };
  }
  if (typeof raw !== "string") return {};
  const trimmed = raw
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/[\u00A0\u202F]/g, " ")
    .trim();
  if (!trimmed) return {};

  const parts = (
    trimmed.includes("\n")
      ? trimmed.split(/\r?\n/)
      : trimmed.includes("|")
      ? trimmed.split("|")
      : [trimmed]
  )
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    // Detect which line looks strictly like a currency/number amount
    const pureAmountRegex =
      /^-?\s*(?:MYR|RM|[$£€])?\s*\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\s*(?:MYR|RM)?$|^-?\s*(?:MYR|RM|[$£€])?\s*\d+(?:\.\d{1,2})?\s*(?:MYR|RM)?$/i;

    const amountIdx = parts.findIndex((p) => pureAmountRegex.test(p));
    if (amountIdx !== -1) {
      const amount = parts[amountIdx];
      const others = parts.filter((_, idx) => idx !== amountIdx);
      return {
        amount,
        merchant: others[0],
        card: others[1],
      };
    }

    // Fallback: check if any line contains an embedded RM/MYR amount
    const embeddedIdx = parts.findIndex((p) =>
      /(?:MYR|RM)\s*\d+(?:,\d{3})*(?:\.\d{1,2})?/i.test(p)
    );
    if (embeddedIdx !== -1) {
      const m = parts[embeddedIdx].match(
        /-?\s*(?:MYR|RM)\s*\d+(?:,\d{3})*(?:\.\d{1,2})?/i
      );
      const others = parts.filter((_, idx) => idx !== embeddedIdx);
      return {
        amount: m?.[0]?.trim() || parts[embeddedIdx],
        merchant: others[0],
        card: others[1],
      };
    }

    return {
      amount: parts[0],
      merchant: parts[1],
      card: parts[2],
    };
  }

  // Single-line fallback: extract an MYR/numeric amount and treat remaining text as merchant
  const single = parts[0];
  const amountMatch = single.match(
    /-?\s*(?:MYR|RM)?\s*\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?\s*(?:MYR|RM)?|-?\s*\d+(?:\.\d{1,2})?/i
  );
  if (!amountMatch) {
    return { merchant: single };
  }

  const amount = amountMatch[0].trim();
  const remainder = single
    .replace(amountMatch[0], " ")
    .replace(/\b(at|from|on|via)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    amount,
    merchant: remainder || undefined,
  };
}
