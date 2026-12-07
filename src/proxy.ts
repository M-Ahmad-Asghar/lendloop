import { clerkMiddleware } from "@clerk/nextjs/server";

/**
 * Clerk needs its middleware to read the session on the server. Access control
 * does NOT live here (path matching can drift from how Next routes requests):
 * - data: every Convex function checks the verified identity (convex/lib/functions.ts);
 * - pages: the app area's UserGate sends signed-out visitors to /sign-in.
 */
export default clerkMiddleware();

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
