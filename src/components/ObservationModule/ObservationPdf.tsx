import React from 'react';
import { Document, Font, Image, Page, StyleSheet, Text, View, pdf } from '@react-pdf/renderer';
import { formatDay, type AnswerTone, type InstitutionReport, type ObservationQuestionReport } from '../../utils/observationReport';

// PDF de la observación estructurada: portada, resumen y un capítulo por institución
// (tabla de respuestas por código y detalle pregunta por pregunta).

/* ---------- Tema: los colores de SIMECT (src/index.css) ---------- */
const TEMA = {
  portada: '#0b211d',
  bosque: '#173d30',
  titulo: '#14372c',
  tinta: '#1b3024',
  gris: '#586b5e',
  linea: '#e0e7df',
  lineaFuerte: '#cbd6cb',
  fondo: '#f5f7f2',
  acento: '#456b50',
  acentoSuave: '#eef5ed',
  lima: '#b5dc98',
  claro: '#f3f7f1',
  fuente: 'Helvetica',
  negrita: 'Helvetica-Bold',
  serif: 'Times-Bold'
};

const TONOS: Record<AnswerTone, { fondo: string; texto: string }> = {
  si: { fondo: '#dcecdf', texto: '#203a2c' },
  parcial: { fondo: '#f4edcf', texto: '#584522' },
  no: { fondo: '#f6e3de', texto: '#673b38' },
  otro: { fondo: '#e2f1ed', texto: '#215249' },
  sin: { fondo: '#edf1eb', texto: '#586b5e' }
};

// Las palabras no se parten con guiones al final de línea.
Font.registerHyphenationCallback((word) => [word]);

/**
 * Las fuentes integradas del PDF solo cubren el alfabeto latino: se sustituyen flechas y símbolos
 * comunes, se quitan los emojis y se cortan las cadenas sin espacios que se saldrían de la celda.
 */
