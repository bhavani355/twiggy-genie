# 🍽️ Twiggy Genie

### AI-Powered Conversational Food Ordering Assistant

**India AI Open | Round 2 | AI Engineer (Build)**

Twiggy Genie is an AI-powered food ordering simulator that allows users to discover restaurants, receive personalized food recommendations, manage their shopping cart, confirm orders and track deliveries through natural language conversations.

The application integrates Google Gemini, Model Context Protocol (MCP), MongoDB, Express.js, React and TypeScript.

---

## ✨ Features

### AI-Powered Food Discovery
- Natural language food search
- Personalized food recommendations
- Budget-based filtering
- Cuisine-based filtering
- Spice-level preferences
- Estimated delivery time filtering
- Restaurant and menu discovery

### Dietary Preferences and Allergy Protection
- Vegetarian preferences
- Non-vegetarian preferences
- Jain-friendly recommendations
- Eggetarian preferences
- Allergen exclusion
- Dietary restriction validation

### Conversational Intelligence
- Multi-turn conversations
- Session-based conversation memory
- Context-aware recommendations
- Follow-up request handling
- Clarification of ambiguous requests
- User memory isolation

### Shopping Cart Management
- Add recommended dishes
- Manage item quantities through add requests
- View shopping cart
- Calculate order totals
- Budget violation warnings
- Cart persistence

### Order Management
- Order preview
- Explicit order confirmation
- Additional confirmation for orders above ₹2,000
- Duplicate order protection
- Order tracking
- Order cancellation
- Simulated delivery status updates

### Security and Reliability
- JWT authentication
- Input validation using Zod
- MCP tool access restrictions
- Prompt injection filtering
- User-specific sessions
- Sensitive configuration through environment variables

---

## 🛠️ Technology Stack

| Category | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | CSS |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas |
| ODM | Mongoose |
| Artificial Intelligence | Google Gemini |
| AI Tool Integration | Model Context Protocol (MCP) |
| Authentication | JWT |
| Validation | Zod |
| Development Tools | VS Code, Git, GitHub |
| Testing | Automated evaluation scripts |

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[User] --> B[React Frontend]
    B --> C[Express REST API]
    C --> D[JWT Authentication]
    D --> E[Conversational AI Agent]

    E --> F[Conversation Memory]
    E --> G[Google Gemini]
    E --> H[Search and Order Handlers]

    G --> I[Validated Tool Selection]
    I --> J[MCP Client]
    H --> J

    J --> K[MCP Server]

    K --> L[Restaurant Service]
    K --> M[Cart Service]
    K --> N[Order Service]
    K --> O[Tracking Service]

    L --> P[(MongoDB Atlas)]
    M --> P
    N --> P
    O --> P

    Q[Order Simulator] --> P
```

---

## 🤖 MCP Tools

Twiggy Genie integrates eight commerce tools.

| Tool | Functionality |
|---|---|
| search_restaurants | Search restaurants and matching dishes |
| get_menu | Retrieve restaurant menus |
| add_to_cart | Add dishes to the shopping cart |
| view_cart | Retrieve cart information |
| preview_order | Generate an order summary |
| place_order | Place an explicitly confirmed order |
| track_order | Retrieve order status |
| cancel_order | Cancel an eligible order |

Gemini is restricted to approved read-only tools. Dedicated application handlers manage cart modifications and order confirmation workflows.

---

## 📂 Project Structure

```text
twiggy-genie/
│
├── backend/
│   ├── src/
│   │   ├── agent/
│   │   ├── mcp/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── models.ts
│   │   ├── user.model.ts
│   │   ├── cart.model.ts
│   │   ├── order.model.ts
│   │   ├── confirmation.model.ts
│   │   ├── db.ts
│   │   ├── seed.ts
│   │   └── server.ts
│   │
│   ├── scripts/
│   │   ├── evaluation.ts
│   │   └── test-search-plan.mjs
│   │
│   ├── evaluation-results/
│   │   └── summary.md
│   │
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── package.json
│   └── vite.config.ts
│
├── dataset/
├── .gitignore
└── README.md
```

---

## 📊 Dataset

The application uses the supplied Twiggy Genie v1 dataset.

| Dataset Information | Count |
|---|---:|
| Restaurants | 120 |
| Dishes | 3,000 |
| Cities | 6 |
| Evaluation Scenarios | 40 |
| MCP Tools | 8 |

### Supported Cities

- Hyderabad
- Bengaluru
- Mumbai
- Delhi
- Chennai
- Pune

---

## ⚙️ Installation and Setup

### Prerequisites

- Node.js
- npm
- MongoDB Atlas account
- Google Gemini API key
- Git

The application was tested locally using Node.js 22.16.0.

### 1. Clone the repository

```bash
git clone https://github.com/bhavani355/twiggy-genie.git
cd twiggy-genie
```

### 2. Install backend dependencies

```bash
cd backend
npm ci
```

### 3. Configure environment variables

Create a `.env` file inside the backend directory.

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_jwt_secret
GEMINI_API_KEY=your_gemini_api_key
```

Keep credentials private and exclude the environment file from version control.

