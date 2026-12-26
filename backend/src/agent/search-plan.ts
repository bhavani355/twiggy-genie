// Parse only complete, unambiguous read-only searches. Leave other wording to Gemini.
// All results still come from authenticated MCP with the user's stored filters.
export interface Plan {
  args: Record<string, unknown>;
  jain: boolean;
  light: boolean;
  excluded: string[];
  ingredient: string;
}

export function parseSearch(message: string): Plan | undefined {
  let text = message.trim().toLowerCase().replace(/[.!?]+$/, "")
    .replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const args: Record<string, unknown> = {};
  const excluded = new Set<string>();
  const jain = /\bjain\b/.test(text);
  const light = /\blight\b/.test(text);
  const alias: Record<string,string> = {peanuts:"peanut", eggs:"egg", milk:"dairy", soya:"soy", "tree nuts":"tree_nut"};
  const omit = (_: string, a: string) => {
    excluded.add(alias[a] ?? a);
    return " ";
  };
  text = text
    .replace(/\b(?:without|no|avoid|exclude|(?:i am |i'm )?allergic to) (peanuts?|eggs?|milk|dairy|gluten|soya?|shellfish|tree nuts)\b/g, omit)
    .replace(/\b(peanut|egg|milk|dairy|gluten|soy|shellfish|tree nuts)[ -]free\b/g, omit);
  if (excluded.size) args.excludeAllergens = [...excluded];
  if (/\b(?:vegetarian|veg)\b/.test(text) || jain) args.vegOnly = true;
  text = text.replace(/\b(?:under|below|less than) *(?:₹|rs\.?|inr)? *(\d{1,6})\b(?![.]\d| *(?:min|hour|km))/g,
    (original: string, value: string) => {
      if (+value <= 1 || args.maxPrice !== undefined) return original;
      args.maxPrice = +value - 1;
      return " ";
    });
  text = text.replace(/\b(?:that arrives |arriving |delivered )?(?:in|within) (\d{1,3}) (?:minutes?|mins?)\b/,
    (original: string, value: string) => {
      if (+value < 1) return original;
      args.maxETA = +value;
      return " ";
    });
  if (/\bspicy\b/.test(text)) args.minSpice = 3;
  const subject = text.replace(/^(?:order|get me|show me|find|i want|i would like) /, "")
     .replace(/^\d{1,3} (?=(?:paneer|chicken|egg|mutton) biryanis?\b)/, "")
    .replace(/ (?:for the office|for two|for \d+)$/, "")
    .replace(/\bbiryanis\b/g, "biryani")
    .replace(/\b(?:i am |i'm )?(?:vegetarian|veg|jain)\b/g, " ")
    .replace(/\b(?:light|spicy|something|dinner|lunch|breakfast|meal|food|a|please)\b/g, " ")
    .replace(/\s+/g, " ").trim();
  let ingredient = "";
  if (/^(?:chinese|north indian|south indian|seafood|street food|desserts?)$/.test(subject)) {
    args.cuisine = subject.replace(/^desserts?$/, "Desserts");
  } else if (/^(?:prawn|shrimp|crab|egg|chicken|paneer|mutton) (?:curry|fried rice|biryani|masala)$/.test(subject)) {
    args.query = subject;
    if (/^(prawn|shrimp|crab) /.test(subject)) ingredient = "shellfish";
    if (subject.startsWith("egg ")) ingredient = "egg";
  } else if (subject || !Object.keys(args).length) {
    return undefined;
  }
  return {args, jain, light, ingredient, excluded:[...excluded]};
}

export function emptySearch(plan: Plan): string {
  if (plan.ingredient && !plan.excluded.length) {
    return "I can't recommend that dish from the available menus. It contains " +
      plan.ingredient + ". Would you like me to look for alternatives without " +
      plan.ingredient + "?";
  }
  if (plan.excluded.length) {
    const labels = plan.excluded.map(x => x.replace(/_/g, " ")).join(", ");
    return "I can't recommend a match with your current filters and the following exclusions: " +
      labels + ". Would you like to try another cuisine with the same exclusions?";
  }
  return "I couldn't find a match within your current preferences. Would you like another dish or cuisine?";
}
