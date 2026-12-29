import {
  WARD_LETTER_TYPES,
  type LetterType,
  wardIssueTypeFromLetterType,
} from '@/lib/letters/templates';
import {
  wardIssueParagraphsHtml,
  wardIssueSubjectHtml,
} from '@/lib/letters/ward-issue-presets';

/** Shared layout CSS matching the fees concession Marathi letter. */
const LETTER_STYLE = `
    .var { font-weight: bold; }
    .top-row { display: flex; margin-bottom: 12px; justify-content: space-between; }
    .address { margin-left: 28px; margin-bottom: 12px; font-weight: normal; max-width: 100%; white-space: normal; overflow-wrap: anywhere; word-break: normal; }
    .recipient { margin-left: 28px; margin-bottom: 12px; font-weight: normal; max-width: 100%; white-space: normal; overflow-wrap: anywhere; word-break: normal; }
    .subject { font-weight: bold; margin-bottom: 12px; text-align: justify; }
    .salutation { font-weight: normal; }
    .paragraph { text-align: justify; text-indent: 28px; padding: 0; font-weight: normal; }
    .paragraph:last-of-type { margin-bottom: 0; }
    .member-list { text-align: left; text-indent: 0; padding: 0; font-weight: normal; }
    .right-tab { text-align: right; padding-right: 36px; font-weight: normal; }
    .right-tab-sign { text-align: right; padding-right: 28px; margin-top: 30px; font-weight: bold; }
    .letter-closing { text-align: right; }
    .letter-closing .signature-line { text-align: right; }
    .recipient-bottom { margin-top: 25px; font-weight: normal; max-width: 100%; white-space: normal; overflow-wrap: anywhere; word-break: normal; }
    .letter-title { text-align: center; font-weight: bold; font-size: 1em; margin: 16px 0 20px; text-decoration: underline; }
`;

const ROOT =
  'white-space: normal; font-family: inherit; font-size: 15px; line-height: 1.43; color: #000; margin: 0; font-weight: normal;';

const CLOSING = `<div class="right-tab">
    Yours faithfully,
  </div>
  <div class="right-tab-sign">
    (<span class="var">{{signatory}}</span>)
  </div>`;

const RATION_RECIPIENT_TOP = `To,<br>
  <div class="address">
    <span class="var" style="font-weight: bold;">Rationing Officer,</span><br>
    <span style="font-weight: normal;">{{rationOfficeAddress}}</span>
  </div>`;

const RATION_CLOSING = `<div class="right-tab">
    Yours faithfully,
  </div>
  <div class="right-tab">&nbsp;</div>
  <div class="right-tab-sign">
    (<span class="var">{{signatory}}</span>)
  </div>`;

const WARD_TEMPLATE_HTML = `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">{{toBlock}}</div>
  <div class="subject"><span style="font-weight: normal;">Subject:</span> <span class="var">{{subject}}</span></div>
  <div class="salutation">
    Sir/Madam,
  </div>
  {{paragraphsBlock}}
  ${CLOSING}
</div>`;

function wardIssueTemplateHtml(
  letterType: (typeof WARD_LETTER_TYPES)[number],
): string {
  const issueType = wardIssueTypeFromLetterType(letterType);
  if (!issueType) return WARD_TEMPLATE_HTML;
  return `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">{{toBlock}}</div>
  <div class="subject"><span style="font-weight: normal;">Subject:</span> ${wardIssueSubjectHtml(issueType, 'en')}</div>
  <div class="salutation">
    Sir/Madam,
  </div>
  ${wardIssueParagraphsHtml(issueType, 'en')}
  ${CLOSING}
</div>`;
}

