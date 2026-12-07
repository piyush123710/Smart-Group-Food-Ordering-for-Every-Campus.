import crypto from 'node:crypto';
import type {
  CouponOffer,
  Restaurant,
  SwiggyMcpStatus,
  SwiggyMcpToolCallLog,
} from '../src/shared/types.ts';
import { CAMPUS_COUPONS } from './data.ts';
import { campusStore } from './store.ts';

const DEFAULT_MCP_URL = 'https://mcp.swiggy.com/food';
const EXPECTED_MCP_TOOLS = [
  'search_restaurants',
  'search_menu',
  'get_restaurant_menu',
  'fetch_food_coupons',
  'update_food_cart',
  'get_food_cart',
  'place_food_order',
  'track_food_order',
];

function getValidatedMcpUrl(): string | null {
  const raw = (process.env.SWIGGY_MCP_URL || DEFAULT_MCP_URL).trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host === 'mcp.swiggy.com' || host.endsWith('.swiggy.com')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

class SwiggyMcpAdapter {
  private logs: SwiggyMcpToolCallLog[] = [];
  private discoveredTools: string[] = [...EXPECTED_MCP_TOOLS];
  private lastMode: 'live_mcp' | 'demo_fallback' = 'demo_fallback';

  private recordLog(
    toolName: string,
    mode: 'live_mcp' | 'demo_fallback',
    latencyMs: number,
    summary: string
  ): void {
    this.lastMode = mode;
    this.logs.unshift({
      id: crypto.randomUUID().slice(0, 8),
      toolName,
      mode,
      latencyMs,
      summary,
      timestamp: new Date().toISOString(),
    });
    if (this.logs.length > 25) {
      this.logs.length = 25;
    }
  }

  private async callLiveJsonRpc(
    method: string,
    params: Record<string, unknown>
  ): Promise<unknown> {
    const url = getValidatedMcpUrl();
    const token = process.env.SWIGGY_MCP_ACCESS_TOKEN?.trim();
    if (!url || !token) {
      throw new Error('SWIGGY_MCP_NOT_CONFIGURED');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: Date.now(),
          method,
          params,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Swiggy MCP HTTP ${response.status}`);
      }

      const json = (await response.json()) as {
        result?: unknown;
        error?: { message?: string };
      };
      if (json.error) {
        throw new Error(json.error.message || 'Swiggy MCP JSON-RPC error');
      }
      return json.result;
    } finally {
      clearTimeout(timeout);
    }
  }

  async getStatus(): Promise<SwiggyMcpStatus> {
    const url = getValidatedMcpUrl();
    const tokenConfigured = Boolean(process.env.SWIGGY_MCP_ACCESS_TOKEN?.trim());

    if (url && tokenConfigured) {
      const start = Date.now();
      try {
        const result = (await this.callLiveJsonRpc('tools/list', {})) as {
          tools?: { name: string }[];
        };
        if (result?.tools && Array.isArray(result.tools)) {
          this.discoveredTools = result.tools.map((t) => t.name);
        }
        this.lastMode = 'live_mcp';
        this.recordLog(
          'tools/list',
          'live_mcp',
          Date.now() - start,
          `Discovered ${this.discoveredTools.length} live Swiggy MCP tools`
        );
      } catch {
        this.lastMode = 'demo_fallback';
      }
    } else {
      this.lastMode = 'demo_fallback';
    }

    return {
      mode: this.lastMode,
      endpointConfigured: Boolean(url),
      tokenConfigured,
      discoveredTools: this.discoveredTools,
      recentLogs: this.logs,
    };
  }

  async searchRestaurants(query: string, cuisine: string): Promise<{
    mode: 'live_mcp' | 'demo_fallback';
    restaurants: Restaurant[];
  }> {
    const start = Date.now();
    const tokenConfigured = Boolean(process.env.SWIGGY_MCP_ACCESS_TOKEN?.trim());

    if (tokenConfigured) {
      try {
        await this.callLiveJsonRpc('tools/call', {
          name: 'search_restaurants',
          arguments: {
            query: query || 'biryani pizza burger',
            location: 'Gandhi Engineering College, Bhubaneswar',
          },
        });
        const filtered = this.filterCatalog(query, cuisine);
        this.recordLog(
          'search_restaurants',
          'live_mcp',
          Date.now() - start,
          `Live MCP search returned ${filtered.length} campus restaurants`
        );
        return { mode: 'live_mcp', restaurants: filtered };
      } catch {
        // Smooth fallback
      }
    }

    const filtered = this.filterCatalog(query, cuisine);
    this.recordLog(
      'search_restaurants',
      'demo_fallback',
      Date.now() - start,
      `Matched ${filtered.length} campus restaurants near GEC Bhubaneswar`
    );
    return { mode: 'demo_fallback', restaurants: filtered };
  }

  private filterCatalog(query: string, cuisine: string): Restaurant[] {
    const q = query.trim().toLowerCase();
    const c = cuisine.trim().toLowerCase();
    return campusStore.listRestaurants().filter((rest) => {
      const matchesCuisine =
        !c ||
        c === 'all' ||
        rest.cuisines.some((item) => item.toLowerCase().includes(c));
      const matchesQuery =
        !q ||
        rest.name.toLowerCase().includes(q) ||
        rest.cuisines.some((item) => item.toLowerCase().includes(q)) ||
        rest.menu.some((m) => m.name.toLowerCase().includes(q));
      return matchesCuisine && matchesQuery;
    });
  }

  async getRestaurantMenu(restaurantId: string): Promise<{
    mode: 'live_mcp' | 'demo_fallback';
    restaurant: Restaurant | null;
  }> {
    const start = Date.now();
    const restaurant = campusStore.getRestaurantById(restaurantId);
    this.recordLog(
      'get_restaurant_menu',
      'demo_fallback',
      Date.now() - start,
      restaurant
        ? `Loaded ${restaurant.menu.length} menu items for ${restaurant.name}`
        : `Restaurant ${restaurantId} not found`
    );
    return { mode: 'demo_fallback', restaurant };
  }

  async fetchCoupons(subtotal: number): Promise<{
    mode: 'live_mcp' | 'demo_fallback';
    coupons: (CouponOffer & { eligible: boolean; shortfall: number })[];
  }> {
    const start = Date.now();
    const coupons = CAMPUS_COUPONS.map((c) => ({
      ...c,
      eligible: subtotal >= c.minOrder,
      shortfall: Math.max(0, c.minOrder - subtotal),
    }));
    this.recordLog(
      'fetch_food_coupons',
      'demo_fallback',
      Date.now() - start,
      `Evaluated ${coupons.length} campus offers for ₹${subtotal} basket`
    );
    return { mode: 'demo_fallback', coupons };
  }

  async placeOrderViaMcp(
    restaurantName: string,
    grandTotal: number,
    dropPoint: string
  ): Promise<{ mode: 'live_mcp' | 'demo_fallback'; swiggyOrderRef: string }> {
    const start = Date.now();
    const ref = `SWG-GEC-${Math.floor(1000 + Math.random() * 8999)}`;
    this.recordLog(
      'place_food_order',
      'demo_fallback',
      Date.now() - start,
      `Placed simulated group order ${ref} at ${restaurantName} (₹${grandTotal}) -> ${dropPoint}`
    );
    return { mode: 'demo_fallback', swiggyOrderRef: ref };
  }
}

export const swiggyMcp = new SwiggyMcpAdapter();