function limpiar(value: string): string {
  return value
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/[→⇒➔]/g, '->')
    .replace(/[←⇐]/g, '<-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/−/g, '-')
    .replace(/[✓✔]/g, '(sí)')
    .replace(/[✗✘]/g, '(no)')
    .replace(/[\p{Extended_Pictographic}‍️]/gu, (char) => (char === '©' || char === '®' ? char : ''))
    .replace(/[^\n\x20-\x7e -ÿŒœŠšŸŽžƒˆ˜–—‘’‚“”„†‡•…‰‹›€™]/gu, '?')
    .replace(/\S{40}(?=\S)/g, '$& ')
    .trim();
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/* ---------- Estilos ---------- */
const t = TEMA;
const s = StyleSheet.create({
  portada: { backgroundColor: t.portada, color: t.claro, padding: 56, fontFamily: t.fuente },
  portadaLogo: { width: 113, height: 40 },
  portadaCuerpo: { marginTop: 170 },
  portadaBarra: { width: 64, height: 6, backgroundColor: t.lima, marginBottom: 24 },
  portadaSobre: { fontSize: 11, color: t.lima, marginBottom: 10 },
  portadaTitulo: { fontFamily: t.serif, fontSize: 40, lineHeight: 1.1, marginBottom: 16, maxWidth: 400 },
  portadaSubtitulo: { fontSize: 15, lineHeight: 1.4, color: '#d5e4d8', maxWidth: 440 },
  portadaPie: { position: 'absolute', left: 56, right: 56, bottom: 56, flexDirection: 'row', justifyContent: 'space-between', gap: 16, borderTopWidth: 1, borderTopColor: '#2c4a40', paddingTop: 14 },
  portadaMeta: { flex: 1 },
  portadaMetaEtiqueta: { fontSize: 8.5, color: '#9db5a5', marginBottom: 3 },
  portadaMetaValor: { fontSize: 10.5, color: t.claro },

  pagina: { backgroundColor: '#ffffff', color: t.tinta, paddingTop: 66, paddingBottom: 60, paddingHorizontal: 44, fontFamily: t.fuente, fontSize: 9.5 },
  encabezado: { position: 'absolute', top: 26, left: 44, right: 44, flexDirection: 'row', justifyContent: 'space-between', gap: 14, fontSize: 8.5, color: t.gris, borderBottomWidth: 0.75, borderBottomColor: t.linea, paddingBottom: 8 },
  pie: { position: 'absolute', bottom: 26, left: 44, right: 44, flexDirection: 'row', justifyContent: 'space-between', fontSize: 8.5, color: t.gris },
  numeroPagina: { position: 'absolute', bottom: 26, right: 44, width: 120, textAlign: 'right', fontSize: 8.5, color: t.gris },

  cabecera: { flexDirection: 'row', marginBottom: 12 },
  cabeceraNumero: { fontFamily: t.negrita, fontSize: 11, color: t.acento, width: 26, paddingTop: 5 },
  cabeceraTitulo: { flex: 1, fontFamily: t.serif, fontSize: 20, lineHeight: 1.2, color: t.titulo },
  subtitulo: { fontFamily: t.negrita, fontSize: 11.5, color: t.titulo, marginTop: 18, marginBottom: 8 },
  destacado: { backgroundColor: t.acentoSuave, borderLeftWidth: 3, borderLeftColor: t.acento, padding: 12, marginBottom: 14, fontSize: 9.5, lineHeight: 1.5 },
  nota: { fontSize: 8.5, color: t.gris, marginTop: 6, lineHeight: 1.4 },

  cifras: { flexDirection: 'row', gap: 12, marginBottom: 4 },
  cifra: { flex: 1, borderTopWidth: 2, borderTopColor: t.acento, paddingTop: 7 },
  cifraValor: { fontFamily: t.serif, fontSize: 22, lineHeight: 1.2, color: t.acento },
  cifraEtiqueta: { fontSize: 8.5, color: t.gris, marginTop: 2 },

  filaCab: { flexDirection: 'row', backgroundColor: t.bosque, paddingVertical: 5 },
  celdaCab: { fontFamily: t.negrita, fontSize: 8.5, color: t.claro, paddingHorizontal: 6 },
  fila: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: t.lineaFuerte, paddingVertical: 5 },
  filaAlterna: { backgroundColor: t.fondo },
  // lineHeight siempre junto a fontSize: sin él, el PDF lo calcula con el tamaño por defecto (18).
  celda: { paddingHorizontal: 6, fontSize: 9, lineHeight: 1.35 },
  codigo: { fontFamily: t.negrita, color: t.titulo },
  meta: { fontSize: 7.5, lineHeight: 1.3, color: t.gris, marginTop: 2 },

  chip: { borderRadius: 3, paddingVertical: 2, paddingHorizontal: 3, fontSize: 8, textAlign: 'center', fontFamily: t.negrita },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 6 },

  pregunta: { marginBottom: 16 },
  preguntaCab: { flexDirection: 'row', backgroundColor: t.acentoSuave, borderLeftWidth: 3, borderLeftColor: t.acento, padding: 8, marginBottom: 6 },
  preguntaCodigo: { fontFamily: t.negrita, fontSize: 10, color: t.acento, width: 38 },
  preguntaTexto: { flex: 1, fontFamily: t.negrita, fontSize: 10, lineHeight: 1.35, color: t.titulo }
});

const Chip = ({ tono, children }: { tono: AnswerTone; children: string }) => (
  <Text style={[s.chip, { backgroundColor: TONOS[tono].fondo, color: TONOS[tono].texto }]}>{children}</Text>
);

