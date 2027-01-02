import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, DownloadSimple, FileCode, FilePdf } from '@phosphor-icons/react';
import { REPORT_PAPERS } from './reportPaper.js';
import { unfinishedNumber } from './deviceLabel.js';
import { wholeProject } from './floorLoaded.js';
import { LoadingFloors } from './EveryFloor.jsx';
import { SHARED_PROJECT_MESSAGES } from './projects/sharedProject.js';
import './report-export.css';

// A button that waits for a file takes `aria-disabled`, not `disabled`, so that it keeps the focus it was pressed with.
// With `photos` false, as for a shared project, whose notes hold none yet, nothing is asked about survey photos.
// A report of all floors and a project file are made from the whole project alone (version 6 story 2.6, E06-REQ-18):
// `readEveryFloor(signal)` resolves to it, or to null where a floor cannot be loaded. The report of the floor shown needs
// that floor only. `floor` is null where the floor shown was deleted (version 6 story 2.6): it is no part of the project,
// and no report is made of it alone.
export default function ReportExportPanel({ project, floor, dori, photos = true, isDown = false, readEveryFloor, onDownload, onBackup }) {
  const [chosenScope, setScope] = useState('floor');
  const scope = floor ? chosenScope : 'project';
  const [paper, setPaper] = useState('letter');
  const [coverage, setCoverage] = useState(dori ? 'dori' : 'visibility');
  const [includePhotos, setIncludePhotos] = useState(true);
  const [report, setReport] = useState(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [previewUrl, setPreviewUrl] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(null);
  const job = useRef(null);
  /** The whole project that a project file is to be made of, until the page has been drawn as it is then. */
  const [toBackUp, setToBackUp] = useState(null);
  /** Which file waits for the floors, 'report' or 'backup', or null. */
  const [reading, setReading] = useState(null);
  const page = report?.pages[pageIndex];
  const busy = progress !== null;
  // No file while a number in it is not final: said here, and gone once it is saved or removed (E01-REQ-60).
  const unfinished = unfinishedNumber(project);

  useEffect(() => () => job.current?.abort(), []);
  // A report that is being prepared is not made once the floor shown was deleted. A project file goes on: it is made of
  // the project as it is when its floors are there.
  useEffect(() => {
    if (floor || !job.current || job.current.isBackup) return;
    setError(SHARED_PROJECT_MESSAGES.reportOutdated);
    cancel();
  }, [Boolean(floor)]);
  // A prepared report that holds a floor which has been deleted since is not offered any more (E06-REQ-45).
  const isOutdated = Boolean(report?.floorIds.some(id => !project.floors.some(one => one.id === id)));
  useEffect(() => {
    if (!isOutdated) return;
    setReport(null);
    setPreviewUrl('');
    setPageIndex(0);
    setError(SHARED_PROJECT_MESSAGES.reportOutdated);
  }, [isOutdated]);

  /** The whole project for the file `wanted`, or null where nothing is to be made: the wait was ended, or failed. */
  async function everyFloor(wanted, signal) {
    const now = wholeProject(project);
    if (now) return now;
    setReading(wanted);
    const whole = await readEveryFloor(signal);
    if (signal.aborted) return null;
    setReading(null);
    if (!whole) setError(SHARED_PROJECT_MESSAGES.notExported);
    return whole;
  }

  async function backup() {
    if (job.current) return;
    const controller = new AbortController();
    controller.isBackup = true;
    job.current = controller;
    setError('');
    try {
      const whole = await everyFloor('backup', controller.signal);
      if (whole) setToBackUp(whole);
    } finally {
      if (job.current === controller) job.current = null;
    }
  }
  // The right to make the file is the page's now, not the one it had at the press: the reading of the last floor may have
  // said that the role is another's. Drawn with what that reading said, so `onBackup` here is the page's latest.
  useEffect(() => {
    if (!toBackUp) return;
    setToBackUp(null);
    onBackup?.(toBackUp);
  }, [toBackUp]);
  // A role lost while the floors are read ends the wait for them.
  useEffect(() => {
    if (!onBackup && reading === 'backup') cancel();
  }, [Boolean(onBackup), reading]);
  useEffect(() => {
    if (!page) return;
    const url = URL.createObjectURL(new Blob([page.jpeg], { type: 'image/jpeg' }));
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [page]);

  function update(setter, value) {
    // The file that waits for the floors is not the one that is asked for now.
    if (reading) cancel();
    setter(value);
    setReport(null);
    setPreviewUrl('');
    setError('');
    setPageIndex(0);
  }

  async function prepare(event) {
    event.preventDefault();
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setReport(null);
    setPreviewUrl('');
    setPageIndex(0);
    setError('');
    setProgress(0);
    try {
      const source = scope === 'floor' ? project : await everyFloor('report', controller.signal);
      if (!source) return;
      const { buildDesignReport } = await import('./designReport.js');
      const floorIds = scope === 'floor' ? [floor.id] : source.floors.map(item => item.id);
      const result = await buildDesignReport(source, { floorIds, paper, coverage, includePhotos: photos && includePhotos }, {
        signal: controller.signal,
        onProgress: count => { if (!controller.signal.aborted) setProgress(count); },
      });
      if (!controller.signal.aborted) setReport({ ...result, floorIds });
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause.message || 'The PDF could not be prepared.');
    } finally {
      if (job.current === controller) job.current = null;
      if (!controller.signal.aborted) setProgress(null);
    }
  }

  function cancel() {
    job.current?.abort();
    job.current = null;
    setProgress(null);
    setReading(null);
  }

  function download() {
    const prefix = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'physec';
    const floorSuffix = floor?.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'floor';
    onDownload(report.blob, prefix + (scope === 'floor' ? '-' + floorSuffix : '') + '-design-report.pdf');
  }

  return <div className="report-export">
    <form onSubmit={prepare} className="report-options">
      <fieldset disabled={busy}>
        <legend>Printable design report</legend>
        <label className="text-field"><span>Floors</span>
          <select value={scope} onChange={event => update(setScope, event.target.value)}>
            {floor && <option value="floor">Current floor · {floor.name}</option>}
            <option value="project">All floors · {project.floors.length}</option>
          </select>
        </label>
        <label className="text-field"><span>Paper size</span>
          <select value={paper} onChange={event => update(setPaper, event.target.value)}>
            {Object.entries(REPORT_PAPERS).map(([id, size]) => <option value={id} key={id}>{size.label} landscape</option>)}
          </select>
        </label>
        <label className="text-field"><span>Plan coverage</span>
          <select value={coverage} onChange={event => update(setCoverage, event.target.value)}>
            <option value="visibility">Combined visibility</option>
            <option value="dori">Combined DORI</option>
            <option value="none">No coverage layer</option>
          </select>
        </label>
        {photos && <label className="report-photo-option"><input type="checkbox" checked={includePhotos}
          onChange={event => update(setIncludePhotos, event.target.checked)}/>Include survey photos</label>}
      </fieldset>
      <div className="report-export-actions">
        {report ? <button type="button" className="button primary" onClick={download}><DownloadSimple size={17}/>Download PDF</button>
          : <button type="submit" className="button primary" disabled={Boolean(unfinished)} aria-disabled={busy || Boolean(reading) || undefined}><FilePdf size={17}/>{busy ? 'Preparing PDF…' : 'Preview PDF'}</button>}
        {(busy || reading) && <button type="button" className="button secondary" onClick={cancel}>Cancel</button>}
      </div>
      {unfinished && <p className="report-error" role="status">{unfinished}</p>}
      {reading && <LoadingFloors project={project} isDown={isDown}/>}
      {busy && !reading && <p className="report-status" role="status">{progress ? progress + ' page(s) prepared' : 'Rendering floor plans…'}</p>}
      {error && <p className="report-error" role="alert">{error}</p>}
      {!!report?.warnings.length && <p className="report-error" role="status">{report.warnings.length} image(s) unavailable. The report marks missing images.</p>}
      {onBackup && <button type="button" className="text-button report-backup" onClick={backup} disabled={Boolean(unfinished)} aria-disabled={busy || Boolean(reading) || undefined}><FileCode size={16}/>Download editable project (JSON)</button>}
    </form>
    <section className="report-preview" aria-label="PDF report preview">
      {report && page ? <>
        <div className="report-preview-toolbar">
          <button type="button" className="icon-button" aria-label="Previous report page" disabled={pageIndex === 0}
            onClick={() => setPageIndex(index => index - 1)}><ArrowLeft size={16}/></button>
          <label>
            <span className="sr-only">Report page</span>
            <select aria-label="Report page" value={pageIndex} onChange={event => setPageIndex(Number(event.target.value))}>
              {report.pages.map((item, index) => <option value={index} key={index}>{index + 1}. {item.title} · {item.floorLabel}</option>)}
            </select>
          </label>
          <button type="button" className="icon-button" aria-label="Next report page" disabled={pageIndex + 1 >= report.pages.length}
            onClick={() => setPageIndex(index => index + 1)}><ArrowRight size={16}/></button>
        </div>
        {previewUrl && <img src={previewUrl} alt={page.title + ' · ' + page.floorLabel}/>}
        <p className="report-preview-count">Page {pageIndex + 1} of {report.pages.length}</p>
      </> : <div className="report-empty">
        <FilePdf size={34}/>
        <strong>Floor plans, schedules and survey records</strong>
        <p>Choose your export options to preview the pages before downloading.</p>
      </div>}
    </section>
  </div>;
}
