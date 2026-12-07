import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { addDays, todayUtc } from "./lib/dates";
import type { Category, Condition } from "./lib/validators";

/**
 * Synthetic demo data. No real people: neighbours have fake Clerk ids ("seed|…")
 * and example.com emails, so they can never sign in.
 *
 *   npx convex run seed:run                       # catalogue + neighbour loans
 *   npx convex run seed:run '{"forEmail":"you@x"}' # also give that (signed-up) user
 *                                                 # tools, incoming requests and a loan
 */
const NEIGHBOURS = [
  { first: "Omar", trusted: true },
  { first: "Priya", trusted: true },
  { first: "Sara", trusted: false },
  { first: "Ben", trusted: false },
  { first: "Elena", trusted: false },
  { first: "Marcus", trusted: false },
];

const TOOLS: { name: string; category: Category; condition: Condition; description: string; owner: number }[] = [
  { name: "Cordless drill", category: "power_tools", condition: "good", description: "Comes with 2 batteries and a bit set. Please return charged.", owner: 0 },
  { name: "A-frame ladder", category: "hand_tools", condition: "good", description: "6 steps, about 1.8 m. Light enough for one person.", owner: 1 },
  { name: "4-person dome tent", category: "camping", condition: "fair", description: "Pegs and rain fly included. Small repair patch on one side.", owner: 2 },
  { name: "Hedge trimmer", category: "garden", condition: "good", description: "Electric, 50 cm blade. Extension lead not included.", owner: 0 },
  { name: "Pressure washer", category: "cleaning", condition: "new", description: "Patio and car nozzles in the box.", owner: 3 },
  { name: "Stand mixer", category: "kitchen", condition: "good", description: "Whisk, paddle and dough hook. Bowl is dishwasher safe.", owner: 4 },
  { name: "Mitre saw", category: "power_tools", condition: "fair", description: "For skirting and trim. Blade is sharp, guard works.", owner: 5 },
  { name: "Wheelbarrow", category: "garden", condition: "worn", description: "Old but solid. Tyre was pumped last month.", owner: 1 },
  { name: "Camping stove", category: "camping", condition: "good", description: "Twin burner. Gas canister not included.", owner: 3 },
  { name: "Carpet cleaner", category: "cleaning", condition: "good", description: "Bring your own shampoo. Empty the tank after use.", owner: 2 },
  { name: "Socket set", category: "hand_tools", condition: "good", description: "Metric and imperial, 40 pieces in a case.", owner: 5 },
  { name: "Pasta machine", category: "kitchen", condition: "new", description: "Hand-crank, with two cutters.", owner: 4 },
];

