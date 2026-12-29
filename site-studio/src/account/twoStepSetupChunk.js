// The set-up's code for the two-step offer, loaded when the person chooses to set up, and again if that fails
// (SCRUM-294, story 1.5 row 39). Chromium and WebKit can keep a failed import as failed for the life of the document,
// so a later try asks for the chunk with a query added, as the pages' retries do (main.jsx).
import { copyText } from '../ui/copyText.js';

const importSetup = () => import('./TwoStepSetup.jsx');
let failedLoads = 0;

/** The address of the set-up's chunk, read from the import above as the build wrote it; null if it cannot be found. */
function setupAddress() {
  const found = /["'`]([^"'`]*TwoStepSetup[^"'`]*\.jsx?)["'`]/.exec(String(importSetup));
  if (!found) return null;
  try {
    const address = new URL(found[1], import.meta.url);
    return address.origin === location.origin ? address.href : null;
  } catch {
    return null;
  }
}

/** The set-up's module. After a failed load, each call that fails at the plain address asks a new one. */
export async function loadTwoStepSetup() {
  try {
    try {
      return await importSetup();
    } catch (error) {
      const address = failedLoads > 0 ? setupAddress() : null;
      if (!address) throw error;
      return await import(/* @vite-ignore */ `${address}?retry=${failedLoads}`);
    }
  } catch (error) {
    failedLoads += 1;
    throw error;
  }
}

// copyText is a chunk of its own that the set-up imports and the invitation page does not: a retry could not mend its
// failure. Holding it here loads it with the offer (a plain unused import would be dropped by the build).
loadTwoStepSetup.alsoNeeds = copyText;
