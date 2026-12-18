import { fetchMutation, fetchQuery, fetchAction } from "convex/nextjs";
import { ConvexHttpClient } from "convex/browser";
import type {
  FunctionArgs,
  FunctionReference,
  FunctionReturnType,
} from "convex/server";
import { api } from "@dating-ai/backend/convex/_generated/api";

/**
 * Server-side Convex helpers for API routes and webhooks.
 * `fetchQuery` from `convex/nextjs` forces `cache: "no-store"`, which opts
 * Next.js pages out of ISR. Use `fetchCachedQuery` for public ISR routes.
 */
export async function fetchCachedQuery<
  Query extends FunctionReference<"query">,
>(
  query: Query,
  args: FunctionArgs<Query>,
  revalidate = 300,
): Promise<FunctionReturnType<Query>> {
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!convexUrl) {
    throw new Error(
      "Environment variable NEXT_PUBLIC_CONVEX_URL is not set.",
    );
  }

  const client = new ConvexHttpClient(convexUrl, {
    fetch: (input, init) =>
      fetch(input, {
        ...init,
        next: { revalidate },
      }),
  });

  return client.query(query, args);
}

export { fetchMutation, fetchQuery, fetchAction, api };
