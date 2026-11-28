import type { QuestionDefinition, ResearchSession } from '../types';

// Organiza las observaciones estructuradas por institución y, dentro de cada una, por pregunta.
// La usan la pantalla y el PDF, así que ambos muestran exactamente lo mismo.
// El estudiante se identifica solo por su código, nunca por su nombre.

export type AnswerTone = 'si' | 'parcial' | 'no' | 'otro' | 'sin';

export interface ObservationAnswer {
  sessionId: string;
  studentCode: string;
  formCode: string;
  grade: string;
  date: string;
  tutor: string;
  answer: string;
  shortAnswer: string;
  tone: AnswerTone;
  evidence: string;
  notes: string;
}

export interface ObservationForm {
  sessionId: string;
  studentCode: string;
  formCode: string;
  grade: string;
  date: string;
  tutor: string;
  answers: Record<string, ObservationAnswer>;
}

export interface AnswerCount {
  label: string;
  tone: AnswerTone;
  count: number;
}

export interface ObservationQuestionReport {
  id: string;
  code: string;
  prompt: string;
  answers: ObservationAnswer[];
  summary: AnswerCount[];
}

export interface InstitutionReport {
  name: string;
  studentCount: number;
  tutors: string[];
  grades: string[];
  forms: ObservationForm[];
  questions: ObservationQuestionReport[];
}

const compare = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true });

export function formatDay(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : date;
}

/** Versión corta de una respuesta, para tablas y etiquetas. */
function describeAnswer(scale: string, observed: boolean): { shortAnswer: string; tone: AnswerTone } {
  if (!observed) return { shortAnswer: 'No observado', tone: 'sin' };
  if (!scale) return { shortAnswer: 'Sin dato', tone: 'sin' };
  if (/^s[ií](\s|$)/i.test(scale)) return { shortAnswer: 'Sí', tone: 'si' };
  if (/^no(\s|$)/i.test(scale)) return { shortAnswer: 'No', tone: 'no' };
  if (/^parcial/i.test(scale)) return { shortAnswer: 'Parcial', tone: 'parcial' };
  // Reacciones de OBS8.
  if (/^aceptaci[oó]n pasiva/i.test(scale)) return { shortAnswer: 'Pasiva', tone: 'otro' };
  if (/^desconcierto/i.test(scale)) return { shortAnswer: 'Confusión', tone: 'otro' };
  if (/^indiferencia/i.test(scale)) return { shortAnswer: 'Indiferente', tone: 'otro' };
  return { shortAnswer: scale.split(/ \/ |\(/)[0].trim(), tone: 'otro' };
}

function summarize(answers: ObservationAnswer[]): AnswerCount[] {
  const order: AnswerTone[] = ['si', 'parcial', 'no', 'otro', 'sin'];
  const counts = new Map<string, AnswerCount>();
  for (const answer of answers) {
    const entry = counts.get(answer.shortAnswer) || { label: answer.shortAnswer, tone: answer.tone, count: 0 };
    entry.count += 1;
    counts.set(answer.shortAnswer, entry);
  }
  return Array.from(counts.values()).sort((a, b) => order.indexOf(a.tone) - order.indexOf(b.tone) || b.count - a.count || compare(a.label, b.label));
}

export function buildObservationReport(sessions: ResearchSession[], questions: QuestionDefinition[]): InstitutionReport[] {
  const observationQuestions = questions.filter((question) => question.instrumentType === 'OBS').sort((a, b) => a.order - b.order);
  const byInstitution = new Map<string, ResearchSession[]>();
  for (const session of sessions) {
    if (session.instrumentType !== 'OBS') continue;
    const name = session.institution?.trim() || 'Sin institución';
    byInstitution.set(name, [...(byInstitution.get(name) || []), session]);
  }

  return Array.from(byInstitution.entries()).sort(([a], [b]) => compare(a, b)).map(([name, list]) => {
    const forms: ObservationForm[] = list.map((session) => {
      const base = {
        sessionId: session.id,
        studentCode: session.studentPseudonym?.trim() || 'Sin código',
        formCode: session.instrumentCode,
        grade: session.grade || '',
        date: session.date,
        tutor: session.researcherName || 'Sin dato'
      };
      const answers: Record<string, ObservationAnswer> = {};
      for (const question of observationQuestions) {
        const record = session.observationRecords?.[question.id];
        if (!record) continue;
        const observed = record.observed !== 'not_applicable';
        const answer = observed ? record.scaleValue || 'Sin dato' : 'No observado';
        answers[question.id] = {
          ...base,
          answer,
          ...describeAnswer(record.scaleValue || '', observed),
          evidence: (observed ? record.observableEvidence : record.notObservedReason)?.trim() || '',
          notes: record.contextualNotes?.trim() || ''
        };
      }
      return { ...base, answers };
    }).sort((a, b) => compare(a.studentCode, b.studentCode) || a.date.localeCompare(b.date) || compare(a.formCode, b.formCode));

    return {
      name,
      studentCount: new Set(forms.map((form) => form.studentCode)).size,
      tutors: Array.from(new Set(forms.map((form) => form.tutor))).sort(compare),
      grades: Array.from(new Set(forms.map((form) => form.grade).filter(Boolean))).sort(compare),
      forms,
      questions: observationQuestions.map((question) => {
        const answers = forms.flatMap((form) => form.answers[question.id] ? [form.answers[question.id]] : []);
        return { id: question.id, code: question.code, prompt: question.prompt, answers, summary: summarize(answers) };
      })
    };
  });
}
