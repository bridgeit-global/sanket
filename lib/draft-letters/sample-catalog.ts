import type { AddressBlockRecord } from '@/lib/draft-letters/types';

export interface DocumentTypeOption {
  code: string;
  labelMr: string;
  labelEn: string;
  prefix: string;
  defaultLanguage: 'mr' | 'en' | 'hi';
  defaultLetterheadId: string;
  defaultSignatureBlockId: string;
}

export interface LetterheadOption {
  id: string;
  name: string;
}

export interface SalutationOption {
  id: string;
  textMr: string;
  textEn: string;
  textHi: string;
}

export interface ClosingOption {
  id: string;
  textMr: string;
  textEn: string;
  textHi: string;
}

export interface SignatureBlockOption {
  id: string;
  name: string;
  closingMr: string;
  closingEn: string;
  closingHi: string;
  signatoryName: string;
  designationMr: string;
  designationEn: string;
  designationHi: string;
  alignment: 'left' | 'center' | 'right';
  signatureSpaceLines: number;
}

export interface CcRemarkOption {
  id: string;
  textMr: string;
  textEn: string;
  textHi: string;
}

export interface DispatchModeOption {
  id: string;
  labelEn: string;
  labelMr: string;
}

export const DRAFT_LETTERHEADS: LetterheadOption[] = [
  { id: 'sana-malik-a4', name: 'Sana Malik Shaikh — A4' },
];

export const DRAFT_DOCUMENT_TYPES: DocumentTypeOption[] = [
  {
    code: 'Department',
    labelMr: 'विभागीय',
    labelEn: 'Departmental',
    prefix: 'विभागीय',
    defaultLanguage: 'mr',
    defaultLetterheadId: 'sana-malik-a4',
    defaultSignatureBlockId: 'sana-malik',
  },
  {
    code: 'VIP',
    labelMr: 'व्हीआयपी',
    labelEn: 'VIP',
    prefix: 'VIP',
    defaultLanguage: 'mr',
    defaultLetterheadId: 'sana-malik-a4',
    defaultSignatureBlockId: 'sana-malik',
  },
  {
    code: 'General',
    labelMr: 'सामान्य',
    labelEn: 'General',
    prefix: 'General',
    defaultLanguage: 'en',
    defaultLetterheadId: 'sana-malik-a4',
    defaultSignatureBlockId: 'sana-malik',
  },
];

export const SAMPLE_ADDRESS_BLOCKS: AddressBlockRecord[] = [
  {
    id: 'addr-acs-mantralaya',
    authorityCategory: 'State Government',
    organisation: 'Maharashtra Government',
    department: 'Urban Development',
    office: 'Mantralaya',
    designation: 'Additional Chief Secretary',
    officerName: 'Additional Chief Secretary',
    addressMr:
      'प्रति,\n\nअतिरिक्त मुख्य सचिव,\n\nमंत्रालय,\n\nमहाराष्ट्र शासन.',
    addressEn:
      'To,\n\nAdditional Chief Secretary,\n\nMantralaya,\n\nGovernment of Maharashtra.',
    addressHi:
      'प्रति,\n\nअतिरिक्त मुख्य सचिव,\n\nमंत्रालय,\n\nमहाराष्ट्र सरकार.',
    preferredSalutation: 'मा. महोदय',
    active: true,
  },
  {
    id: 'addr-bmc-ac-east',
    authorityCategory: 'Municipal Corporation',
    organisation: 'BMC',
    department: 'Building Proposal',
    office: 'Eastern Suburbs',
    designation: 'Assistant Commissioner',
    officerName: 'Assistant Commissioner',
    addressMr:
      'प्रति,\n\nसहाय्यक आयुक्त,\n\nपूर्व उपनगरे,\n\nबृहन्मुंबई महानगरपालिका.',
    addressEn:
      'To,\n\nAssistant Commissioner,\n\nEastern Suburbs,\n\nBrihanmumbai Municipal Corporation.',
    addressHi:
      'प्रति,\n\nसहाय्यक आयुक्त,\n\nपूर्व उपनगर,\n\nबृहन्मुंबई महानगरपालिका.',
    preferredSalutation: 'मा. महोदय',
    active: true,
  },
  {
    id: 'addr-bmc-addl-commissioner',
    authorityCategory: 'Municipal Corporation',
    organisation: 'BMC',
    department: 'Urban Development',
    office: 'Head Office',
    designation: 'Additional Municipal Commissioner',
    officerName: 'Additional Municipal Commissioner (Eastern Suburbs)',
    addressMr:
      'मा. अतिरिक्त महानगरपालिका आयुक्त (पूर्व उपनगरे),\nबृहन्मुंबई महानगरपालिका.',
    addressEn:
      'Additional Municipal Commissioner (Eastern Suburbs),\nBrihanmumbai Municipal Corporation.',
    addressHi:
      'अतिरिक्त महानगरपालिका आयुक्त (पूर्व उपनगर),\nबृहन्मुंबई महानगरपालिका.',
    preferredSalutation: 'मा. महोदय',
    active: true,
  },
  {
    id: 'addr-mumbai-police',
    authorityCategory: 'Police',
    organisation: 'Mumbai Police',
    department: 'Home',
    office: 'Zone V',
    designation: 'Deputy Commissioner of Police',
    officerName: 'Deputy Commissioner of Police',
    addressMr: 'प्रति,\n\nपोलीस उपआयुक्त,\n\nझोन पाच,\n\nमुंबई पोलीस.',
    addressEn: 'To,\n\nDeputy Commissioner of Police,\n\nZone V,\n\nMumbai Police.',
    addressHi: 'प्रति,\n\nपोलीस उपआयुक्त,\n\nजोन पांच,\n\nमुंबई पोलीस.',
    preferredSalutation: 'मा. महोदय',
    active: true,
  },
  {
    id: 'addr-central-railway',
    authorityCategory: 'Central Government',
    organisation: 'Central Railway',
    department: 'Roads',
    office: 'Mumbai Division',
    designation: 'Chief Engineer',
    officerName: 'Chief Engineer',
    addressMr: 'प्रति,\n\nमुख्य अभियंता,\n\nमध्य रेल्वे, मुंबई.',
    addressEn: 'To,\n\nChief Engineer,\n\nCentral Railway, Mumbai.',
    addressHi: 'प्रति,\n\nमुख्य अभियंता,\n\nमध्य रेलवे, मुंबई.',
    preferredSalutation: 'महोदय',
    active: true,
  },
];

