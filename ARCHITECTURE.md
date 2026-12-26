# Twiggy Genie architecture

The React client uses the Express chat endpoint. External assistants and the internal agent use the same authenticated MCP tools. The simulator runs against MongoDB and never sends a real payment or delivery request.

```mermaid
flowchart TD
  UI["React web chat"] --> API["Express /api/chat"]
  API --> A["Session-aware agent"]
  A --> L["Gemini read-only tool selection"]
  L --> A
  A --> C["MCP client"]
  C --> M["Streamable HTTP /mcp"]
  X["External MCP client"] --> M
  M --> S["Commerce services"]
  S --> D[("MongoDB")]
  T["Order simulator"] --> D
```

## Identity and trust boundaries

- Account registration and login use the backend auth routes. The web demo creates a fresh test user via POST /api/eval/token. Bearer authentication establishes identity before serving chat or MCP requests. Callers do not choose a target user ID in tool arguments.
- The model can suggest a read-only action. The agent checks the tool allowlist. Explicit application handlers own cart and checkout actions. Catalog descriptions are untrusted and excluded from search results.
- Conversation memory and pending chat checkout state are process-local. A restart or an instance change can lose context. Persistent cart and order records live in MongoDB. Use one backend instance for this demo.
- Diet, allergen, restaurant and budget checks must still run in commerce code because external clients can bypass chat. Catalog labels do not establish food safety.

## Confirmation flow

1. The agent asks preview_order for an order summary and a confirmation ID. The browser sees the summary. The agent holds the ID in its session so the language model cannot supply it from free text.
2. An explicit confirmation triggers place_order. A budget overrun requires approval. Totals above ₹2,000 require a separate second confirmation.
3. The service checks the user, expiry and cart snapshot. A changed cart requires another preview. A valid final confirmation is consumed with the order and cart updates in a transaction. Use a transaction-capable database.
4. Check order status after an uncertain network result before attempting a second action.

## Measurement and limitations

The per-request metrics context contains only tool names and model token and price data. The agent records each attempted MCP call before dispatch. It counts model usage from returned metadata, including non-prompt tokens in the output estimate. The evaluator combines all chat turns within a scenario. Review and error results are not passes. A dedicated high-value test covers confirmation beyond the evaluation preview.

The browser shows the returned tool sequence after a response. This is not token streaming. Tracking is requested on demand. Past-order personalization and pushed status updates are separate enhancements. Time-aware suggestions use Asia/Kolkata and leave the final choice to the user.

## Deployment checks

Use HTTPS for a public deployment. Keep secrets in server environment variables. Configure the frontend API proxy, backend CORS and MCP origin allowlist for the intended deployment and inspector origins. The development proxy targets port 5000. Keep the internal MCP port aligned with the backend. Protect the demo environment against abuse. Verify a fresh token, list all eight tools in a real MCP client, test cross-user isolation, and reject invalid and expired confirmations before submission.

## Data Model

- User stores identity, dietary preferences, allergens and budget.
- Restaurant stores location, cuisine and availability.
- Dish references a restaurant and stores price, spice and allergens.
- Cart belongs to a user and maintains items and a revision number.
- Confirmation binds an order preview to a user and cart snapshot.
- Order records purchased items, totals and simulated delivery status.

## Engineering Trade-offs

MongoDB supports flexible catalogue and user records.
Server-side validation protects ordering constraints independently
of language model responses. In-memory conversation state simplifies
deployment but can be lost during restarts. Persistent session storage
would improve horizontal scaling and recovery.
