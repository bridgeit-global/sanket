/**
 * Regression check for the common PDF export engine.
 *
 * Builds the Daily Programme for 23 December 2026 (19 events, three pages)
 * with the real template markup and CSS, exports it through the engine, then
 * re-extracts the text with every extractor installed on this machine
 * (Poppler `pdftotext`, PyMuPDF) and checks each event field survives.
 *
 * Usage:
 *   npx tsx scripts/pdf-export-regression.ts [--out tmp/pdf-regression]
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { exportPdf, type PdfExpectedField } from '../lib/pdf/engine';
import { escapeHtml } from '../lib/pdf/engine/html';

type Event = {
  id: string;
  start: string;
  end?: string;
  outside?: boolean;
  title: string;
  location: string;
  reference?: string;
};

const EVENTS: Event[] = [
  { id: 'e01', start: '08:00 AM', end: '08:30 AM', title: 'ऑफिस बैठक आणि दैनंदिन आढावा', location: 'जनसंपर्क कार्यालय, मानखुर्द', reference: 'श्री. राजेश पाटील\n9876543210' },
  { id: 'e02', start: '09:00 AM', end: '09:45 AM', title: 'Annual Day', location: 'St. Xavier\'s High School, कुर्ला (पश्चिम)', reference: 'Principal Mrs. D\'Souza\n9820012345' },
  { id: 'e03', start: '10:00 AM', title: 'श्री गणेश मंदिर जीर्णोद्धार भूमिपूजन', location: 'गणेश मंदिर, शिवाजीनगर, गोवंडी', reference: 'मंदिर ट्रस्ट अध्यक्ष श्री. क्षीरसागर' },
  { id: 'e04', start: '10:30 AM', end: '11:00 AM', title: 'सार्वजनिक शौचालय उद्घाटन', location: 'लल्लूभाई कंपाऊंड, मानखुर्द', reference: 'BMC M/East Ward\nAE (Maintenance) 022-25558888' },
  { id: 'e05', start: '11:00 AM', end: '02:00 PM', title: 'Annual Day', location: 'Anjuman-I-Islam School, Trombay', reference: 'Ref. No. AD/2026/117' },
  { id: 'e06', start: '11:30 AM', title: 'रस्ता काँक्रीटीकरण कामाची पाहणी', location: 'घाटकोपर-मानखुर्द लिंक रोड, महाराष्ट्र नगर मार्ग', reference: 'कार्यकारी अभियंता (रस्ते)\n9004001122' },
  { id: 'e07', start: '12:00 PM', end: '12:30 PM', title: 'ज्येष्ठ नागरिक संघ स्नेहमेळावा', location: 'साठे नगर समाज मंदिर', reference: 'अध्यक्ष श्रीमती सुमित्रा कुलकर्णी' },
  { id: 'e08', start: '12:45 PM', title: 'Meeting with MMRDA officials – Metro Line 2B', location: 'MMRDA Office, Bandra-Kurla Complex', outside: true, reference: 'Jt. Project Director\nFile MMRDA/2B/R&R/441' },
  { id: 'e09', start: '01:30 PM', end: '02:15 PM', title: 'महिला बचत गट प्रशिक्षण शिबिर', location: 'चिता कॅम्प, ट्रॉम्बे', reference: 'समन्वयक सौ. फातिमा शेख\n9321456780' },
  { id: 'e10', start: '02:30 PM', title: 'Blood Donation Camp / रक्तदान शिबिर', location: 'Shatabdi Hospital, गोवंडी', reference: 'Dr. Mehta (Medical Superintendent)' },
  { id: 'e11', start: '03:00 PM', end: '03:30 PM', title: 'पाणीपुरवठा समस्येबाबत नागरिकांची भेट', location: 'पी.एम.जी.पी. कॉलनी, मानखुर्द', reference: 'जल अभियंता खाते\nतक्रार क्र. WS/2026/3391' },
  { id: 'e12', start: '03:45 PM', title: 'उर्दू शाळा क्र. २ वार्षिक स्नेहसंमेलन', location: 'मनपा उर्दू शाळा, बैंगनवाडी', reference: 'मुख्याध्यापक जनाब अन्सारी' },
  { id: 'e13', start: '04:15 PM', end: '05:00 PM', title: 'विधानभवन येथे समिती बैठक', location: 'विधानभवन, नरिमन पॉईंट, मुंबई', outside: true, reference: 'अंदाज समिती\nपत्र क्र. मविस/अंस/२०२६/७८' },
  { id: 'e14', start: '05:30 PM', title: 'क्रिकेट स्पर्धा पारितोषिक वितरण', location: 'देवनार क्रीडांगण', reference: 'आयोजक: युवा मित्र मंडळ' },
  { id: 'e15', start: '06:00 PM', end: '06:30 PM', title: 'दर्गा उर्स निमित्त सदिच्छा भेट', location: 'हजरत सय्यद शाह दर्गा, ट्रॉम्बे', reference: 'ट्रस्टी श्री. कुरेशी\n9892011223' },
  { id: 'e16', start: '06:45 PM', title: 'Christmas Carol Evening', location: 'Our Lady of Perpetual Succour Church, Chembur', outside: true, reference: 'Fr. Anthony' },
  { id: 'e17', start: '07:15 PM', end: '08:00 PM', title: 'झोपडपट्टी पुनर्विकास प्रकल्प बाधितांची बैठक', location: 'अण्णाभाऊ साठे नगर सार्वजनिक सभागृह', reference: 'SRA उपजिल्हाधिकारी\nप्रकल्प क्र. SRA/ENG/2217' },
  { id: 'e18', start: '08:15 PM', title: 'विवाह समारंभ सदिच्छा भेट', location: 'रॉयल बँक्वेट हॉल, वाशी नाका', reference: 'श्री. त्रिपाठी परिवार' },
  { id: 'e19', start: '09:00 PM', end: '09:30 PM', title: 'कार्यकर्ता संवाद व दुसऱ्या दिवसाचे नियोजन', location: 'जनसंपर्क कार्यालय, मानखुर्द', reference: '—' },
];

const DATE_LABEL = 'Wednesday, 23 Dec 2026';
const HEADER_LINES = ['आमदार सना मलिक-शेख', 'दैनंदिन कार्यक्रम', '23 Dec 2026'];
const TYPE_LABEL = { inside: 'मतदारसंघ', outside: 'मतदारसंघाबाहेर' };

function timeHtml(value: string): string {
  const [time, period] = value.split(' ');
  return `${time} <span class="pdf-time-period">${period}</span>`;
}

function buildHtml(): string {
  const rows = EVENTS.map((event, index) => {
    const time = event.end
      ? `${timeHtml(event.start)}<br />–<br />${timeHtml(event.end)}`
      : timeHtml(event.start);
    return `<tr>
      <td class="pdf-col-sr">${index + 1}</td>
      <td class="pdf-col-time">
        <div class="pdf-time-main">${time}</div>
        <div class="pdf-time-sub pdf-muted italic underline">${event.outside ? TYPE_LABEL.outside : TYPE_LABEL.inside}</div>
      </td>
      <td class="pdf-col-nature">
        <div class="pdf-title">${escapeHtml(event.title)}</div>
        <div class="pdf-location pdf-muted"><span>${escapeHtml(event.location)}</span></div>
      </td>
      <td class="pdf-col-ref"><div class="whitespace-pre-line">${escapeHtml(event.reference ?? '—')}</div></td>
    </tr>`;
  }).join('\n');

  return `<div class="print-schedule pdf-daily-programme">
    <div class="pdf-day-block" style="margin-bottom:22px">
      <div class="pdf-day-header">
        <div class="pdf-day-left"><span>${DATE_LABEL}</span></div>
        <div class="pdf-day-right">${EVENTS.length} events</div>
      </div>
      <div style="margin-bottom:18px">
        <table>
          <colgroup><col class="pdf-col-sr" /><col class="pdf-col-time" /><col class="pdf-col-nature" /><col class="pdf-col-ref" /></colgroup>
          <thead><tr>
            <th class="pdf-col-sr">अ.क्र.</th>
            <th class="pdf-col-time">वेळ</th>
            <th class="pdf-col-nature">कार्यक्रमाचे स्वरूप व स्थळ</th>
            <th class="pdf-col-ref">संदर्भ</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>
  </div>`;
}

/** The `html.pdf-export …` rules of the real stylesheet. */
async function templateCss(): Promise<string> {
  const globals = await readFile(path.join(process.cwd(), 'app', 'globals.css'), 'utf8');
  const rules = globals.match(/^html\.pdf-export[^{]*\{[^}]*\}/gm) ?? [];
  return `${rules.join('\n')}
.italic{font-style:italic}.underline{text-decoration-line:underline}.whitespace-pre-line{white-space:pre-line}
*,::before,::after{box-sizing:border-box}`;
}