const EncabezadoPie = ({ derecha, autor }: { derecha: string; autor: string }) => (
  <>
    <View style={s.encabezado} fixed>
      <Text>SIMECT · Observación estructurada</Text>
      <Text style={{ maxWidth: 300, textAlign: 'right' }}>{limpiar(derecha)}</Text>
    </View>
    <View style={s.pie} fixed>
      <Text>Generado por {limpiar(autor)} · Documento confidencial de investigación</Text>
    </View>
    <Text style={s.numeroPagina} fixed render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
  </>
);

const Cabecera = ({ numero, titulo }: { numero: number; titulo: string }) => (
  <View style={s.cabecera} minPresenceAhead={80}>
    <Text style={s.cabeceraNumero}>{numero}</Text>
    <Text style={s.cabeceraTitulo}>{limpiar(titulo)}</Text>
  </View>
);

const Cifras = ({ items }: { items: [number, string][] }) => (
  <View style={s.cifras} wrap={false}>
    {items.map(([valor, etiqueta]) => (
      <View key={etiqueta} style={s.cifra}>
        <Text style={s.cifraValor}>{valor}</Text>
        <Text style={s.cifraEtiqueta}>{etiqueta}</Text>
      </View>
    ))}
  </View>
);

/** Una fila por formulario y una columna por pregunta: de un vistazo, qué respondió cada código. */
const TablaPorCodigo = ({ institucion }: { institucion: InstitutionReport }) => {
  const ancho = `${79 / Math.max(institucion.questions.length, 1)}%`;
  const cabecera = (
    <View style={s.filaCab}>
      <Text style={[s.celdaCab, { width: '21%' }]}>Código</Text>
      {institucion.questions.map((question) => <Text key={question.id} style={[s.celdaCab, { width: ancho, textAlign: 'center', paddingHorizontal: 1 }]}>{question.code}</Text>)}
    </View>
  );
  const fila = (form: InstitutionReport['forms'][number], index: number) => (
    <View key={form.sessionId} style={[s.fila, { alignItems: 'center' }, index % 2 ? s.filaAlterna : {}]} wrap={false}>
      <View style={[s.celda, { width: '21%' }]}>
        <Text style={s.codigo}>{limpiar(form.studentCode)}</Text>
        <Text style={s.meta}>{formatDay(form.date)}</Text>
      </View>
      {institucion.questions.map((question) => {
        const answer = form.answers[question.id];
        const corta = answer ? (answer.shortAnswer === 'No observado' ? 'N. obs.' : answer.shortAnswer) : '–';
        // Solo respuestas antiguas fuera de las opciones actuales podrían no caber en la celda.
        const texto = corta.length > 11 ? `${corta.slice(0, 9)}.` : corta;
        return (
          <View key={question.id} style={{ width: ancho, paddingHorizontal: 1.5 }}>
            <Chip tono={answer?.tone || 'sin'}>{limpiar(texto)}</Chip>
          </View>
        );
      })}
    </View>
  );
  return (
    <View>
      <View wrap={false}>
        <Text style={s.subtitulo}>Respuestas por código de estudiante</Text>
        {cabecera}
        {institucion.forms.slice(0, 1).map(fila)}
      </View>
      {institucion.forms.slice(1).map((form, index) => fila(form, index + 1))}
      <Text style={s.nota}>N. obs.: no observado. Las respuestas abreviadas aparecen completas en el detalle por pregunta.</Text>
    </View>
  );
};