export const SALUTATION_OPTIONS: SalutationOption[] = [
  { id: 'sal-mh', textMr: 'महोदय,', textEn: 'Sir,', textHi: 'महोदय,' },
  { id: 'sal-mhya', textMr: 'महोदया,', textEn: 'Madam,', textHi: 'महोदया,' },
  {
    id: 'sal-both',
    textMr: 'महोदय/महोदया,',
    textEn: 'Sir/Madam,',
    textHi: 'महोदय/महोदया,',
  },
  {
    id: 'sal-hon',
    textMr: 'मा. महोदय,',
    textEn: 'Respected Sir,',
    textHi: 'मा. महोदय,',
  },
  {
    id: 'sal-hon-m',
    textMr: 'मा. महोदया,',
    textEn: 'Respected Madam,',
    textHi: 'मा. महोदया,',
  },
];

export const CLOSING_OPTIONS: ClosingOption[] = [
  {
    id: 'close-faith',
    textMr: 'आपली विश्वासू,',
    textEn: 'Yours faithfully,',
    textHi: 'आपली विश्वासू,',
  },
  {
    id: 'close-sincere',
    textMr: 'आपली स्नेहांकित,',
    textEn: 'Yours sincerely,',
    textHi: 'आपली स्नेहांकित,',
  },
];

export const SIGNATURE_BLOCKS: SignatureBlockOption[] = [
  {
    id: 'sana-malik',
    name: 'Sana Malik Shaikh — MLA',
    closingMr: 'आपली विश्वासू,',
    closingEn: 'Yours faithfully,',
    closingHi: 'आपली विश्वासू,',
    signatoryName: '(सना मलिक शेख)',
    designationMr: 'विधानसभा सदस्य',
    designationEn: 'Member of Legislative Assembly',
    designationHi: 'विधानसभा सदस्य',
    alignment: 'right',
    signatureSpaceLines: 3,
  },
];

export const CC_REMARK_OPTIONS: CcRemarkOption[] = [
  {
    id: 'info',
    textMr: 'माहितीसाठी',
    textEn: 'For information',
    textHi: 'माहितीसाठी',
  },
  {
    id: 'action',
    textMr: 'आवश्यक कार्यवाहीसाठी',
    textEn: 'For necessary action',
    textHi: 'आवश्यक कार्यवाहीसाठी',
  },
  {
    id: 'appropriate',
    textMr: 'योग्य त्या कार्यवाहीसाठी',
    textEn: 'For appropriate action',
    textHi: 'योग्य त्या कार्यवाहीसाठी',
  },
];

export const DISPATCH_MODES: DispatchModeOption[] = [
  { id: 'hand', labelEn: 'By Hand', labelMr: 'हस्तांतरण' },
  { id: 'email', labelEn: 'Email', labelMr: 'ईमेल' },
  { id: 'whatsapp', labelEn: 'WhatsApp', labelMr: 'व्हॉट्सअॅप' },
  { id: 'speed-post', labelEn: 'Speed Post', labelMr: 'स्पीड पोस्ट' },
  { id: 'reg-post', labelEn: 'Registered Post', labelMr: 'नोंदणीकृत पोस्ट' },
  { id: 'courier', labelEn: 'Courier', labelMr: 'कुरिअर' },
  { id: 'other', labelEn: 'Other', labelMr: 'इतर' },
];

export const ENCLOSURE_HEADINGS = [
  { id: 'sobat', mr: 'सोबत :', en: 'Enclosures:', hi: 'सोबत :' },
  { id: 'sanglnak', mr: 'संलग्नक :', en: 'Annexures:', hi: 'संलग्नक :' },
  { id: 'sahpatre', mr: 'सहपत्रे :', en: 'Annexures:', hi: 'सहपत्रे :' },
];