export const EN_TEMPLATE_HTML: Record<LetterType, string> = {
  general: `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="recipient">{{toBlock}}</div>
  <div class="subject"><span style="font-weight: normal;">Subject:</span> <span class="var">{{subject}}</span></div>
  {{sandarbhBlock}}
  {{salutationBlock}}
  {{paragraphsBlock}}
  {{tableBlock}}
  ${CLOSING}
  {{belowSignatureBlock}}
</div>`,

  fees: `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">
    Headmaster / Principal,<br>
    <span class="var" style="font-weight: bold;">{{schoolName}}</span>,<br>
    <span style="font-weight: normal;">{{schoolAddress}}</span>
  </div>
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Request for fee concession for student <span class="var">{{studentName}}</span> in <span class="var">{{standard}}</span>
  </div>
  <div class="salutation">
    Sir/Madam,
  </div>
  <p class="paragraph">
    Through this letter, I request that fee concession be granted to <span class="var">{{studentName}}</span>, a student studying in <span class="var">{{standard}}</span> at your school.
  </p>
  <p class="paragraph">
    The financial condition of the student's parents is extremely weak, and they are currently unable to pay the full fees. Therefore, I humbly request you to kindly consider granting a full or partial fee concession, and also provide additional time and/or instalment facility for fee payment.
  </p>
  <p class="paragraph">
    Also, kindly permit the said student to attend school/college regularly so that there is no adverse effect on the student's education.
  </p>
  <p class="paragraph">
    I hope you will consider this matter sympathetically and take a positive decision.
  </p>
  ${CLOSING}
</div>`,

  'school-admission': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">
    Headmaster / Principal,<br>
    <span class="var" style="font-weight: bold;">{{schoolName}}</span>,<br>
    <span style="font-weight: normal;">{{schoolAddress}}</span>
  </div>
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Recommendation for admission of student <span class="var">{{studentName}}</span> to Standard <span class="var">{{standard}}</span>.
  </div>
  <div class="salutation">
    Sir/Madam,
  </div>
  <p class="paragraph">
    Through this letter, <span class="var">{{studentName}}</span>, child of <span class="var">{{parentName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, is hereby recommended to you for admission to Standard <span class="var">{{standard}}</span> at your school.
  </p>
  <p class="paragraph">
    The said student has an interest in education, and a proper academic environment is necessary for further studies. Admission to Standard <span class="var">{{standard}}</span> at your school will certainly help the student's education.
  </p>
  <p class="paragraph">
    <span class="var">{{reasonText}}</span>
  </p>
  <p class="paragraph">
    Kindly verify the availability of seats, admission rules, and required documents, and take necessary action as per rules to grant admission to Standard <span class="var">{{standard}}</span> at your school to the said student.
  </p>
  ${CLOSING}
</div>`,

  'college-admission': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">
    Principal,<br>
    <span class="var" style="font-weight: bold;">{{collegeName}}</span>,<br>
    <span style="font-weight: normal;">{{collegeAddress}}</span>
  </div>
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Recommendation for admission of student <span class="var">{{studentName}}</span> to the <span class="var">{{courseName}}</span> course.
  </div>
  <div class="salutation">
    Sir/Madam,
  </div>
  <p class="paragraph">
    Through this letter, <span class="var">{{studentName}}</span>, child of <span class="var">{{parentName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, is hereby recommended to you for admission to the <span class="var">{{courseName}}</span> course at your college.
  </p>
  <p class="paragraph">
    The said student has an interest in higher education, and a proper, quality academic environment is necessary for further educational progress. Admission to the <span class="var">{{courseName}}</span> course at your college will certainly help the student's further studies and academic progress.
  </p>
  <p class="paragraph">
    <span class="var">{{reasonText}}</span>
  </p>
  <p class="paragraph">
    Kindly verify the availability of seats, prevailing admission rules, eligibility criteria, and required documents, and take necessary action sympathetically and as per rules to grant admission to the <span class="var">{{courseName}}</span> course at your college to the said student.
  </p>
  ${CLOSING}
</div>`,

  'school-transfer': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">
    Headmaster / Principal,<br>
    <span class="var" style="font-weight: bold;">{{schoolName}}</span>,<br>
    <span style="font-weight: normal;">{{schoolAddress}}</span>
  </div>
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Recommendation for transfer admission of student <span class="var">{{studentName}}</span> to Standard <span class="var">{{standard}}</span>.
  </div>
  <div class="salutation">
    Sir/Madam,
  </div>
  <p class="paragraph">
    Through this letter, <span class="var">{{studentName}}</span>, child of <span class="var">{{parentName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, is hereby recommended to you for transfer admission to Standard <span class="var">{{standard}}</span> at your school.
  </p>
  <p class="paragraph">
    The said student is currently studying in Standard <span class="var">{{currentStandard}}</span> at <span class="var">{{previousSchoolName}}</span>, and due to <span class="var">{{transferReason}}</span>, it has become necessary for the student to seek admission to Standard <span class="var">{{standard}}</span> at your school.
  </p>
  <p class="paragraph">
    To ensure that there is no break in the student's education and that further studies continue smoothly, admission to Standard <span class="var">{{standard}}</span> at your school is extremely necessary.
  </p>
  <p class="paragraph">
    Kindly verify the availability of seats, admission rules, school leaving certificate / transfer certificate, and required documents, and take necessary action as per rules to grant transfer admission to Standard <span class="var">{{standard}}</span> at your school to the said student.
  </p>
  ${CLOSING}
</div>`,

  'ration-new': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
  ${RATION_RECIPIENT_TOP}
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding issuance of a new ration card.
  </div>
  <p class="paragraph">
    Along with this letter, the applicant <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, is being forwarded to you for obtaining a new ration card.
  </p>
  <p class="paragraph">
    The applicant has submitted an application along with the required documents for a new ration card, and a request is being made to include the following family members in the new ration card:
  </p>
  <p class="member-list">
    <span class="var">{{familyMembersBlock}}</span>
  </p>
  <p class="paragraph">
    Kindly verify the supporting documents available with the applicant and take necessary action as per rules for approving a new ration card.
  </p>
  ${RATION_CLOSING}
</div>`,

  'ration-temporary': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
  ${RATION_RECIPIENT_TOP}
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding issuance of a temporary ration card.
  </div>
  <p class="paragraph">
    Along with this letter, <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, is being forwarded to you for obtaining a temporary new ration card in the names of their family members.
  </p>
  <p class="member-list">
    <span class="var">{{familyMembersBlock}}</span>
  </p>
  <p class="paragraph">
    Kindly verify the supporting documents available with <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span> and take the necessary action as required.
  </p>
  ${RATION_CLOSING}
</div>`,

  'ration-duplicate': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
  ${RATION_RECIPIENT_TOP}
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding issuance of a duplicate ration card in place of a damaged ration card.
  </div>
  <p class="paragraph">
    <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, is being forwarded to you. Their ration card no. <span class="var">{{rationCardNo}}</span> is damaged. Kindly issue a duplicate ration card in the names of the persons mentioned below.
  </p>
  <p class="member-list">
    <span class="var">{{familyMembersBlock}}</span>
  </p>
  ${RATION_CLOSING}
</div>`,

  'ration-add-members': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
  ${RATION_RECIPIENT_TOP}
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding addition of names to ration card.
  </div>
  <p class="paragraph">
    Along with this letter, the applicant <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, is being forwarded to you for addition of family members' names to their ration card.
  </p>
  <p class="paragraph">
    The applicant's ration card number is <span class="var">{{rationCardNo}}</span>, and a request is being made to include the following members' names in the said ration card:
  </p>
  <p class="member-list">
    <span class="var">{{familyMembersBlock}}</span>
  </p>
  <p class="paragraph">
    Kindly verify the supporting documents available with the applicant and take necessary action as per rules for adding the said members' names to the ration card.
  </p>
  ${RATION_CLOSING}
</div>`,

  'ration-delete-members': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
  ${RATION_RECIPIENT_TOP}
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding deletion of names from ration card.
  </div>
  <p class="paragraph">
    Along with this letter, the applicant <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, is being forwarded to you for deletion of family members' names from their ration card.
  </p>
  <p class="paragraph">
    The applicant's ration card number is <span class="var">{{rationCardNo}}</span>, and a request is being made to delete the following members' names from the said ration card:
  </p>
  <p class="member-list">
    <span class="var">{{familyMembersBlock}}</span>
  </p>
  <p class="paragraph">
    Kindly verify the supporting documents available with the applicant and take necessary action as per rules for deleting the said members' names from the ration card.
  </p>
  ${RATION_CLOSING}
</div>`,

  'ration-transfer': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
  ${RATION_RECIPIENT_TOP}
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding transfer of ration card from one rationing office to another.
  </div>
  <p class="paragraph">
    Along with this letter, the applicant <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, is being forwarded to you for transfer of their ration card.
  </p>
  <p class="paragraph">
    The applicant's ration card number is <span class="var">{{rationCardNo}}</span>, and a request is being made to transfer the said ration card from <span class="var">{{fromRationOffice}}</span> to <span class="var">{{toRationOffice}}</span>.
  </p>
  <p class="paragraph">
    Due to change in the applicant's place of residence / change in area, it is necessary to transfer the said ration card to the jurisdiction of the relevant new rationing office.
  </p>
  <p class="member-list">
    <span class="var">{{familyMembersBlock}}</span>
  </p>
  <p class="paragraph">
    Kindly verify the supporting documents available with the applicant and take necessary action as per rules for transferring the said ration card to <span class="var">{{toRationOffice}}</span>.
  </p>
  ${RATION_CLOSING}
</div>`,

  income: `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">
    Concerned Officer,<br>
    <span class="var" style="font-weight: bold;">{{officeName}}</span>,<br>
    <span style="font-weight: normal;">{{officeAddress}}</span>
  </div>
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding issuance of income certificate to <span class="var">{{fullName}}</span>.
  </div>
  <div class="salutation">
    Sir/Madam,
  </div>
  <p class="paragraph">
    Through this letter, it is informed that <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, is a resident at the above-mentioned address.
  </p>
  <p class="paragraph">
    The applicant's Aadhaar number is <span class="var">{{aadhaarNo}}</span>, and as per the information provided by them, their annual income is Rs. <span class="var">{{annualIncome}}</span>/-.
  </p>
  <p class="paragraph">
    This certificate / recommendation letter is being issued at the request of the applicant.
  </p>
  <p class="paragraph">
    Kindly verify the supporting documents available with the applicant and take necessary action as per rules for issuing the income certificate.
  </p>
  ${CLOSING}
</div>`,

  domicile: `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">
    Concerned Officer,<br>
    <span class="var" style="font-weight: bold;">{{officeName}}</span>,<br>
    <span style="font-weight: normal;">{{officeAddress}}</span>
  </div>
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding issuance of domicile / residence certificate to <span class="var">{{fullName}}</span>.
  </div>
  <div class="salutation">
    Sir/Madam,
  </div>
  <p class="paragraph">
    Through this letter, it is informed that <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, has been residing at the above-mentioned address for a long period.
  </p>
  <p class="paragraph">
    The applicant's Aadhaar number is <span class="var">{{aadhaarNo}}</span>, and they have requested issuance of a domicile / residence certificate.
  </p>
  <p class="paragraph">
    Kindly verify the supporting documents available with the applicant and take necessary action as per rules for issuing the domicile / residence certificate.
  </p>
  ${CLOSING}
</div>`,

  identity: `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
  <div class="letter-title">Identity Card</div>
  <p class="paragraph">
    <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, has been residing at the said residential address for a long period. The applicant's Aadhaar number is <span class="var">{{aadhaarNo}}</span>, and a photocopy is attached.
  </p>
  <p class="paragraph">
    This identity card is being issued to them at their request <span class="var">{{reason}}</span>.
  </p>
  ${CLOSING}
</div>`,

  'qr-birth-certificate': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">
    <span class="var" style="font-weight: bold;">{{officeName}}</span>,<br>
    <span style="font-weight: normal;">{{officeAddress}}</span>
  </div>
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Recommendation for issuing a birth certificate with a QR code.
  </div>
  <div class="salutation">
    Sir/Madam,
  </div>
  <p class="paragraph">
    <span class="var">{{salutation}}</span> <span class="var">{{applicantName}}</span> of my Anushakti Nagar Assembly Constituency has requested me for a birth certificate with a QR code for the following person.
  </p>
  <p class="member-list" style="margin: 8px 0 12px 48px;">
    Name: <span class="var">{{personName}}</span><br>
    Date of birth: <span class="var">{{dateOfBirth}}</span><br>
    Birth registration number: <span class="var">{{birthRegistrationNo}}</span>
  </p>
  <p class="paragraph">
    The said birth is recorded in the Municipal Corporation records, and the applicant requires an updated birth certificate with a QR code for various official purposes.
  </p>
  <p class="paragraph">
    I therefore recommend that the records and required documents in this matter be verified and that a birth certificate with a QR code be issued at the earliest, as per rules.
  </p>
  ${CLOSING}
</div>`,

  'medical-assistance': `<div class="letter-content" style="white-space: normal; font-family: inherit; font-size: 15px; line-height: 1.43; color: #000; margin: 20px; font-weight: normal;">
  <style>
    .var { font-weight: bold; }
    .top-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
    .recipient { margin-left: 28px; margin-bottom: 14px; font-weight: normal; max-width: 100%; white-space: normal; overflow-wrap: anywhere; word-break: normal; }
    .subject { text-align: justify; padding-left: 28px; font-weight: bold; margin-bottom: 14px; }
    .salutation { margin-bottom: 12px; font-weight: normal; }
    .paragraph { text-align: justify; text-indent: 28px; padding: 0; margin-bottom: 12px; font-weight: normal; }
    .paragraph:last-of-type { margin-bottom: 0; }
    .right-tab { text-align: right; padding-right: 36px; margin-top: 25px; font-weight: normal; }
    .right-tab-sign { text-align: right; padding-right: 28px; margin-top: 40px; font-weight: bold; }
  </style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
  <div>To,</div>
  <div class="recipient">
    Medical Superintendent / Dean,<br>
    <span class="var">{{hospitalName}}</span>,<br>
    {{hospitalAddress}}
  </div>
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding meeting the cost of medical treatment of {{fullName}} from the poor patient fund.
  </div>
  <div class="salutation">
    Sir/Madam,
  </div>
  <p class="paragraph">
    <span class="var">{{salutation}} {{fullName}}</span>, aged <span class="var">{{age}}</span> years, residing at {{address}}, is being referred to you for medical treatment. They have <span class="var">{{ailment}}</span> and urgently require <span class="var">{{treatment}}</span>. Currently, treatment of <span class="var">{{salutation}} {{fullName}}</span> is underway at your hospital.
  </p>
  <p class="paragraph">
    Their financial condition is extremely poor, and they are unable to bear the cost of the said medical treatment.
  </p>
  <p class="paragraph">
    Therefore, I request that the cost of their medical treatment be met from the poor patient fund.
  </p>
  ${CLOSING}
</div>`,

  'sanjay-gandhi-niradhar': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">
    <span class="var" style="font-weight: bold;">{{officeName}}</span>,<br>
    <span style="font-weight: normal;">{{officeAddress}}</span>
  </div>
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding restart of Sanjay Gandhi Niradhar Yojana.
  </div>
  <div class="salutation">
    Sir/Madam,
  </div>
  <p class="paragraph">
    I have received an application from <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, requesting that their Sanjay Gandhi Niradhar Grant Scheme be restarted. The said scheme has been stopped since <span class="var">{{stoppedFrom}}</span> because a life certificate had not been submitted. However, as per the enclosure dated <span class="var">{{lifeCertificateDate}}</span>, the certificate has been submitted.
  </p>
  <p class="paragraph">
    Kindly take appropriate action to restart the benefits under the said scheme for <span class="var">{{salutation}}</span> <span class="var">{{fullName}}</span>.
  </p>
  ${CLOSING}
</div>`,

  'sanjay-gandhi-niradhar-grant': `<div class="letter-content" style="${ROOT}">
  <style>${LETTER_STYLE}</style>
  <div class="top-row">
    <div>Ref. No. <span class="var">{{referencePrefix}}</span>/<span class="var">{{referenceNo}}</span></div>
    <div>Date: <span class="var">{{date}}</span></div>
  </div>
To,<br>
  <div class="address">
    <span class="var" style="font-weight: bold;">{{officeName}}</span>,<br>
    <span style="font-weight: normal;">{{officeAddress}}</span>
  </div>
  <div class="subject">
    <span style="font-weight: normal;">Subject:</span> Regarding sanction of financial assistance under the Sanjay Gandhi Niradhar Anudan Yojana.
  </div>
  <div class="salutation">
    Sir/Madam,
  </div>
  <p class="paragraph">
    I am referring <span class="var">{{fullName}}</span>, residing at <span style="font-weight: normal;">{{address}}</span>, to you. The applicant is economically weak and is facing financial difficulties in meeting their livelihood.
  </p>
  <p class="paragraph">
    Kindly verify the application and the necessary documents and, subject to eligibility, sanction monthly financial assistance under the Sanjay Gandhi Niradhar Anudan Yojana.
  </p>
  ${CLOSING}
</div>`,

  ward: WARD_TEMPLATE_HTML,
  ...Object.fromEntries(
    WARD_LETTER_TYPES.map((type) => [type, wardIssueTemplateHtml(type)]),
  ),
} as Record<LetterType, string>;
