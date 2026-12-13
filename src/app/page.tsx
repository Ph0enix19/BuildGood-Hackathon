export default function Preview() {
  return (
    <main style={{ fontFamily: "system-ui", maxWidth: "30rem", margin: "12vh auto", padding: "1.5rem" }}>
      <h1>BuildGood</h1>
      <p>This phone preview connects to the public catalogue.</p>
      <a href="/api/examples">View published packs as JSON</a>
    </main>
  );
}