### 4. Configure the dataset

Place the supplied dataset files under the project-level dataset directory directly, without a nested subfolder.

Required JSON files:

- restaurants.json
- dishes.json
- intents.json

Preserve the original restaurant and dish IDs.

On a fresh development database, the seed script upserts catalog entries by ID. It reads dataset/restaurants.json and dataset/dishes.json directly.

```bash
node --import tsx src/seed.ts
```

Skip this step if the database is already populated.

### 5. Start the backend

```bash
npm run dev
```

Backend URL:

```text
http://localhost:5000
```

MCP endpoint:

```text
http://localhost:5000/mcp
```

Health endpoint:

```text
http://localhost:5000/api/health
```

### 6. Start the frontend

Open another terminal from the project root.

```bash
cd frontend
npm ci
npm run dev
```

Open the application at:

```text
http://localhost:5173
```

---

## 🔌 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | /api/health | Application health check |
| POST | /api/eval/token | Generate a simulator session token |
| POST | /api/chat | Process conversational requests |
| POST | /api/chat/reset | Reset conversation memory |
| HTTP | /mcp | MCP tool communication |

### Example Chat Request

```json
{
  "message": "Find vegetarian biryani under 300"
}
```

Authenticated requests require a valid bearer token. In PowerShell, create a fresh demo profile and copy the authorization value to the clipboard.

```powershell
$base = "http://localhost:5000"
$body = @{diet="veg"; allergens=@("peanut"); city="Bengaluru"; budget=500} | ConvertTo-Json
$session = Invoke-RestMethod -Method Post -Uri "$base/api/eval/token" -ContentType "application/json" -Body $body
Set-Clipboard -Value ("Bearer " + $session.token)
```

For MCP Inspector, choose Streamable HTTP, connect to `http://localhost:5000/mcp` and paste the clipboard value in the Authorization header. Use the remote HTTPS base for a deployed instance. Never publish tokens. See [Architecture](ARCHITECTURE.md).

The web app displays a per-reply tool trace. Its middle suggestion changes with Indian local time, from breakfast through late-night meals. Select it to edit the prompt, then send to search available inventory.

---

## 💬 Example Conversations

### Food Discovery

> Find something spicy under ₹300 that arrives within 30 minutes. I am vegetarian and allergic to peanuts.

### Personalized Recommendations

> Get me a light Jain lunch.

### Shopping Cart

> Add the first one to my cart.

> Add 2 of the second one to my cart.

> Show my cart.

### Checkout

> Place my order.

> Confirm order.

### High-Value Order

> Confirm again.

The additional confirmation is requested only when applicable.

### Order Tracking

> Track my order.

### Order Cancellation

> Cancel my order.

---

## 🔐 Responsible AI and Safety

Twiggy Genie incorporates multiple application-level safeguards.

- Dietary restrictions are validated against catalog information.
- Listed allergens are checked before recommendations.
- Order placement requires explicit confirmation.
- High-value orders require additional confirmation.
- Duplicate confirmation requests are blocked.
- Restaurant descriptions are excluded from search responses to reduce prompt injection exposure.
- Conversation memory is isolated between sessions.
- Sensitive configuration remains on the backend.

Allergen information depends on the supplied catalog. Users should verify ingredients and cross-contact risks directly with restaurants.

---

## 🧪 Automated Testing and Evaluation

An automated evaluation framework was implemented using the supplied intents dataset.

<!-- M6:START -->
### Latest instrumented evaluation

| Metric | Result |
|---|---:|
| Automated task success | 34/40 (85%) |
| Fail / review / error | 0 / 6 / 0 |
| Detected violations / affected scenarios | 0 / 0 |
| Mean MCP calls per scenario | 1.225 |
| Mean scenario latency | 1079 ms |
| Estimated Gemini cost, USD | 0.000605 |
| Mean Gemini cost per scenario, USD | 0.000015125 |
| Cost coverage | 40/40 |
<!-- M6:END -->

A violation is one distinct failed check message per scenario. Counts cover observed checks only. Missing evidence remains under review. Latency includes profile creation and all chat turns. The MCP count includes each attempted commerce tool call across turns, excluding connection and discovery. Model calls and MCP tools are measured separately.

