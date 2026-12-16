// Routes /auth/v1/* to Supabase Auth (:9999) and /rest/v1/* to PostgREST (:3001), like the Supabase API gateway.
import http from "node:http";

http
  .createServer((req, res) => {
    const m = req.url.match(/^\/(auth|rest)\/v1(\/.*)?$/);
    if (!m) {
      res.writeHead(404);
      return res.end();
    }
    const upstream = http.request(
      { host: "127.0.0.1", port: m[1] === "auth" ? 9999 : 3001, path: m[2] || "/", method: req.method, headers: req.headers },
      (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      },
    );
    upstream.on("error", (e) => {
      res.writeHead(502);
      res.end(String(e));
    });
    req.pipe(upstream);
  })
  .listen(54321, () => console.log("gateway on :54321"));