export const run = internalMutation({
  args: { forEmail: v.optional(v.string()) },
  handler: async (ctx, { forEmail }) => {
    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", "seed|omar"))
      .unique();
    const today = todayUtc();
    const now = Date.now();
    let neighbourIds: Id<"users">[] = [];
    let toolIds: Id<"tools">[] = [];

    if (!existing) {
      for (const n of NEIGHBOURS) {
        neighbourIds.push(
          await ctx.db.insert("users", {
            clerkId: `seed|${n.first.toLowerCase()}`,
            email: `${n.first.toLowerCase()}@example.com`,
            firstName: n.first,
            role: "user",
            isTrustedLender: n.trusted,
            createdAt: now,
          }),
        );
      }
      const last = await ctx.db.query("tools").withIndex("by_refNo").order("desc").first();
      let ref = (last?.refNo ?? 41) + 1;
      for (const t of TOOLS) {
        toolIds.push(
          await ctx.db.insert("tools", {
            refNo: ref++,
            ownerId: neighbourIds[t.owner],
            name: t.name,
            category: t.category,
            condition: t.condition,
            description: t.description,
            status: "active",
            createdAt: now,
          }),
        );
      }
      // Loans between neighbours so the catalogue shows real availability.
      const loan = async (tool: number, borrower: number, start: number, end: number, status: "approved" | "requested" | "returned") => {
        const id = await ctx.db.insert("loans", {
          toolId: toolIds[tool],
          ownerId: neighbourIds[TOOLS[tool].owner],
          borrowerId: neighbourIds[borrower],
          startDate: addDays(today, start),
          endDate: addDays(today, end),
          status,
          createdAt: now,
        });
        await ctx.db.insert("loanEvents", { loanId: id, actorId: neighbourIds[borrower], type: "requested", at: now });
        if (status !== "requested") await ctx.db.insert("loanEvents", { loanId: id, actorId: neighbourIds[TOOLS[tool].owner], type: "approved", at: now });
        if (status === "returned") await ctx.db.insert("loanEvents", { loanId: id, actorId: neighbourIds[TOOLS[tool].owner], type: "returned", at: now });
        return id;
      };
      await loan(1, 2, -2, 3, "approved"); // ladder on loan now
      await loan(0, 3, 5, 7, "approved"); // drill booked later
      await loan(0, 4, 12, 13, "approved");
      await loan(5, 0, -1, 1, "approved"); // mixer on loan
      await loan(7, 5, -6, -2, "approved"); // wheelbarrow overdue
      await loan(2, 1, -20, -15, "returned");
      await loan(4, 2, 3, 4, "requested");
    } else {
      neighbourIds = (
        await Promise.all(
          NEIGHBOURS.map((n) =>
            ctx.db.query("users").withIndex("by_clerkId", (q) => q.eq("clerkId", `seed|${n.first.toLowerCase()}`)).unique(),
          ),
        )
      ).map((u) => u!._id);
      toolIds = (await ctx.db.query("tools").withIndex("by_status", (q) => q.eq("status", "active")).take(100))
        .filter((t) => neighbourIds.includes(t.ownerId))
        .map((t) => t._id);
    }

    if (!forEmail) return { neighbours: neighbourIds.length, tools: toolIds.length };

    const me = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", forEmail.toLowerCase())).unique();
    if (!me) throw new Error(`No user with email ${forEmail}. Sign in once first, then re-run.`);
    const last = await ctx.db.query("tools").withIndex("by_refNo").order("desc").first();
    let ref = (last?.refNo ?? 0) + 1;
    const mk = (name: string, category: Category, condition: Condition, description: string) =>
      ctx.db.insert("tools", { refNo: ref++, ownerId: me._id, name, category, condition, description, status: "active", createdAt: now });
    const myDrill = await mk("Impact driver", "power_tools", "good", "18V with two batteries. Bits in the side pocket.");
    const mySaw = await mk("Circular saw", "power_tools", "fair", "Fresh blade fitted. Please use the guide rail.");
    const myBarrow = await mk("Garden wheelbarrow", "garden", "good", "Big tub, good for compost runs.");

    const ins = async (toolId: Id<"tools">, ownerId: Id<"users">, borrowerId: Id<"users">, s: number, e: number, status: "requested" | "approved", message?: string) => {
      const id = await ctx.db.insert("loans", { toolId, ownerId, borrowerId, startDate: addDays(today, s), endDate: addDays(today, e), status, message, createdAt: now });
      await ctx.db.insert("loanEvents", { loanId: id, actorId: borrowerId, type: "requested", at: now - 3_600_000 });
      if (status === "approved") await ctx.db.insert("loanEvents", { loanId: id, actorId: ownerId, type: "approved", at: now - 1_800_000 });
      return id;
    };
    // Incoming requests to me (one clashes with an approved loan).
    await ins(myDrill, me._id, neighbourIds[2], 5, 7, "requested", "Putting up shelves this weekend, hope that's ok!");
    await ins(mySaw, me._id, neighbourIds[3], 9, 11, "approved");
    await ins(mySaw, me._id, neighbourIds[5], 10, 11, "requested", "Building a planter box, only need it for the cuts.");
    await ins(myBarrow, me._id, neighbourIds[4], 2, 4, "requested", "Moving some soil around the back garden.");
    // Something I'm lending right now, and an overdue one.
    await ins(myBarrow, me._id, neighbourIds[0], -3, 1, "approved");
    await ins(myDrill, me._id, neighbourIds[1], -6, -2, "approved");
    // Something I asked to borrow.
    await ins(toolIds[3], neighbourIds[0], me._id, 4, 6, "requested", "Need to tidy the front hedge.");
    await ins(toolIds[8], neighbourIds[3], me._id, 14, 16, "approved");
    return { neighbours: neighbourIds.length, tools: toolIds.length, forUser: me.firstName };
  },
});
