// Loaded by the local rehearsal child process only. Never import this into the app.
const db = new URL(process.env.DATABASE_URL);
if (!["127.0.0.1", "localhost"].includes(db.hostname) || db.port !== "54322" ||
    !/^\/buildgood_test_[a-f0-9]{32}$/.test(db.pathname) ||
    process.env.SUPABASE_URL !== "http://127.0.0.1:54321" ||
    process.env.TAVILY_API_KEY !== "local-mock" || process.env.GEMINI_API_KEY !== "local-mock") {
  throw new Error("Rehearsal requires the isolated local test database and mock services.");
}

const users = JSON.parse(process.env.REHEARSAL_USERS);
const roles = ["reviewer", "judge"];
const passage = "Fictional Orchard packs Plain Example tea in Malaysia in boxes of 20 sachets.";
const localFetch = globalThis.fetch;
let searches = 0, extractions = 0;

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input.url ?? input);
  if (url.origin === process.env.SUPABASE_URL) {
    if (url.pathname === "/auth/v1/token") {
      const email = JSON.parse(init.body).email;
      const index = roles.findIndex(role => email === role + "@example.invalid");
      return index < 0 ? new Response(null, { status: 400 }) : Response.json({ access_token: "local-" + index });
    }
    const token = new Headers(init.headers).get("authorization");
    const user = users.find((_, index) => token === "Bearer local-" + index);
    return user ? Response.json({ id: user }) : new Response(null, { status: 401 });
  }
  if (url.hostname === "api.tavily.com") {
    const { query, include_domains } = JSON.parse(init.body);
    console.log("Simulated Tavily search", ++searches);
    const fixture = !include_domains && query.startsWith("Fictional Orchard Example tea Plain 20 sachets Malaysia ");
    return Response.json({ results: fixture ? [{
      url: "https://fictionalorchard.example/tea", title: "Fictional Orchard Plain Example tea 20 sachets",
      raw_content: passage + " This source is fictional.",
    }] : [] });
  }
  if (url.hostname === "generativelanguage.googleapis.com") {
    console.log("Simulated Gemini extraction", ++extractions);
    const text = JSON.stringify({ rows: [{
      topic: "sourcing", sourceId: "s1", proposedStatus: "Manufacturer claim", passage,
      statement: "The fictional supplier says it packs tea in Malaysia.", scope: "Packing location only",
    }] });
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  }
  if (["127.0.0.1", "localhost"].includes(url.hostname)) return localFetch(input, init);
  throw new Error("External requests are disabled in this rehearsal.");
};