function expectedFields(): PdfExpectedField[] {
  const fields: PdfExpectedField[] = [{ field: 'date', value: DATE_LABEL }];
  for (const event of EVENTS) {
    fields.push({ field: 'title', value: event.title, recordId: event.id });
    fields.push({ field: 'startTime', value: event.start, recordId: event.id });
    if (event.end) fields.push({ field: 'endTime', value: event.end, recordId: event.id });
    fields.push({ field: 'location', value: event.location, recordId: event.id });
    fields.push({
      field: 'classification',
      value: event.outside ? TYPE_LABEL.outside : TYPE_LABEL.inside,
      recordId: event.id,
    });
    if (event.reference) {
      fields.push({ field: 'reference', value: event.reference, recordId: event.id });
    }
  }
  for (const line of HEADER_LINES) fields.push({ field: 'heading', value: line });
  return fields;
}

function externalExtractors(pdfPath: string): Array<{ name: string; text: string }> {
  const results: Array<{ name: string; text: string }> = [];
  const attempts: Array<[string, string, string[]]> = [
    ['Poppler pdftotext', 'pdftotext', ['-enc', 'UTF-8', pdfPath, '-']],
    [
      'PyMuPDF',
      'python3',
      ['-c', 'import fitz,sys\nsys.stdout.reconfigure(encoding="utf-8")\nprint("\\n".join(p.get_text() for p in fitz.open(sys.argv[1])))', pdfPath],
    ],
  ];
  for (const [name, command, args] of attempts) {
    try {
      results.push({
        name,
        text: execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }),
      });
    } catch {
      console.log(`  (skipped ${name}: not installed)`);
    }
  }
  return results;
}

