// What a window shows only with every floor of a shared project (version 6 story 2.6, E06-REQ-18; INV-1): the project
// schedule, the bill of materials and the capacity plan. A total that lacks a floor looks like a total, so nothing of it
// is shown before every floor is loaded, and then from the whole project alone. Without a server every floor is there.
import { useEffect, useState } from 'react';
import { floorsNotLoaded, wholeProject } from './floorLoaded.js';
import { SHARED_PROJECT_MESSAGES } from './projects/sharedProject.js';

/** "Loading every floor: 3 of 12.", and why it stands still where there is no connection. */
export function LoadingFloors({ project, isDown }) {
  const total = project.floors.length;
  return <div className="every-floor" role="status">
    <p>{SHARED_PROJECT_MESSAGES.loadingFloors(total - floorsNotLoaded(project).length, total)}</p>
    {isDown && <p>{SHARED_PROJECT_MESSAGES.loadingOffline}</p>}
  </div>;
}

/**
 * Has `children(whole)` draw the window with the whole project; until then it asks for the floors that are not loaded
 * (`floorLine.need`) and says how far that is. The need ends with the window, and a floor that cannot be loaded ends it.
 */
export default function EveryFloor({ project, floorLine, isDown, children }) {
  const whole = wholeProject(project);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (whole || failed) return undefined;
    return floorLine.need(floorsNotLoaded(project), (floorId, isRead) => { if (!isRead) setFailed(true); });
  }, [Boolean(whole), failed, floorLine]);
  if (whole) return children(whole);
  if (failed) return <p className="every-floor" role="status">{SHARED_PROJECT_MESSAGES.notEveryFloor}</p>;
  return <LoadingFloors project={project} isDown={isDown}/>;
}
