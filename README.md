# CampusBite AI

**Eat Together. Save Together. Order Smarter.**

CampusBite AI is a full-stack campus group food-ordering, proportional bill-splitting, and Swiggy MCP discovery platform built for college hostels and student circles (Swiggy Food for Thought 2.0 prototype). It turns fragmented individual hostel food orders into coordinated group baskets with real-time Socket.IO sync, dietary conflict detection, restaurant partner workflows, and transparent rupee-level splits.

> **Prototype & Simulation Notice:** Live financial transactions (UPI/Card/COD) and real Swiggy order placement are safely simulated in prototype mode until live merchant payment keys and Swiggy Builders Club OAuth credentials are configured.

---

## Key Features

### 1. Campus Food Circles & Advanced Group Ordering
- **Invite-Code Circles:** Create or join hostel, classroom, or late-night circles (`Hostel`, `Classroom`, or `Campus Gate` delivery types) with order cutoffs and recurring schedules.
- **Real-Time Socket.IO Sync:** Cart edits, lock toggles, order stage milestones, kitchen menu updates, and cutoff reminders sync instantaneously across connected sessions.
- **Cart Locking & Item Ownership:** Hosts can lock or unlock the shared basket before checkout; members can edit or remove only their own dishes unless acting as the circle host or admin.
- **Auto Thresholds & Nudges:** Tracks the ₹149 minimum order rule, ₹299 free-delivery waiver threshold, and broadcasts cutoff reminders to all circle members.

### 2. Student-Friendly Food Discovery
- **Rich Campus Catalog:** 10 campus-area kitchens and 52+ dishes across Biryani, Burgers, Pizza, Rolls, Chinese, South Indian, Thalis, Late-Night, Healthy Bowls, and Desserts.
- **Dietary & Allergen Filtering:** Filter by **Pure Veg**, **Jain Friendly**, or **Non-Veg**; exclude specific allergens (`Nuts`, `Dairy`, `Gluten`, `Egg`, `Soy`); filter by spice level (`Mild`, `Medium`, `Spicy`), budget caps, and **Open Now Only**.
- **Sorting & Live Kitchen Status:** Sort by recommended, price low-to-high, rating, or fastest delivery; reflects live open/closed kitchen toggles and item availability set in the Partner Portal.

### 3. Realistic Campus Checkout & Proportional Bill Splitting
- **Structured Drop Details:** Choose `Hostel`, `Classroom`, or `Campus Gate` drop type, specify exact drop instructions, and validate a 10-digit student contact phone number.
- **Coupon Validation:** Dynamic Swiggy campus offer eligibility checks (`CAMPUS60`, etc.) based on live basket subtotal.
- **Exact Rupee-Level Breakdown:** Splits item subtotals, GST & packaging, delivery fee share, and coupon discounts proportionally per student, with simulated `UPI`, `Card`, or `COD` payment modes and solo-order savings comparison.

### 4. 5-Stage Order Tracking & In-App Notifications
- **Live Lifecycle:** `Placed` → `Accepted` → `Preparing` → `Picked Up` → `Delivered` (plus `Cancelled`), complete with estimated delivery windows and audit timestamps.
- **Cancellation Support:** Students can cancel active orders during `placed` or `accepted` stages with simulated refund status tracking.
- **In-App Notification Center:** Real-time alerts for member joins, cutoff nudges, lock state changes, and kitchen status updates.

### 5. Smarter AI Group Budget Optimizer
- **Server-Side Gemini Integration + Local Rule Matcher:** Uses `@google/genai` (`gemini-4-hydrogen`) on the backend or an instant deterministic rule-based matcher when testing offline.
- **Four Optimization Modes:**
  - `Balanced Budget & Ratings`
  - `Cheapest Group Combo`
  - `Past Order Favorites`
  - `Unavailable Dish Swaps`
- **Conflict & Substitute Awareness:** Automatically flags dietary/allergen conflicts across circle members and recommends in-stock replacements from open kitchens.

### 6. Restaurant Partner & Campus Admin Dashboard
- **Role-Based Access Control (RBAC):** Protected `/api/partner/*` routes accessible only to `partner` and `admin` roles (`student` tokens receive `403 Forbidden`).
- **Live Order Queue:** Accept or reject incoming `placed` orders and advance orders through kitchen preparation and dispatch stages.
- **Menu & Kitchen Controls:** Toggle kitchen Open/Closed status, update prep SLAs and offer banners, edit dish prices, and mark dishes In Stock or Out of Stock with live Socket.IO propagation.
- **Kitchen Sales Analytics:** Tracks total food sales revenue, active pending orders, and top popular dishes.

### 7. Swiggy MCP Adapter & Campus Insights
- **Swiggy MCP Client (`server/swiggyMcp.ts`):** Supports Streamable HTTP (`SWIGGY_MCP_URL` + `SWIGGY_MCP_ACCESS_TOKEN`) with automatic demo fallback, tool call latency logging, and campus demand analytics (`InsightsView`).

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide Icons, `socket.io-client`
- **Backend:** Node.js, Express 4, `socket.io`, `tsx`, `dotenv`
- **AI SDK:** `@google/genai` (server-side only)
- **Persistence & Auth:** Persistent JSON data store (`data/campusbite-db.json` with `MONGODB_URI` hook in `.env.example`), salted `crypto.scryptSync` password hashing, HMAC-signed Bearer tokens with refresh & password-reset flows.