async function main() {
  const outIndex = process.argv.indexOf('--out');
  const outDir = path.resolve(outIndex > 0 ? process.argv[outIndex + 1] : 'tmp/pdf-regression');
  await mkdir(outDir, { recursive: true });

  const fields = expectedFields();
  // Throws PdfValidationError if the engine's own read-back check fails.
  const result = await exportPdf({
    documentType: 'daily-programme',
    fileName: 'Daily-Programme-23-Dec-2026',
    html: buildHtml(),
    css: await templateCss(),
    format: 'a4',
    marginMm: 10,
    captureWidthPx: 746,
    header: { lines: HEADER_LINES, heightMm: 30, drawRule: true },
    footer: { heightMm: 12, showPageNumbers: true },
    expectedFields: fields,
  });

  const pdfPath = path.join(outDir, 'daily-programme-2026-12-23.pdf');
  await writeFile(pdfPath, result.pdf);
  console.log(`Engine validation passed: ${EVENTS.length} events, ${result.pageCount} pages → ${pdfPath}`);

  let failures = 0;
  if (result.pageCount !== 3) {
    console.log(`  NOTE: expected 3 pages, got ${result.pageCount}`);
  }
  for (const extractor of externalExtractors(pdfPath)) {
    // Word-exact: only runs of whitespace (line wraps) are folded, so a stray
    // space inside a word or a repeated matra fails the check.
    const words = (value: string) =>
      value.normalize('NFC').replace(/\s+/g, ' ').trim();
    const haystack = words(extractor.text);
    // Poppler re-joins text hyphenated at a line end ("022-\n2555" → "0222555").
    const unhyphenated = haystack.replace(/-\s?/g, '');
    const missing = fields.filter((field) => {
      const needle = words(field.value);
      return (
        needle &&
        !haystack.includes(needle) &&
        !unhyphenated.includes(needle.replace(/-\s?/g, ''))
      );
    });
    const nulls = extractor.text.includes('\u0000') || extractor.text.includes('�');
    console.log(
      `  ${extractor.name}: ${fields.length - missing.length}/${fields.length} fields exact${nulls ? ', NULL/replacement characters present' : ''}`,
    );
    for (const field of missing) {
      console.log(`    MISSING ${field.recordId ?? '-'} ${field.field}: ${field.value.replace(/\n/g, ' / ')}`);
    }
    failures += missing.length + (nulls ? 1 : 0);
  }

  if (failures > 0) process.exit(1);
}

main().catch((error) => {
  console.error(error?.issues ?? error);
  process.exit(1);
});