const DetallePregunta = ({ question, titulo }: { question: ObservationQuestionReport; titulo?: string }) => {
  const fila = (answer: ObservationQuestionReport['answers'][number], index: number) => {
    const evidencia = limpiar(answer.evidence);
    const notas = limpiar(answer.notes);
    // Solo las filas muy largas pueden continuar en la página siguiente.
    const larga = evidencia.length + notas.length > 700 || evidencia.split('\n').length > 12;
    return (
      <View key={answer.sessionId} style={[s.fila, index % 2 ? s.filaAlterna : {}]} wrap={larga}>
        <View style={[s.celda, { width: '21%' }]}>
          <Text style={s.codigo}>{limpiar(answer.studentCode)}</Text>
          <Text style={s.meta}>{formatDay(answer.date)}{answer.grade ? ` · ${limpiar(answer.grade)}` : ''}</Text>
          <Text style={s.meta}>Tutor: {limpiar(answer.tutor)}</Text>
        </View>
        <View style={{ width: '20%', paddingHorizontal: 6 }}>
          <Chip tono={answer.tone}>{limpiar(answer.answer)}</Chip>
        </View>
        <View style={[s.celda, { width: '59%' }]}>
          <Text>{evidencia ? `${answer.tone === 'sin' ? 'Motivo: ' : ''}${evidencia}` : 'Sin evidencia registrada'}</Text>
          {notas ? <Text style={s.meta}>Notas: {notas}</Text> : null}
        </View>
      </View>
    );
  };
  const primera = question.answers[0];
  const primeraCorta = !primera || primera.evidence.length + primera.notes.length <= 700;
  return (
    <View style={s.pregunta}>
      {/* El título de la pregunta nunca queda solo al final de una página. */}
      <View wrap={!primeraCorta} minPresenceAhead={primeraCorta ? 0 : 120}>
        {titulo ? <Text style={[s.subtitulo, { marginTop: 0 }]}>{titulo}</Text> : null}
        <View style={s.preguntaCab} wrap={false}>
          <Text style={s.preguntaCodigo}>{question.code}</Text>
          <Text style={s.preguntaTexto}>{limpiar(question.prompt)}</Text>
        </View>
        {question.answers.length === 0 ? <Text style={s.nota}>Sin respuestas registradas.</Text> : (
          <>
            <View style={s.chips}>
              {question.summary.map((item) => <Chip key={item.label} tono={item.tone}>{limpiar(`${item.label}: ${item.count}`)}</Chip>)}
            </View>
            <View style={s.filaCab}>
              <Text style={[s.celdaCab, { width: '21%' }]}>Código</Text>
              <Text style={[s.celdaCab, { width: '20%' }]}>Respuesta</Text>
              <Text style={[s.celdaCab, { width: '59%' }]}>Evidencia observada</Text>
            </View>
            {fila(question.answers[0], 0)}
          </>
        )}
      </View>
      {question.answers.slice(1).map((answer, index) => fila(answer, index + 1))}
    </View>
  );
};

export interface ObservationPdfData {
  institutions: InstitutionReport[];
  /** true cuando el documento reúne todas las instituciones con observaciones. */
  allInstitutions: boolean;
  author: string;
  generatedAt: Date;
  logoSrc: string;
}

