import { Revision } from "../../src/contracts";
import { checks, unavailable, verifyRevision } from "./verify";

const file = document.querySelector<HTMLInputElement>("#file")!;
const key = document.querySelector<HTMLInputElement>("#key")!;
const status = document.querySelector("output")!;
const payload = document.querySelector("pre")!;
const form = document.querySelector("form")!;

function reset() {
  status.textContent = "";
  payload.textContent = "";
}
form.oninput = reset;
form.onsubmit = async event => {
  event.preventDefault();
  reset();
  const selected = file.files?.[0];
  if (!selected) return;
  const trusted = key.value.trim();
  let input;
  try {
    input = JSON.parse(await selected.text());
  } catch {
    status.textContent = checks.malformed;
    return;
  }
  try {
    const result = await verifyRevision(input, trusted);
    if (file.files?.[0] !== selected || trusted !== key.value.trim()) return;
    status.textContent = checks[result];
    if (result === "valid") payload.textContent = JSON.stringify(Revision.parse(JSON.parse(input.canonicalJson)), null, 2);
  } catch { status.textContent = unavailable; }
};
