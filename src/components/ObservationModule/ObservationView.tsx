import React, { useMemo, useState } from 'react';
import { ChevronDown, Download, Eye, School } from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { useAuth } from '../../context/AuthContext';
import { buildObservationReport, formatDay, type AnswerTone, type InstitutionReport } from '../../utils/observationReport';

const ALL = '';

const TONE_STYLE: Record<AnswerTone, string> = {
  si: 'border-emerald-200 bg-emerald-100 text-emerald-900',
  parcial: 'border-amber-200 bg-amber-100 text-amber-900',
  no: 'border-rose-200 bg-rose-100 text-rose-900',
  otro: 'border-teal-200 bg-teal-50 text-teal-900',
  sin: 'border-slate-200 bg-slate-100 text-slate-600'
};

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

const fileSafe = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'institucion';

const InstitutionCard: React.FC<{
  institution: InstitutionReport;
  initiallyOpen: boolean;
  downloading: boolean;
  onDownload: () => void;
}> = ({ institution, initiallyOpen, downloading, onDownload }) => {
  const [open, setOpen] = useState(initiallyOpen);
  const panelId = `obs-${institution.forms[0]?.sessionId}`;
  return (
    <article className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <h2 className="min-w-0 flex-1 basis-64">
          <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-controls={panelId} className="flex min-h-11 w-full items-center gap-3 text-left">
            <School className="h-7 w-7 shrink-0 text-emerald-700" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-base font-extrabold leading-snug text-slate-900">{institution.name}</span>
              <span className="block text-xs font-medium text-slate-500">{plural(institution.studentCount, 'estudiante', 'estudiantes')} · {plural(institution.forms.length, 'formulario', 'formularios')}</span>
            </span>
            <ChevronDown className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        </h2>
        <button type="button" onClick={onDownload} disabled={downloading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-emerald-300 bg-white px-3 text-xs font-bold text-emerald-900 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50">
          <Download className="h-4 w-4" aria-hidden="true" /> PDF de esta institución
        </button>
      </header>

      {open && (
        <div id={panelId} className="space-y-3 border-t border-slate-100 p-4 sm:p-5">
          {institution.questions.map((question) => (
            <details key={question.id} open className="group rounded-xl border border-slate-200 bg-slate-50/60">
              <summary className="flex cursor-pointer list-none items-start gap-3 p-4 [&::-webkit-details-marker]:hidden">
                <span className="rounded-lg bg-emerald-800 px-2 py-1 font-mono text-xs font-bold text-white">{question.code}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold leading-snug text-slate-900">{question.prompt}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {question.summary.map((item) => <span key={item.label} className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${TONE_STYLE[item.tone]}`}>{item.label}: {item.count}</span>)}
                  </span>
                </span>
                <ChevronDown className="h-5 w-5 shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              {question.answers.length === 0 ? (
                <p className="border-t border-slate-200 p-4 text-sm text-slate-500">Sin respuestas registradas.</p>
              ) : (
                <ul className="divide-y divide-slate-200 border-t border-slate-200">
                  {question.answers.map((answer) => (
                    <li key={answer.sessionId} className="grid gap-2 bg-white p-4 last:rounded-b-xl md:grid-cols-[10rem_9rem_minmax(0,1fr)] md:gap-4">
                      <div>
                        <span className="font-mono text-sm font-bold text-emerald-800">{answer.studentCode}</span>
                        <span className="block text-[11px] text-slate-500">{formatDay(answer.date)}{answer.grade ? ` · ${answer.grade}` : ''}</span>
                        <span className="block text-[11px] text-slate-500">Tutor: {answer.tutor}</span>
                      </div>
                      <div><span className={`inline-block rounded-lg border px-2 py-1 text-xs font-bold ${TONE_STYLE[answer.tone]}`}>{answer.answer}</span></div>
                      <div className="min-w-0 break-words text-sm leading-6 text-slate-700">
                        <p className="whitespace-pre-wrap">{answer.evidence ? <>{answer.tone === 'sin' && <strong>Motivo: </strong>}{answer.evidence}</> : <span className="text-slate-400">Sin evidencia registrada</span>}</p>
                        {answer.notes && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-500">Notas: {answer.notes}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          ))}
        </div>
      )}
    </article>
  );
};

export const ObservationView: React.FC = () => {
  const { user } = useAuth();
  const { sessions, questions, logAction } = useProject();
  const [selected, setSelected] = useState(ALL);
  const [downloading, setDownloading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const isAdmin = user?.role === 'admin';

  const report = useMemo(() => buildObservationReport(sessions, questions), [sessions, questions]);
  // Si la institución elegida deja de existir (se borraron sus formularios), se vuelve a «todas».
  const current = report.some((item) => item.name === selected) ? selected : ALL;
  const shown = current === ALL ? report : report.filter((item) => item.name === current);
  const totalForms = shown.reduce((total, item) => total + item.forms.length, 0);
  const totalStudents = shown.reduce((total, item) => total + item.studentCount, 0);

  const download = async (name: string) => {
    const institutions = name === ALL ? report : report.filter((item) => item.name === name);
    if (institutions.length === 0 || downloading) return;
    setDownloading(true);
    setErrorMessage('');
    try {
      // El generador de PDF pesa bastante: solo se carga cuando alguien lo pide.
      const { createObservationPdf } = await import('./ObservationPdf');
      const now = new Date();
      const blob = await createObservationPdf({
        institutions,
        allInstitutions: name === ALL,
        author: user?.name || 'SIMECT',
        generatedAt: now,
        logoSrc: `${window.location.origin}/simectblanco.png`
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const day = new Intl.DateTimeFormat('en-CA').format(now);
      anchor.download = `observacion_estructurada_${name === ALL ? 'todas' : fileSafe(name)}_${day}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      if (isAdmin) logAction('export_data', 'system', 'observation-pdf', `PDF de observación estructurada: ${name === ALL ? 'todas las instituciones' : name}`);
    } catch (error) {
      console.error('No se pudo generar el PDF.', error);
      setErrorMessage('No se pudo generar el PDF. Revisa la conexión e inténtalo de nuevo.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-slate-900"><Eye className="h-6 w-6 text-emerald-700" aria-hidden="true" /> Observación estructurada</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-600">
          {isAdmin ? 'Lo que registró cada tutor' : 'Lo que registraste'}, organizado por institución y por pregunta. Cada estudiante aparece con su código asignado.
        </p>
        {report.length > 0 && (
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <label className="flex min-w-0 flex-1 basis-64 flex-col gap-1 text-sm font-semibold text-slate-800 sm:max-w-md">
              Institución
              <select value={current} onChange={(event) => setSelected(event.target.value)} className="min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-normal text-slate-900">
                <option value={ALL}>Todas las instituciones ({report.length})</option>
                {report.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => void download(current)} disabled={downloading} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-5 text-sm font-extrabold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-60">
              <Download className="h-4 w-4" aria-hidden="true" />
              {downloading ? 'Generando PDF…' : current === ALL ? 'Descargar PDF de todas' : 'Descargar PDF de la institución'}
            </button>
            <p className="w-full text-xs font-semibold text-slate-500" role="status">
              {plural(shown.length, 'institución', 'instituciones')} · {plural(totalStudents, 'estudiante', 'estudiantes')} · {plural(totalForms, 'formulario de observación', 'formularios de observación')}
            </p>
          </div>
        )}
      </header>

      {errorMessage && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">{errorMessage}</p>}

      {report.length === 0 && (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Todavía no hay formularios de observación estructurada.</p>
      )}

      {shown.map((institution) => (
        <InstitutionCard
          key={`${current}|${institution.name}`}
          institution={institution}
          initiallyOpen={shown.length === 1}
          downloading={downloading}
          onDownload={() => void download(institution.name)}
        />
      ))}
    </div>
  );
};