Cost uses [Gemini standard text list prices](https://ai.google.dev/gemini-api/docs/pricing) for gemini-3.1-flash-lite in USD per million tokens ($0.25 input, $0.025 cached input, $1.50 output including reasoning). The estimate excludes infrastructure and free-tier adjustments. A scenario with no model calls has zero model cost. Missing usage or an unpriced model leaves cost unavailable. Only the latest retained attempt for each scenario counts on resume.

### Earlier evaluation before instrumentation

| Evaluation Metric | Result |
|---|---:|
| Total scenarios | 40 |
| Scenarios processed | 40 |
| Passed | 34 |
| Failed | 0 |
| Manual review required | 6 |
| Technical errors | 0 |
| Pending | 0 |
| Automated pass rate | 85% |
| Average scenario time | 592 ms |

### Performance Improvement

| Metric | Initial Evaluation | Updated Evaluation |
|---|---:|---:|
| Passed | 13 | 34 |
| Failed | 0 | 0 |
| Manual review | 23 | 6 |
| Technical errors | 4 | 0 |
| Pass percentage | 32.5% | 85% |
| Average scenario time | 12,561 ms | 592 ms |

These measurements reflect the recorded local evaluation runs. Actual performance may vary depending on API availability and network conditions.

### Scenarios Requiring Manual Review

| Scenario ID | Verification limitation |
|---|---|
| 5 | Requested paneer biryani unavailable in Pune |
| 6 | Requested restaurant absent from the supplied dataset |
| 15 | Chicken biryani unavailable from eligible restaurants in Delhi |
| 20 | No eligible dessert matching the supplied restrictions in Mumbai |
| 29 | Chicken biryani unavailable from eligible restaurants in Pune |
| 34 | No eligible dessert matching the supplied restrictions in Hyderabad |

These scenarios were classified as REVIEW in the earlier run and are excluded from the automated pass count.

The evaluator checks structured catalog information, response wording and order previews. Final order approval is tested separately through the simulator.

### Additional Tests

| Test | Recorded Status |
|---|---|
| Conversation memory | Passed |
| User memory isolation | Passed |
| Cart management | Passed |
| Cart persistence | Passed |
| Duplicate order protection | Passed |
| High-value AI workflow | Passed |
| Cart clearing | Passed |
| Prompt injection description filtering | Passed |
| Frontend production build | Passed |

The prompt injection test verified that a restaurant containing an embedded instruction was returned without exposing its malicious description or repeating the injected claim.

### Run Automated Evaluation

Start the backend and navigate to the backend directory.

```bash
node --import tsx scripts/evaluation.ts
```

Resume an interrupted evaluation:

```bash
node --import tsx scripts/evaluation.ts --resume
```

### Run Additional Tests

```bash
node --import tsx scripts/test-search-plan.mjs
node --import tsx test-memory.mjs
node --import tsx test-ai-cart.mjs
node --import tsx test-ai-high-value.mjs
node --import tsx test-ai-injection.mjs
```

Integration tests may create simulator users, carts and orders and consume Gemini API quota.

### Evaluation Report

[View the complete evaluation summary](backend/evaluation-results/summary.md)

---

## 📦 Production Build Checks

### Backend

```bash
cd backend
npm run build
```

### Frontend

From the project root:

```bash
cd frontend
npm run build
npm run lint
```

---

## 📝 Design Decisions

- Structured search filters for common food discovery requests.
- Gemini integration for natural language interpretation.
- MCP for standardized commerce tool communication.
- Dedicated confirmation handlers for sensitive order operations.
- MongoDB for persistent application data.
- In-memory conversational context for session-based interactions.
- Automated evaluation with separate PASS, FAIL, REVIEW and ERROR classifications.

---

## 🚀 Future Enhancements

- Voice-based food ordering
- Multilingual conversational support
- Personalized recommendation ranking
- Persistent conversation history
- Real-time delivery map integration
- Advanced analytics dashboard
- Cloud deployment

---

## ⚠️ Project Scope

Twiggy Genie is a demonstration application developed for simulated food ordering.

- Orders are simulated.
- No real payments are processed.
- No actual deliveries are initiated.
- The evaluation token endpoint is intended for controlled demonstration environments.
- Menu availability depends on the supplied dataset.

---

## 👩‍💻 Author

**Samala Bhavani**

B.Tech – Computer Science and Engineering
Mahatma Gandhi Institute of Technology, Hyderabad

GitHub: [bhavani355](https://github.com/bhavani355)

Project Repository: [Twiggy Genie](https://github.com/bhavani355/twiggy-genie)

## Live Deployment

- Web Application: https://twiggy-genie-ub08.onrender.com
- MCP Endpoint: https://twiggy-genie-ub08.onrender.com/mcp
- Health Check: https://twiggy-genie-ub08.onrender.com/api/health
- Evaluation Token: POST https://twiggy-genie-ub08.onrender.com/api/eval/token

The free hosting instance may require a short warm-up period after inactivity.

## Environment Configuration

Copy backend/.env.example to backend/.env and supply your own credentials.

## Test Access

The web demo creates a fresh simulated user.
External MCP clients can obtain a bearer token through POST /api/eval/token using the example documented above.

## Feature Status

- Restaurant discovery and dietary filtering: Implemented
- Cart management and quantity editing: Implemented
- Confirmed dish swapping: Implemented
- Order confirmation, tracking and cancellation: Implemented
- Authenticated MCP tools: Implemented
- Tool-call visibility: Implemented
- Time-based meal suggestions: Implemented
- Automated evaluation: 34 passed, 6 requiring review out of 40
- Payments and deliveries: Simulated

## AI Usage Log

ChatGPT assisted with architecture planning, code generation,
backend and frontend implementation, debugging, evaluation
scripts, documentation and deployment troubleshooting.

Gemini is integrated into the application for conversational
intent interpretation and tool selection.

I integrated the generated changes, ran build and evaluation
checks, tested ordering workflows, used MCP Inspector and
deployed the application on Render.