---

## Project Structure

```text
.
├── .env.example                 # Environment variable template
├── index.html                   # SPA entry HTML & metadata
├── metadata.json                # Applet metadata & Gemini server capability
├── package.json                 # Dependencies and npm scripts
├── server.ts                    # Express API + Socket.IO server + Vite dev middleware (port 3000)
├── tsconfig.json                # TypeScript configuration
├── vite.config.ts               # Vite + Tailwind v4 + unbundled asset copy plugin
├── data/
│   └── campusbite-db.json       # Auto-seeded persistent runtime store
├── api/
│   └── [...route].ts            # Vercel Serverless Function entrypoint for /api/*
├── server/
│   ├── aiPlanner.ts             # Gemini AI group optimizer & local rule-based matcher
│   ├── app.ts                   # Shared Express API factory (Node + Vercel Serverless)
│   ├── data.ts                  # Seed dataset (10 kitchens, 52 dishes, coupons, campus circles)
│   ├── store.ts                 # Persistence, RBAC, password reset, bill math, order lifecycle
│   └── swiggyMcp.ts             # Swiggy MCP Streamable HTTP adapter + demo fallback
├── vercel.json                  # Vercel build, outputDirectory, and SPA rewrite config
└── src/
    ├── App.tsx                  # Workspace shell, Socket.IO listener, notifications, tab routing
    ├── index.css                # Tailwind v4 global stylesheet
    ├── main.tsx                 # React root mount
    ├── assets/images/           # Local generated campus food photography assets
    ├── components/
    │   ├── AiPlannerView.tsx    # AI budget optimizer UI & conflict/alternative breakdown
    │   ├── AuthModal.tsx        # Register, login, password reset, refresh & demo role switcher
    │   ├── CirclesView.tsx      # Circle creation, invite codes, member caps, lock & nudge controls
    │   ├── InsightsView.tsx     # Campus demand analytics & Swiggy MCP tool inspector
    │   ├── PartnerAdminView.tsx # Restaurant partner & campus admin portal
    │   ├── RestaurantsView.tsx  # Dietary/allergen/spice discovery + sticky mini-basket
    │   └── SharedCartView.tsx   # Proportional split ledger, realistic checkout & 5-stage tracker
    ├── services/
    │   └── api.ts               # Typed frontend API client
    └── shared/
        └── types.ts             # Shared TypeScript interfaces for client & server
```

---

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in values as needed:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
MONGODB_URI=""
SWIGGY_MCP_URL="https://mcp.swiggy.com/food"
SWIGGY_MCP_ACCESS_TOKEN=""
```

- `GEMINI_API_KEY` is required for live Gemini AI recommendations (the **Run Local Rule-Based Matcher** works without external keys).
- `SWIGGY_MCP_ACCESS_TOKEN` is optional; when unset, CampusBite AI runs cleanly in Swiggy MCP demo fallback mode.

### 3. Run in Development
```bash
npm run dev
```
Runs the combined Express, Socket.IO, and Vite development server on **`http://localhost:3000`**.

### 4. Typecheck, Build, and Run in Production
```bash
npm run lint
npm run build
npm run start
```

### 5. Deploying on Vercel
- `vercel.json` builds the frontend (`dist/`) and routes all `/api/*` endpoints through `api/[...route].ts`.
- When running on Vercel Serverless, `/api/health` reports `realtime: "polling"`, so the client automatically switches from Socket.IO WebSockets to zero-error background sync polling.
- Add `GEMINI_API_KEY` (for live Gemini AI plans) and `SESSION_SECRET` (16+ chars) in **Vercel Project Settings -> Environment Variables**.

---

## Demo Personas (1-Click Sign-In)

Inside the **Account** dialog or **Partner** tab, you can switch instantly between three pre-seeded roles:

| Role | Demo User | Scope |
| :--- | :--- | :--- |
| `student` | **Piyush Kumar** (`piyush@gec.edu.in`) | Join circles, edit own items, place simulated group orders, cancel early orders |
| `partner` | **Nizam Handi Manager** (`partner@nizamhandi.in`) | Accept/reject orders, advance stages, toggle kitchen open/closed, edit menu availability & prices |
| `admin` | **Campus Operations Admin** (`admin@campusbite.in`) | Manage all campus partner kitchens, menus, and group orders |

---

## Core API Endpoints

- `GET /api/health` — Service health check
- `POST /api/auth/demo` · `/api/auth/register` · `/api/auth/login` · `/api/auth/refresh` · `/api/auth/reset-request` · `/api/auth/reset-confirm`
- `GET /api/swiggy/status` · `/api/swiggy/restaurants` · `/api/swiggy/coupons`
- `GET /api/circles` · `POST /api/circles` · `POST /api/circles/join` · `POST /api/circles/:id/lock` · `POST /api/circles/:id/remind` · `POST /api/circles/:id/cart` · `POST /api/circles/:id/checkout`
- `GET /api/orders` · `POST /api/orders/:orderId/advance` · `POST /api/orders/:orderId/cancel`
- `GET /api/notifications` · `POST /api/notifications/read`
- `GET /api/partner/kitchens` · `PATCH /api/partner/restaurants/:id` · `PATCH /api/partner/restaurants/:id/menu/:itemId` · `POST /api/partner/orders/:orderId/action` *(RBAC: `partner` / `admin`)*
- `POST /api/ai/recommend` · `GET /api/analytics/campus`
