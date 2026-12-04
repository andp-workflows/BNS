/**
 * TASK-21 (D86): billing left the website; staff sell in OPS → Farmers Market. Old /staff and /staff/login links
 * go to the OPS sign-in (SHOP_OPS_WEB_URL), or home when it is not set.
 */
export function GET(req: Request) {
  const ops = (process.env.SHOP_OPS_WEB_URL ?? "").replace(/\/+$/, "");
  return Response.redirect(ops ? `${ops}/login` : new URL("/", req.url).toString(), 307);
}