export const ObservationPdfDocument = ({ institutions, allInstitutions, author, generatedAt, logoSrc }: ObservationPdfData) => {
  const fecha = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long' }).format(generatedAt);
  const alcance = allInstitutions ? 'Todas las instituciones' : institutions[0]?.name || '';
  const totalForms = institutions.reduce((total, item) => total + item.forms.length, 0);
  const totalStudents = institutions.reduce((total, item) => total + item.studentCount, 0);
  const tutors = new Set(institutions.flatMap((item) => item.tutors)).size;
  const questions = institutions[0]?.questions || [];

  return (
    <Document title={limpiar(`Observación estructurada — ${alcance}`)} author={limpiar(author)} subject="Observación estructurada" language="es">
      <Page size="A4" style={s.portada}>
        <Image src={logoSrc} style={s.portadaLogo} />
        <View style={s.portadaCuerpo}>
          <View style={s.portadaBarra} />
          <Text style={s.portadaSobre}>Informe de instrumentos · OBS1 a OBS{questions.length}</Text>
          <Text style={s.portadaTitulo}>Observación estructurada</Text>
          <Text style={s.portadaSubtitulo}>{limpiar(alcance)}</Text>
        </View>
        <View style={s.portadaPie}>
          {[['Generado por', author], ['Fecha', fecha], ['Contenido', `${plural(institutions.length, 'institución', 'instituciones')} · ${plural(totalForms, 'formulario', 'formularios')}`]].map(([label, value]) => (
            <View key={label} style={s.portadaMeta}>
              <Text style={s.portadaMetaEtiqueta}>{label}</Text>
              <Text style={s.portadaMetaValor}>{limpiar(value)}</Text>
            </View>
          ))}
        </View>
      </Page>

      <Page size="A4" style={s.pagina}>
        <EncabezadoPie derecha={alcance} autor={author} />
        <Cabecera numero={1} titulo="Resumen" />
        <Text style={s.destacado}>
          Registro de las conductas que cada tutor observó durante la interacción de los estudiantes con el Sistema Tutor Inteligente. Los estudiantes se identifican únicamente por su código asignado.
        </Text>
        <Cifras items={[[institutions.length, institutions.length === 1 ? 'institución' : 'instituciones'], [totalStudents, 'estudiantes observados'], [totalForms, 'formularios'], [tutors, tutors === 1 ? 'tutor' : 'tutores']]} />

        <Text style={s.subtitulo}>Instituciones incluidas</Text>
        <View style={s.filaCab}>
          <Text style={[s.celdaCab, { width: '40%' }]}>Institución</Text>
          <Text style={[s.celdaCab, { width: '14%', textAlign: 'center' }]}>Estudiantes</Text>
          <Text style={[s.celdaCab, { width: '14%', textAlign: 'center' }]}>Formularios</Text>
          <Text style={[s.celdaCab, { width: '32%' }]}>Tutores</Text>
        </View>
        {institutions.map((item, index) => (
          <View key={item.name} style={[s.fila, index % 2 ? s.filaAlterna : {}]} wrap={false}>
            <Text style={[s.celda, { width: '40%' }]}>{index + 2}. {limpiar(item.name)}</Text>
            <Text style={[s.celda, { width: '14%', textAlign: 'center' }]}>{item.studentCount}</Text>
            <Text style={[s.celda, { width: '14%', textAlign: 'center' }]}>{item.forms.length}</Text>
            <Text style={[s.celda, { width: '32%' }]}>{limpiar(item.tutors.join(', '))}</Text>
          </View>
        ))}

        <Text style={s.subtitulo} minPresenceAhead={60}>Preguntas del instrumento</Text>
        {questions.map((question) => (
          <View key={question.id} style={s.fila} wrap={false}>
            <Text style={[s.celda, s.codigo, { width: '11%' }]}>{question.code}</Text>
            <Text style={[s.celda, { width: '89%' }]}>{limpiar(question.prompt)}</Text>
          </View>
        ))}
      </Page>

      {institutions.map((institution, index) => (
        <Page key={institution.name} size="A4" style={s.pagina}>
          <EncabezadoPie derecha={institution.name} autor={author} />
          <Cabecera numero={index + 2} titulo={institution.name} />
          <Cifras items={[[institution.studentCount, 'estudiantes'], [institution.forms.length, 'formularios'], [institution.tutors.length, institution.tutors.length === 1 ? 'tutor' : 'tutores']]} />
          <Text style={s.nota}>
            {limpiar([institution.grades.length ? `Grados: ${institution.grades.join(', ')}` : '', `Tutores: ${institution.tutors.join(', ')}`].filter(Boolean).join('  ·  '))}
          </Text>
          <TablaPorCodigo institucion={institution} />
          <View break>
            {institution.questions.map((question, position) => (
              <DetallePregunta key={question.id} question={question} titulo={position === 0 ? 'Detalle por pregunta' : undefined} />
            ))}
          </View>
        </Page>
      ))}
    </Document>
  );
};

export async function createObservationPdf(data: ObservationPdfData): Promise<Blob> {
  return pdf(<ObservationPdfDocument {...data} />).toBlob();
}
